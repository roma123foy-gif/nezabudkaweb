import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * ИИ-эндпоинт. Включается переменными окружения на сервере (ключи в APK не попадают):
 *   YC_API_KEY, YC_FOLDER_ID — YandexGPT (данные остаются в РФ).
 * Без ключей отвечает 503, а приложение работает на локальных правилах.
 * В модель не отправляются имена и ФИО.
 */

const SYS_PARSE = `Ты разбираешь реплику пожилого человека в приложении здоровья.
Верни ТОЛЬКО JSON без пояснений: {"pressure":{"sys":число,"dia":число или null}|null,"pulse":число|null,"sugar":число|null,"symptoms":["короткие жалобы"],"urgent":true|false}.
urgent=true только при боли в груди, одышке, онемении, потере сознания. Числа бери только из реплики, ничего не выдумывай.`;

const SYS_SUMMARY = `Ты помощник в приложении для пожилых людей и их близких.
Напиши короткую сводку за неделю для родственника: 3-4 простых предложения без терминов.
Используй ТОЛЬКО переданные факты, ничего не выдумывай. Диагнозы не ставь, лекарства и дозы не меняй и не советуй.
Если давление часто повышено, много пропусков, были жалобы или SOS — мягко посоветуй обратиться к врачу.`;

async function ask(system: string, text: string): Promise<string | null> {
  const key = process.env.YC_API_KEY;
  const folder = process.env.YC_FOLDER_ID;
  if (!key || !folder) return null;
  const r = await fetch(
    "https://llm.api.cloud.yandex.net/foundationModels/v1/completion",
    {
      method: "POST",
      headers: { Authorization: `Api-Key ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        modelUri: `gpt://${folder}/yandexgpt/latest`,
        completionOptions: { temperature: 0.1, maxTokens: 300 },
        messages: [
          { role: "system", text: system },
          { role: "user", text },
        ],
      }),
      signal: AbortSignal.timeout(12000),
    },
  );
  if (!r.ok) return null;
  const j = await r.json();
  return j?.result?.alternatives?.[0]?.message?.text ?? null;
}

const num = (v: unknown, lo: number, hi: number) =>
  typeof v === "number" && v >= lo && v <= hi ? v : undefined;

export async function POST(req: Request) {
  let body: { mode?: string; text?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }
  const text = String(body.text ?? "").slice(0, 1500);
  if (!text) return NextResponse.json({ error: "empty" }, { status: 400 });
  if (!process.env.YC_API_KEY)
    return NextResponse.json({ error: "ai_not_configured" }, { status: 503 });

  try {
    if (body.mode === "summary") {
      const out = await ask(SYS_SUMMARY, text);
      if (!out) return NextResponse.json({ error: "ai_unavailable" }, { status: 502 });
      return NextResponse.json({ text: out.trim() });
    }
    const out = await ask(SYS_PARSE, text);
    const m = out?.match(/\{[\s\S]*\}/);
    if (!m) return NextResponse.json({ error: "ai_unavailable" }, { status: 502 });
    const raw = JSON.parse(m[0]);
    // проверяем всё сами: модели доверять числа нельзя
    const sys = num(raw?.pressure?.sys, 60, 260);
    const dia = num(raw?.pressure?.dia, 30, 160);
    const parsed = {
      pressure: sys ? { sys, dia } : undefined,
      pulse: num(raw?.pulse, 30, 220),
      sugar: num(raw?.sugar, 1, 40),
      symptoms: Array.isArray(raw?.symptoms)
        ? raw.symptoms.filter((s: unknown) => typeof s === "string").slice(0, 4).map((s: string) => s.slice(0, 60))
        : [],
      urgent: raw?.urgent === true,
    };
    return NextResponse.json({ parsed });
  } catch {
    return NextResponse.json({ error: "ai_unavailable" }, { status: 502 });
  }
}
