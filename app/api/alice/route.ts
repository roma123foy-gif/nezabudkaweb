import { NextResponse } from "next/server";
import { exerciseById } from "@/lib/exercises";
import { NOT_TAKEN_RE, SOS_RE, norm, parseIntent } from "@/lib/intents";
import { canon } from "@/lib/fuzzy";
import { extractFree } from "@/lib/freeSpeech";
import { currencyText, riddleAnswer, smallTalk } from "@/lib/smalltalk";
import { pressureStatus } from "@/lib/utils";

import { sendFcm } from "@/lib/fcm";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const URL_ =
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  "https://ggvveaakeqbczljeqldq.supabase.co";
const KEY =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  "sb_publishable_M7Y1ejxv5p2goVA33dX2gA_vFB9DKcv";

type Med = {
  id: string;
  name: string;
  dose: string;
  time: string;
  taken: boolean;
};
type Ctx = {
  linked: boolean;
  name?: string;
  now?: string;
  meds?: Med[];
  exercises?: { id: string; time: string; done: boolean }[];
  visit?: { ts: string; doctor: string; place: string; status: string } | null;
  pressure?: { sys: number; dia: number; ts: string } | null;
  pulse?: { value: number; ts: string } | null;
  sugar?: { value: number; ts: string } | null;
};


/** Свободный вопрос не по ключевым словам -> нейросеть (если на сервере есть ключ). Яндекс ждёт ~3 с, поэтому таймаут короткий. */
async function aiChat(text: string): Promise<string | null> {
  const key = process.env.YC_API_KEY;
  const folder = process.env.YC_FOLDER_ID;
  if (!key || !folder) return null;
  try {
    const r = await fetch(
      "https://llm.api.cloud.yandex.net/foundationModels/v1/completion",
      {
        method: "POST",
        headers: { Authorization: `Api-Key ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          modelUri: `gpt://${folder}/yandexgpt-lite/latest`,
          completionOptions: { temperature: 0.2, maxTokens: 120 },
          messages: [
            {
              role: "system",
              text: "Ты добрый голосовой помощник «Незабудка» для пожилого человека. Ответь по-русски очень коротко: одно-два простых предложения, без списков и терминов. Диагнозы не ставь, лекарства и дозы не назначай и не меняй. Если человек описывает боль в груди, одышку, потерю сознания, скажи: «Скажите: вызови скорую, или позвоните один ноль три». При жалобах на самочувствие посоветуй сообщить близким или врачу.",
            },
            { role: "user", text: text.slice(0, 300) },
          ],
        }),
        signal: AbortSignal.timeout(2400),
      },
    );
    if (!r.ok) return null;
    const j = await r.json();
    const out = String(j?.result?.alternatives?.[0]?.message?.text ?? "").trim();
    return out ? out.slice(0, 400) : null;
  } catch {
    return null;
  }
}

/** Вызов функции базы. Яндекс ждёт ответ ~3 с, поэтому короткий таймаут; чтение повторяем один раз. */
async function rpc<T>(
  fn: string,
  args: Record<string, unknown>,
  retry = false,
): Promise<T> {
  const once = async (ms: number) => {
    const r = await fetch(`${URL_}/rest/v1/rpc/${fn}`, {
      method: "POST",
      headers: {
        apikey: KEY,
        Authorization: `Bearer ${KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(args),
      cache: "no-store",
      signal: AbortSignal.timeout(ms),
    });
    if (!r.ok) throw new Error(`${fn}: ${r.status}`);
    const text = await r.text();
    return (text ? JSON.parse(text) : null) as T;
  };
  if (!retry) return once(2200);
  try {
    return await once(1400);
  } catch {
    return once(1000);
  }
}

/** Push родственникам и врачу, когда SOS позвали голосом через Алису. Сбои не должны ломать ответ. */
async function alicePush(aid: string) {
  try {
    const rows = await rpc<{ token: string; name: string }[]>(
      "alice_sos_targets",
      { aid },
    );
    if (!rows?.length) return;
    const name = rows[0].name || "Пациент";
    await sendFcm(
      rows.map((r) => r.token),
      `${name}: SOS!`,
      "Позвал(а) на помощь голосом через Алису. Свяжитесь срочно.",
      { kind: "sos", pid: "" },
    );
  } catch {
    /* push необязателен: событие SOS уже записано и видно в приложении */
  }
}

const SOS_TEXT =
  "Сообщаю родным: они получат уведомление в приложении. Оставайтесь на месте. Если опасно для жизни, звоните 103 или 112.";
const HELP =
  "Я умею: подсказать, какие лекарства принять; отметить «я принял таблетки»; записать давление, пульс или сахар, например «давление 130 на 80»; " +
  "назвать ближайший визит к врачу; сделать назначенную врачом зарядку или упражнение для памяти и многое другое. Что сделать?";

function when(iso: string, tz: string) {
  const d = new Date(iso);
  const day = d.toLocaleDateString("ru-RU", {
    timeZone: tz,
    day: "numeric",
    month: "long",
  });
  const tm = d.toLocaleTimeString("ru-RU", {
    timeZone: tz,
    hour: "numeric",
    minute: "2-digit",
  });
  return `${day} в ${tm}`;
}
const hm = (t: string) => `${Number(t.slice(0, 2))}:${t.slice(3)}`;
const join = (a: string[]) =>
  a.length < 2
    ? a.join("")
    : `${a.slice(0, -1).join(", ")} и ${a[a.length - 1]}`;
const num = (n: number) => String(n).replace(".", ",");

function medsStatus(c: Ctx) {
  const meds = c.meds ?? [];
  if (!meds.length) return "Лекарства пока не назначены.";
  const now = c.now ?? "00:00";
  const left = meds.filter((m) => !m.taken);
  if (!left.length) return "Все лекарства на сегодня приняты. Молодец!";
  const overdue = left.filter((m) => m.time <= now);
  const later = left.filter((m) => m.time > now);
  const parts: string[] = [];
  if (overdue.length)
    parts.push(
      `Пора принять: ${join(overdue.map((m) => `${m.name}, ${m.dose}`))}.`,
    );
  if (later.length)
    parts.push(
      `Позже: ${join(later.map((m) => `${m.name} в ${hm(m.time)}`))}.`,
    );
  return parts.join(" ");
}

/** Следующее назначенное врачом упражнение: сначала наступившее по времени, иначе ближайшее */
function pickExercise(c: Ctx, skipId?: string) {
  const left = (c.exercises ?? []).filter(
    (e) => !e.done && e.id !== skipId && exerciseById(e.id),
  );
  const due = left.filter((e) => e.time <= (c.now ?? "00:00"));
  const a = due[0] ?? left[0];
  return a ? { ...a, ex: exerciseById(a.id)! } : null;
}

function exerciseText(c: Ctx, skipId?: string) {
  if (!(c.exercises ?? []).length)
    return {
      text: "Врач пока не назначил упражнения. Когда назначит, я напомню.",
      tts: undefined as string | undefined,
      id: null as string | null,
    };
  const p = pickExercise(c, skipId);
  if (!p)
    return {
      text: "Все упражнения на сегодня сделаны. Молодец!",
      tts: undefined as string | undefined,
      id: null as string | null,
    };
  return {
    text: `${p.ex.title}. ${p.ex.instruction} Когда закончите, скажите «сделал».`,
    tts: exerciseSpeech(p.ex.title, p.ex.instruction),
    id: p.id as string | null,
  };
}

/** Озвучка упражнения по шагам с паузами (sil <[мс]> — пауза в синтезе Яндекса) */
function exerciseSpeech(title: string, instruction: string) {
  const steps = (instruction.match(/[^.!?]+[.!?]+\s*/g) ?? [instruction]).map(
    (t) => t.trim(),
  );
  const tail = " Когда закончите, скажите «сделал».";
  const build = (numbered: boolean, pause: number) =>
    `Упражнение: ${title}. sil <[700]> ` +
    steps
      .map((t, i) => `${numbered ? `Шаг ${i + 1}. ` : ""}${t} sil <[${pause}]>`)
      .join(" ") +
    tail;
  for (const [n, p] of [
    [true, 1800],
    [true, 900],
    [false, 900],
    [false, 400],
  ] as const) {
    const t = build(n, p);
    if (t.length <= 990) return t;
  }
  return `${title}. ${instruction}${tail}`;
}

const WMO: Record<number, string> = {
  0: "ясно",
  1: "преимущественно ясно",
  2: "переменная облачность",
  3: "пасмурно",
  45: "туман",
  48: "туман",
  51: "морось",
  53: "морось",
  55: "сильная морось",
  61: "небольшой дождь",
  63: "дождь",
  65: "сильный дождь",
  66: "ледяной дождь",
  67: "ледяной дождь",
  71: "небольшой снег",
  73: "снег",
  75: "сильный снег",
  77: "снежная крупа",
  80: "ливень",
  81: "ливень",
  82: "сильный ливень",
  85: "снегопад",
  86: "сильный снегопад",
  95: "гроза",
  96: "гроза с градом",
  99: "гроза с градом",
};
const deg = (n: number) => {
  const a = Math.abs(n) % 100,
    b = a % 10;
  const w =
    a > 10 && a < 20
      ? "градусов"
      : b === 1
        ? "градус"
        : b >= 2 && b <= 4
          ? "градуса"
          : "градусов";
  return `${n < 0 ? "минус " : ""}${Math.abs(n)} ${w}`;
};

const geoCache = new Map<
  string,
  { lat: number; lon: number; name: string } | null
>();
async function geocode(name: string) {
  const key = name.toLowerCase();
  if (geoCache.has(key)) return geoCache.get(key)!;
  const variants = Array.from(
    new Set([
      name,
      name.replace(/е$/, "а"),
      name.replace(/е$/, ""),
      name.replace(/ии$/, "ия"),
      name.replace(/и$/, "а"),
      name.replace(/у$/, "а"),
    ]),
  );
  const found = await Promise.all(
    variants.map(async (v) => {
      try {
        const r = await fetch(
          `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(v)}&count=1&language=ru`,
          { signal: AbortSignal.timeout(1500) },
        );
        const j = await r.json();
        const g = j?.results?.[0];
        return g
          ? {
              lat: g.latitude as number,
              lon: g.longitude as number,
              name: g.name as string,
            }
          : null;
      } catch {
        return null;
      }
    }),
  );
  const res = found.find(Boolean) ?? null;
  geoCache.set(key, res);
  return res;
}

async function weatherText(cityRaw: string | null, tz: string) {
  const city =
    cityRaw ??
    (tz.includes("/") ? tz.split("/").pop()!.replace(/_/g, " ") : "");
  if (!city || /^(utc|gmt)$/i.test(city))
    return "Скажите, для какого города: например, «погода в Москве».";
  const g = await geocode(city);
  if (!g)
    return `Не нашла город «${city}». Скажите, например: «погода в Москве».`;
  try {
    const r = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${g.lat}&longitude=${g.lon}` +
        `&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m` +
        `&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=1&wind_speed_unit=ms`,
      { signal: AbortSignal.timeout(1600) },
    );
    const j = await r.json();
    const c = j.current;
    const t = Math.round(c.temperature_2m);
    const f = Math.round(c.apparent_temperature);
    const code = Number(c.weather_code);
    const lo = Math.round(j.daily.temperature_2m_min[0]);
    const hi = Math.round(j.daily.temperature_2m_max[0]);
    const tips: string[] = [];
    if (t <= 0) tips.push("На улице холодно, оденьтесь теплее.");
    else if (t >= 28) tips.push("Жарко, пейте больше воды.");
    if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95)
      tips.push("Возьмите зонт.");
    if (
      (code >= 71 && code <= 77) ||
      code === 85 ||
      code === 86 ||
      code === 66 ||
      code === 67
    )
      tips.push("Возможна скользкая дорога, будьте осторожны.");
    return (
      `${g.name}: сейчас ${deg(t)}, ${WMO[code] ?? "без осадков"}. Ощущается как ${deg(f)}. ` +
      `Ветер ${Math.round(c.wind_speed_10m)} метров в секунду. Днём от ${deg(lo)} до ${deg(hi)}. ${tips.join(" ")}`
    ).trim();
  } catch {
    return "Не получилось узнать погоду. Попробуйте чуть позже.";
  }
}

const timeNow = (tz: string) =>
  `Сейчас ${new Date().toLocaleTimeString("ru-RU", { timeZone: tz, hour: "numeric", minute: "2-digit" })}.`;
const dateNow = (tz: string) =>
  `Сегодня ${new Date().toLocaleDateString("ru-RU", { timeZone: tz, weekday: "long", day: "numeric", month: "long", year: "numeric" }).replace(/ г\.$/, "")}.`;

const REC_OK = {
  pressure: (a: number, b: number) =>
    a >= 60 && a <= 260 && b >= 30 && b <= 160 && a > b,
  pulse: (a: number) => a >= 30 && a <= 220,
  sugar: (a: number) => a >= 1 && a <= 40,
};

function visitText(c: Ctx, tz: string) {
  if (!c.visit) return "Ближайших визитов к врачу нет.";
  const v = c.visit;
  const st =
    v.status === "confirmed"
      ? "Визит подтверждён."
      : "Скажите «подтверди визит», если вы придёте.";
  return `Ближайший визит: ${when(v.ts, tz)}, ${v.doctor}${v.place ? `, ${v.place}` : ""}. ${st}`;
}

/** Всё сразу: лекарства, визит в ближайшие сутки, зарядка — для сценария «По расписанию» */
function brief(c: Ctx, tz: string) {
  const parts = [medsStatus(c)];
  const exDue = (c.exercises ?? []).filter(
    (e) => !e.done && e.time <= (c.now ?? "00:00"),
  );
  if (exDue.length)
    parts.push(
      `Пора сделать упражнение: ${join(exDue.map((e) => exerciseById(e.id)?.title ?? "").filter(Boolean))}. Скажите «зарядка».`,
    );
  if (c.visit && new Date(c.visit.ts).getTime() - Date.now() < 36 * 3600 * 1000)
    parts.push(visitText(c, tz));
  return parts.join(" ");
}

function mentioned(c: Ctx, cmd: string) {
  const t = norm(cmd);
  return (c.meds ?? []).filter((m) => {
    const n = norm(m.name);
    return n.length >= 4 && t.includes(n.slice(0, Math.max(4, n.length - 2)));
  });
}

/** Явное желание пользователя закончить разговор (а не просто «не поняла») */
const EXIT =
  /^(хватит|выход|выйди|выйти|закончи|закончить|заканчивай|заверши|завершить|закрой|прощай)(\s|$)|^(до свидания|досвидания|до встречи|до завтра|пока)(\s+(алиса|незабудка|спасибо|всем))?$|(выйти|выйди|закрой|закончи|заверши|останови|выключи)\s+(из\s+)?(навык|навыка|разговор|диалог)|^(все|всё)$|(это|на сегодня|на этом)\s+(все|всё)$|не хочу (больше )?разговаривать/;
const REPEAT =
  /^(повтори|повторите|ещ[её] раз|повтори ещ[её] раз|что ты сказала|что вы сказали|не расслышал[аи]?|не поняла|не понял|что)(\s+пожалуйста)?$/;
const NO_MORE =
  /^(нет|ничего|не надо|не нужно|больше ничего|ничего больше)(\s|$)/;

/** Что именно ждём от пользователя (контекст диалога), чтобы не терять его при непонятной фразе */
const PENDING_KEYS = ["awaiting", "kind", "a", "b", "ids", "id", "i", "ask", "sys", "dia", "pulse", "sugar", "sym", "take", "mids"];

export async function POST(req: Request) {
  let body: any = {};
  try {
    body = JSON.parse((await req.text()) || "{}");
  } catch {
    body = {};
  }
  const session = body?.session ?? {};
  const aid: string =
    session.user?.user_id ?? session.application?.application_id ?? "";
  const tz: string = body?.meta?.timezone || "Europe/Moscow";
  const rawCmd: string = String(body?.request?.command ?? "");
  let prev: Record<string, any> = body?.state?.session ?? {};
  // Нечёткое понимание: перестановка слов, синонимы, мелкие ошибки распознавания
  const cmd = canon(norm(rawCmd), typeof prev.awaiting === "string" ? prev.awaiting : undefined);
  let dbHad = false;

  const reply = async (
    text: string,
    opts: {
      buttons?: string[];
      state?: Record<string, unknown>;
      end?: boolean;
      tts?: string;
    } = {},
  ) => {
    // Запасное хранение диалога в базе: если Яндекс не вернул session_state
    const st = opts.state ?? {};
    const hasState = Object.keys(st).length > 0;
    if (aid && (hasState || dbHad || opts.end)) {
      try {
        await rpc("alice_state_set", { aid, st });
      } catch {
        /* не критично */
      }
    }
    return NextResponse.json({
      response: {
        text: text.slice(0, 1000),
        tts: (opts.tts ?? text).slice(0, 1000),
        buttons: (opts.buttons ?? []).map((t) => ({
          title: t.slice(0, 64),
          hide: true,
        })),
        end_session: Boolean(opts.end),
      },
      // last — последняя реплика, чтобы отвечать на «повтори»
      session_state: opts.end ? {} : { ...st, last: text.slice(0, 300) },
      version: body?.version ?? "1.0",
    });
  };

  /** Универсальный обработчик непонятного: переспрашиваем, не закрываем и не теряем контекст */
  const fallback = () => {
    const n = Number(prev.fails ?? 0) + 1;
    const st = pendingOf(n);
    const a = Number(prev.a);
    const b = prev.b == null ? null : Number(prev.b);
    const more =
      n >= 3
        ? " Если не получается, скажите «что ты умеешь» или «хватит»."
        : "";
    if (prev.awaiting === "rec") {
      const what =
        prev.kind === "pressure"
          ? `давление ${a} на ${b}`
          : prev.kind === "pulse"
            ? `пульс ${a}`
            : `сахар ${num(a)}`;
      return reply(
        `Извините, я не совсем поняла. Записать ${what}? Скажите «да» или «нет».${more}`,
        { state: st, buttons: ["Да", "Нет"] },
      );
    }
    if (prev.awaiting === "take")
      return reply(
        "Извините, я не совсем поняла. Вы приняли лекарство? Скажите «да» или «позже»." +
          more,
        { state: st, buttons: ["Да, принял", "Позже"] },
      );
    if (prev.awaiting === "ex")
      return reply(
        "Давайте попробуем ещё раз. Когда закончите упражнение, скажите «сделал». Или «другое упражнение»." +
          more,
        { state: st, buttons: ["Сделал", "Другое упражнение"] },
      );
    const step = (n - 1) % 3;
    if (step === 0)
      return reply("Извините, я не совсем поняла. Повторите, пожалуйста.", {
        state: st,
        buttons: ["Какие лекарства", "Давление 120 на 80", "Что ты умеешь"],
      });
    if (step === 1)
      return reply(
        "Давайте попробуем ещё раз. Вы хотите узнать расписание лекарств или проверить самочувствие?",
        {
          state: st,
          buttons: ["Какие лекарства", "Проверить самочувствие", "Зарядка"],
        },
      );
    return reply(
      "Не переживайте, я помогу вам разобраться. Я умею напоминать о лекарствах, записывать давление, пульс и сахар, подсказывать зарядку и звать на помощь. Скажите, например: «какие лекарства» или «давление 120 на 80». Чтобы закончить, скажите «хватит».",
      { state: st, buttons: ["Какие лекарства", "Что ты умеешь", "Помогите"] },
    );
  };

  if (rawCmd === "ping" || body?.request?.original_utterance === "ping")
    return reply("pong");
  if (!aid)
    return reply("Не удалось определить устройство. Повторите, пожалуйста.");

  // Что мы ждали от пользователя — это сохраняем при любой непонятной фразе
  const pendingOf = (n: number) => {
    const o: Record<string, unknown> = {};
    for (const k of PENDING_KEYS) if (prev[k] !== undefined) o[k] = prev[k];
    return { ...o, fails: n };
  };
  // Справочные вопросы (время, дата, погода) не сбрасывают незавершённое подтверждение
  const keep = () => {
    const o: Record<string, unknown> = { ...pendingOf(0) };
    delete o.fails;
    return o;
  };
  const isNew = body?.session?.new === true;
  const isExit =
    EXIT.test(cmd) || (/^стоп(\s|$)/.test(cmd) && prev.awaiting !== "ex");
  // Единственные случаи завершения: явная просьба пользователя
  if (isExit) return reply("Берегите себя! Обращайтесь.", { end: true });
  if (prev.ask === "more" && NO_MORE.test(cmd))
    return reply("Хорошо. Берегите себя! Обращайтесь.", { end: true });

  try {
    // ── Время, дата, погода (не требуют подключения) ──
    if (
      /(сколько времени|который час|скажи время|время сейчас|сколько сейчас времени|сколько натикало)/.test(
        cmd,
      )
    )
      return reply(timeNow(tz), { state: keep() });
    if (
      /(какое сегодня число|какое число|какая сегодня дата|какая дата|какой сегодня день|какой день недели|что сегодня за день)/.test(
        cmd,
      ) &&
      !/(давлен|пульс|сахар|лекарств)/.test(cmd)
    )
      return reply(dateNow(tz), { state: keep() });
    if (
      /(погод|прогноз|на улице (тепло|холодно|дожд)|нужен ли зонт|брать зонт|сколько градусов)/.test(
        cmd,
      )
    ) {
      const m = cmd
        .replace(/\s(сегодня|завтра|сейчас)$/, "")
        .match(/(?:в|во|на|для)\s+([а-я\-]+(?:\s[а-я\-]+)?)\s*$/);
      const city =
        m && !/^(улице|сегодня|завтра|выходные)/.test(m[1]) ? m[1] : null;
      const text = await Promise.race([
        weatherText(city, tz),
        new Promise<string>((r) =>
          setTimeout(
            () => r("Погода долго не отвечает. Спросите ещё раз чуть позже."),
            2300,
          ),
        ),
      ]);
      return reply(text, { state: keep() });
    }

    const noState = Object.keys(prev).length === 0 && !isNew;
    const [ctx0, dbState] = await Promise.all([
      rpc<Ctx>("alice_context", { aid, tz }, true),
      noState
        ? rpc<Record<string, any> | null>(
            "alice_state_get",
            { aid },
            true,
          ).catch(() => null)
        : Promise.resolve(null),
    ]);
    let ctx = ctx0;
    if (dbState && typeof dbState === "object") {
      prev = dbState;
      dbHad = true;
    }
    if (!noState) dbHad = true; // состояние пришло от Яндекса: после ответа сбросим копию в базе

    // ── Подключение по коду ──
    if (!ctx.linked) {
      const digits = rawCmd.replace(/\D/g, "");
      if (digits.length >= 6) {
        const nm = await rpc<string | null>("alice_link", {
          aid,
          code: digits.slice(0, 6),
        });
        if (nm) {
          ctx = await rpc<Ctx>("alice_context", { aid, tz });
          return reply(
            `Готово! Подключила вас: ${nm}. ${brief(ctx, tz)} Скажите «что ты умеешь», чтобы узнать, чем я могу помочь.`,
            { buttons: ["Что ты умеешь", "Какие лекарства"] },
          );
        }
        return reply(
          "Такого кода нет или он устарел. Откройте приложение, раздел «Алиса», создайте новый код и назовите его.",
          { buttons: ["Помощь"] },
        );
      }
      if (/^(помощь|что ты умеешь)$/.test(cmd) || !cmd) {
        return reply(
          "Здравствуйте! Я помощник Незабудка: напоминаю о лекарствах, записываю давление и сахар. " +
            "Чтобы подключиться, откройте приложение, найдите раздел «Алиса» и назовите шестизначный код.",
        );
      }
      if (SOS_RE.test(cmd)) {
        return reply(
          "Сначала нужно подключить приложение. Если опасно для жизни, звоните 103 или 112.",
        );
      }
      return reply(
        "Назовите шестизначный код из раздела «Алиса» в приложении НеЗабудка.",
      );
    }

    // ── Ответ на загадку ──
    if (prev.awaiting === "riddle") {
      if (/^(да|ещ[её]|давай)(\s|$)/.test(cmd)) {
        const t = smallTalk("загадка");
        if (t) return reply(t.text, { state: t.state });
      }
      if (/^(нет|не надо|хватит)(\s|$)/.test(cmd))
        return reply("Хорошо. Нужно что-нибудь ещё?", {
          state: { ask: "more" },
        });
      const t = riddleAnswer(cmd, Number(prev.i));
      return reply(t.text, { state: t.state });
    }

    // ── Составная запись: «болит голова, давление 110 на 80, пульс 90, принял амлодипин» ──
    if (prev.awaiting === "multi") {
      if (/^(да|верно|правильно|записывай|записать|ага|угу|подтверждаю|конечно)(\s|$)/.test(cmd)) {
        const done: string[] = [];
        let warn = "";
        const rec = async (kind: string, a: number, b: number | null, label: string) => {
          const r = await rpc<{ ok: boolean }>("alice_record", { aid, kind, a, b });
          if (r?.ok) done.push(label);
        };
        if (prev.sys && prev.dia) {
          await rec("pressure", Number(prev.sys), Number(prev.dia), `давление ${prev.sys} на ${prev.dia}`);
          if (pressureStatus(Number(prev.sys), Number(prev.dia)).tone === "danger")
            warn = " Давление нужно проверить. Если плохо себя чувствуете, скажите «помогите».";
        }
        if (prev.pulse) await rec("pulse", Number(prev.pulse), null, `пульс ${prev.pulse}`);
        if (prev.sugar) await rec("sugar", Number(prev.sugar), null, `сахар ${num(Number(prev.sugar))}`);
        if (prev.take) {
          const ids = Array.isArray(prev.mids) && prev.mids.length ? prev.mids : null;
          const r = await rpc<{ names: string[] }>("alice_take", { aid, tz, ids });
          if (r?.names?.length) done.push(`принято: ${join(r.names)}`);
        }
        if (prev.sym) {
          try {
            const ok = await rpc<boolean>("alice_note", { aid, txt: String(prev.sym) });
            if (ok) done.push(`жалоба: ${prev.sym}`);
          } catch {
            /* функция alice_note может быть ещё не добавлена в базу — остальное уже записано */
          }
        }
        const onlyNote = done.length === 1 && done[0].startsWith("жалоба:");
        return reply(
          onlyNote
            ? `Записала жалобу «${prev.sym}». Близкие увидят это в приложении. Если станет хуже, скажите «помогите».`
            : done.length
              ? `Записала: ${done.join("; ")}.${warn} Ошиблись? Скажите «отмени запись».`
              : "Не получилось записать. Скажите ещё раз.",
        );
      }
      if (/^(нет|неверно|неправильно|не надо|не записывай|отмена)(\s|$)/.test(cmd))
        return reply("Хорошо, не записываю. Скажите ещё раз.");
    }

    // ── Подтверждение записи показателя ──
    if (prev.awaiting === "rec") {
      // Назвали новое число вместо «да/нет» — это исправление, подтверждаем его
      const nums = (cmd.match(/\d+(?:[.,]\d+)?/g) ?? []).map((x) =>
        Number(x.replace(",", ".")),
      );
      const k = String(prev.kind);
      if (
        k === "pressure" &&
        nums.length >= 2 &&
        REC_OK.pressure(nums[0], nums[1])
      )
        return reply(`Записать давление ${nums[0]} на ${nums[1]}?`, {
          buttons: ["Да", "Нет"],
          state: { awaiting: "rec", kind: "pressure", a: nums[0], b: nums[1] },
        });
      if (k === "pulse" && nums.length === 1 && REC_OK.pulse(nums[0]))
        return reply(`Записать пульс ${nums[0]}?`, {
          buttons: ["Да", "Нет"],
          state: { awaiting: "rec", kind: "pulse", a: nums[0] },
        });
      if (k === "sugar" && nums.length === 1 && REC_OK.sugar(nums[0]))
        return reply(`Записать сахар ${num(nums[0])}?`, {
          buttons: ["Да", "Нет"],
          state: { awaiting: "rec", kind: "sugar", a: nums[0] },
        });
      const kind = String(prev.kind);
      const a = Number(prev.a);
      const b = prev.b == null ? null : Number(prev.b);
      if (
        /^(да|верно|правильно|записывай|записать|ага|угу|подтверждаю|конечно)(\s|$)/.test(
          cmd,
        )
      ) {
        const r = await rpc<{ ok: boolean }>("alice_record", {
          aid,
          kind,
          a,
          b,
        });
        if (!r?.ok)
          return reply("Не получилось записать. Скажите значение ещё раз.");
        if (kind === "pressure") {
          const st = pressureStatus(a, b ?? 0);
          const extra =
            st.tone === "danger"
              ? " Если плохо себя чувствуете, скажите «помогите»."
              : "";
          return reply(
            `Записала давление ${a} на ${b}. Это: ${st.label.toLowerCase()}.${extra} Ошиблись? Скажите «отмени запись».`,
          );
        }
        return reply(
          `Записала ${kind === "pulse" ? "пульс " + a : "сахар " + num(a)}. Ошиблись? Скажите «отмени запись».`,
        );
      }
      if (
        /^(нет|неверно|неправильно|не надо|не записывай|отмена)(\s|$)/.test(
          cmd,
        ) &&
        !parseIntent(cmd, []).type.startsWith("record_")
      ) {
        return reply(
          "Хорошо, не записываю. Скажите значение ещё раз, например: «давление 130 на 80».",
        );
      }
    }

    // ── Отмена: «отмени принятие», «я не принял», «отмени запись» ──
    if (
      (/(^|\s)(отмени|отменить|отмена|убери|удали|верни)(\s|$)/.test(cmd) &&
        /(принят|приём|прием|лекарств|таблет|запис|измерен|давлен|пульс|сахар|упражнен|зарядк|гимнастик)/.test(
          cmd,
        )) ||
      NOT_TAKEN_RE.test(cmd)
    ) {
      const what = /(упражнен|зарядк|гимнастик)/.test(cmd)
        ? "exercise"
        : /(запис|измерен|давлен|пульс|сахар)/.test(cmd)
          ? "record"
          : "take";
      const named = what === "take" ? mentioned(ctx, cmd) : [];
      const r = await rpc<{ ok: boolean; name?: string }>("alice_undo", {
        aid,
        tz,
        what,
        med: named[0]?.id ?? null,
      });
      if (!r?.ok)
        return reply(
          what === "take"
            ? "Сегодня нет отмеченных приёмов, отменять нечего."
            : what === "record"
              ? "Нет свежих записей, отменять нечего."
              : "Сегодня нет отмеченных упражнений.",
        );
      return reply(
        what === "take"
          ? `Отменила приём: ${r.name}. Он снова в списке на сегодня. Не забудьте принять.`
          : what === "record"
            ? `Отменила запись: ${r.name}.`
            : "Отменила отметку об упражнении.",
        { buttons: what === "take" ? ["Какие лекарства"] : [] },
      );
    }

    // ── Подтверждение приёма: «Приняли?» → «да» ──
    if (
      prev.awaiting === "take" &&
      /^(да|приняла|приняли|принял|выпил|выпила|конечно|угу|ага)(\s|$)/.test(
        cmd,
      )
    ) {
      const ids: string[] | null = Array.isArray(prev.ids) ? prev.ids : null;
      const r = await rpc<{ names: string[] }>("alice_take", { aid, tz, ids });
      return reply(
        r.names.length
          ? `Отметила: ${join(r.names)}. Будьте здоровы!`
          : "Это уже отмечено.",
      );
    }
    if (prev.awaiting === "take" && /^(нет|не|позже|потом)/.test(cmd)) {
      return reply("Хорошо. Напомню позже. Не забудьте принять.");
    }

    if (/(отключи|забудь меня|отвяжи)/.test(cmd)) {
      await rpc("alice_unlink", { aid });
      return reply(
        "Хорошо, отключила. Чтобы подключить снова, назовите код из приложения.",
      );
    }

    // ── «Повтори»: говорим последнюю фразу ещё раз, контекст сохраняем ──
    if (REPEAT.test(cmd) && typeof prev.last === "string" && prev.last) {
      return reply(prev.last, {
        state: Object.fromEntries(
          Object.entries(pendingOf(0)).filter(([k]) => k !== "fails"),
        ),
      });
    }

    // ── Пустая команда или «напомни» — сводка для напоминаний ──
    if (!cmd && !isNew) return fallback();
    if (
      !cmd ||
      /^(напомни|напоминание|что у меня сегодня|что сегодня)/.test(cmd)
    ) {
      const due = (ctx.meds ?? []).filter(
        (m) => !m.taken && m.time <= (ctx.now ?? "00:00"),
      );
      const text = `Здравствуйте, ${ctx.name?.split(" ")[0] ?? ""}. ${brief(ctx, tz)}${due.length ? " Приняли?" : ""}`;
      return reply(text, {
        buttons: due.length ? ["Да, принял", "Позже"] : ["Что ты умеешь"],
        state: due.length
          ? { awaiting: "take", ids: due.map((m) => m.id) }
          : {},
      });
    }

    // ── Упражнения (только назначенные врачом) ──
    const doneWord =
      /^(сделал|сделала|готово|выполнил|выполнила|получилось|закончил|закончила|да)(\s|$)/.test(
        cmd,
      );
    if (
      doneWord &&
      (prev.awaiting === "ex" || /(упражнен|зарядк|гимнастик)/.test(cmd))
    ) {
      const id: string | null =
        typeof prev.id === "string" ? prev.id : (pickExercise(ctx)?.id ?? null);
      if (id) {
        const ok = await rpc<boolean>("alice_exercise_done", {
          aid,
          tz,
          ex: id,
          title: exerciseById(id)?.title ?? id,
        });
        const next = exerciseText({
          ...ctx,
          exercises: (ctx.exercises ?? []).map((e) =>
            e.id === id ? { ...e, done: true } : e,
          ),
        });
        return reply(
          `${ok ? "Отлично, записала!" : "Это упражнение не назначено."} ${next.id ? "Следующее: " + next.text : next.text}`,
          {
            state: next.id ? { awaiting: "ex", id: next.id } : {},
            buttons: next.id ? ["Сделал"] : [],
            tts: next.tts
              ? `${ok ? "Отлично, записала!" : "Это упражнение не назначено."} Следующее. ${next.tts}`
              : undefined,
          },
        );
      }
    }
    if (
      /зарядк|упражнен|гимнастик|размяться|размять|тренировк\w* (памяти|ума)|разминк/.test(
        cmd,
      )
    ) {
      const r = exerciseText(
        ctx,
        typeof prev.id === "string" && /ещ[её]|другое|дальше/.test(cmd)
          ? prev.id
          : undefined,
      );
      return reply(r.text, {
        tts: r.tts,
        buttons: r.id ? ["Сделал", "Другое упражнение"] : [],
        state: r.id ? { awaiting: "ex", id: r.id } : {},
      });
    }

    // ── Несколько действий в одной фразе → одно подтверждение ──
    {
      const f = extractFree(cmd);
      // canon() сводит фразу к одному показателю и мог отбросить жалобу: берём её из исходной фразы
      if (!f.symptoms.length) {
        const f0 = extractFree(norm(rawCmd));
        if (f0.symptoms.length) {
          f.symptoms = f0.symptoms;
          f.urgent = f.urgent || f0.urgent;
        }
      }
      const askQ = /(^|\s)ли(\s|$)/.test(cmd);
      const wantsTake = !askQ && /(принял|приняла|выпил|выпила)/.test(cmd);
      const pr =
        f.pressure && f.pressure.dia !== undefined && REC_OK.pressure(f.pressure.sys, f.pressure.dia)
          ? { sys: f.pressure.sys, dia: f.pressure.dia }
          : null;
      const pulse = f.pulse !== undefined && REC_OK.pulse(f.pulse) ? f.pulse : null;
      const sugar = f.sugar !== undefined && REC_OK.sugar(f.sugar) ? f.sugar : null;
      const sym = f.symptoms.join(", ");
      const parts = [pr, pulse !== null, sugar !== null, sym, wantsTake].filter(Boolean).length;
      // Одна жалоба без вопроса («болит голова») — сочувствуем и предлагаем записать для близких.
      const isQuestion = /^(что|как|почему|отчего|зачем|можно|нужно|стоит|подскажи|посоветуй|скажи)(\s|$)|\?|от чего|(^|\s)ли(\s|$)/.test(cmd);
      const onlySym = Boolean(sym) && parts === 1 && !isQuestion;
      if ((parts >= 2 || onlySym) && parseIntent(cmd, []).type !== "sos") {
        const named = wantsTake ? mentioned(ctx, cmd) : [];
        const items: string[] = [];
        if (pr) items.push(`давление ${pr.sys} на ${pr.dia}`);
        if (pulse !== null) items.push(`пульс ${pulse}`);
        if (sugar !== null) items.push(`сахар ${num(sugar)}`);
        if (sym) items.push(`жалобу: ${sym}`);
        if (wantsTake)
          items.push(named.length ? `что приняли ${join(named.map((m) => m.name))}` : "что приняли лекарство");
        const miss = f.pressure && f.pressure.dia === undefined ? " Нижнее давление не расслышала." : "";
        const urgent = f.urgent ? " Если боль сильная или трудно дышать, скажите «вызови скорую»." : "";
        const text = onlySym
          ? `Мне жаль это слышать. Записать жалобу «${sym}» и показать близким?${urgent || " Если стало хуже, скажите «помогите»."}`
          : `Записать: ${items.join(", ")}?${miss}${urgent}`;
        return reply(text, {
          buttons: ["Да", "Нет"],
          state: {
            awaiting: "multi",
            sys: pr?.sys,
            dia: pr?.dia,
            pulse: pulse ?? undefined,
            sugar: sugar ?? undefined,
            sym: sym || undefined,
            take: wantsTake ? 1 : undefined,
            mids: named.map((m) => m.id),
          },
        });
      }
    }

    const intent = parseIntent(cmd, []);
    switch (intent.type) {
      case "sos": {
        const ok = await rpc<boolean>("alice_sos", { aid });
        if (ok) {
          // push родным и врачу; ответ Алисе не задерживаем дольше ~1 с
          await Promise.race([
            alicePush(aid),
            new Promise((r) => setTimeout(r, 1000)),
          ]);
        }
        return reply(SOS_TEXT);
      }
      case "help":
        return reply(HELP, {
          buttons: ["Какие лекарства", "Давление 120 на 80"],
        });
      case "record_pressure": {
        if (!REC_OK.pressure(intent.sys, intent.dia))
          return reply(
            "Не расслышала. Повторите, например: «давление 130 на 80».",
          );
        return reply(`Записать давление ${intent.sys} на ${intent.dia}?`, {
          buttons: ["Да", "Нет"],
          state: {
            awaiting: "rec",
            kind: "pressure",
            a: intent.sys,
            b: intent.dia,
          },
        });
      }
      case "record_pulse": {
        if (!REC_OK.pulse(intent.value))
          return reply("Не расслышала. Скажите, например: «пульс 72».");
        return reply(`Записать пульс ${intent.value}?`, {
          buttons: ["Да", "Нет"],
          state: { awaiting: "rec", kind: "pulse", a: intent.value },
        });
      }
      case "record_sugar": {
        if (!REC_OK.sugar(intent.value))
          return reply("Не расслышала. Скажите, например: «сахар 5,6».");
        return reply(`Записать сахар ${num(intent.value)}?`, {
          buttons: ["Да", "Нет"],
          state: { awaiting: "rec", kind: "sugar", a: intent.value },
        });
      }
      case "not_taken":
        // обычно сюда не доходит: «не принял» разбирается выше как отмена; на всякий случай ничего не отмечаем
        return reply(
          "Хорошо, не отмечаю. Когда примете лекарство, скажите: я принял.",
        );
      case "take_med": {
        const named = mentioned(ctx, cmd);
        const r = await rpc<{ names: string[] }>("alice_take", {
          aid,
          tz,
          ids: named.length ? named.map((m) => m.id) : null,
        });
        if (r.names.length)
          return reply(`Отметила: ${join(r.names)}. Будьте здоровы!`);
        const left = (ctx.meds ?? []).filter((m) => !m.taken);
        return reply(
          left.length
            ? `Сейчас по расписанию приёма нет. Назовите лекарство, например: «принял ${left[0].name}».`
            : "Все лекарства на сегодня уже отмечены.",
        );
      }
      case "meds":
      case "schedule": {
        const due = (ctx.meds ?? []).filter(
          (m) => !m.taken && m.time <= (ctx.now ?? "00:00"),
        );
        return reply(medsStatus(ctx) + (due.length ? " Приняли?" : ""), {
          buttons: due.length ? ["Да, принял"] : [],
          state: due.length
            ? { awaiting: "take", ids: due.map((m) => m.id) }
            : {},
        });
      }
      case "visit":
        return reply(visitText(ctx, tz), {
          buttons: ctx.visit?.status === "upcoming" ? ["Подтверди визит"] : [],
        });
      case "confirm_visit": {
        const ok = await rpc<boolean>("alice_confirm_visit", { aid });
        return reply(
          ok
            ? "Подтвердила визит. Родные увидят это в приложении."
            : "Нечего подтверждать.",
        );
      }
      case "pressure_status": {
        if (!ctx.pressure)
          return reply(
            "Измерений давления пока нет. Скажите, например: «давление 130 на 80».",
          );
        const p = ctx.pressure;
        return reply(
          `Последнее давление ${p.sys} на ${p.dia}, ${when(p.ts, tz)}. ${pressureStatus(p.sys, p.dia).label}.`,
        );
      }
      default: {
        const t = smallTalk(cmd);
        if (t) return reply(t.text, { state: t.state });
        const cur = await currencyText(cmd);
        if (cur) return reply(cur);
        const ai = await aiChat(cmd);
        if (ai) return reply(ai);
        if (extractFree(cmd).symptoms.length)
          return reply(
            "Я не врач и не могу ставить диагноз или советовать лекарства. Если вам плохо, скажите «помогите», и я позову близких. А о жалобах лучше рассказать врачу.",
          );
        return fallback();
      }
    }
  } catch (e) {
    console.error("alice webhook", e);
    // Восстановление: диалог не закрываем и ждём то же самое
    const keep: Record<string, unknown> = { ...pendingOf(0) };
    delete keep.fails;
    return reply(
      "Простите, у меня небольшая заминка со связью. Повторите, пожалуйста, ещё раз.",
      { state: keep, buttons: ["Повтори"] },
    );
  }
}

export async function GET() {
  return NextResponse.json({ ok: true, service: "nezabudka-alice" });
}
