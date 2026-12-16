import { handleSpeech } from "./assistant";
import { extractFree, lonelyNumber, type Free } from "./freeSpeech";
import { norm, parseIntent } from "./intents";
import { nextMed } from "./selectors";
import { getPid, useStore } from "./store";
import { useUI } from "./ui";
import { pressureStatus } from "./utils";
import { speak } from "./voice";

let pendingSys: { sys: number; at: number } | null = null;

const okPressure = (sys: number, dia: number) =>
  sys >= 60 && sys <= 260 && dia >= 30 && dia <= 160 && dia < sys;

/** Ответ нейросети (если на сервере настроен ключ); при любой ошибке вернёт null */
async function askAi(text: string): Promise<Free | null> {
  try {
    const r = await fetch("/api/ai", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "parse", text }),
      signal: AbortSignal.timeout(7000),
    });
    if (!r.ok) return null;
    const j = (await r.json()) as { parsed?: Free };
    return j.parsed ?? null;
  } catch {
    return null;
  }
}

/** Свободная речь: «сегодня болела голова, давление примерно 140» */
export async function handleFreeSpeech(heard: string): Promise<string> {
  const st = useStore.getState();
  const pid = getPid();
  const intent = parseIntent(
    heard,
    st.scenarios.filter((s) => s.patientId === pid),
  );

  // SOS и любые явные команды — прежним путём
  if (intent.type === "sos") return handleSpeech(heard);

  // Уточнение нижнего давления
  const lone = lonelyNumber(heard);
  if (pendingSys && Date.now() - pendingSys.at < 60_000 && lone !== null) {
    const { sys } = pendingSys;
    pendingSys = null;
    if (!okPressure(sys, lone)) {
      const r = "Не поняла значения давления. Скажите, например: давление 130 на 80.";
      speak(r);
      return r;
    }
    void st.addMeasurement(pid, { type: "pressure", sys, dia: lone });
    const r = `Записала давление ${sys} на ${lone}. ${pressureStatus(sys, lone).label}.`;
    speak(r);
    return r;
  }

  let free = extractFree(heard);
  const hasLocal =
    free.symptoms.length > 0 ||
    (free.pressure && free.pressure.dia === undefined) ||
    free.pulse !== undefined ||
    free.sugar !== undefined;

  const t = norm(heard);
  const wantsTake = !/(^|\s)ли(\s|$)/.test(t) && /(принял|приняла|выпил|выпила)/.test(t);
  const parts =
    (free.pressure ? 1 : 0) + (free.pulse !== undefined ? 1 : 0) + (free.sugar !== undefined ? 1 : 0) +
    (free.symptoms.length ? 1 : 0) + (wantsTake ? 1 : 0);

  // Одно простое действие (полное давление, «я принял», расписание...) — прежний обработчик
  if (!free.symptoms.length && parts < 2 && intent.type !== "unknown" && !(free.pressure && free.pressure.dia === undefined)) {
    return handleSpeech(heard);
  }

  // Совсем непонятно — пробуем нейросеть (если настроена), иначе обычный ответ «не поняла»
  if (!hasLocal && intent.type === "unknown") {
    const ai = await askAi(heard);
    if (!ai) return handleSpeech(heard);
    free = ai;
  }

  const out: string[] = [];
  const p = free.pressure;
  if (p) {
    if (p.dia !== undefined) {
      if (okPressure(p.sys, p.dia)) {
        void st.addMeasurement(pid, { type: "pressure", sys: p.sys, dia: p.dia });
        out.push(`Записала давление ${p.sys} на ${p.dia}. ${pressureStatus(p.sys, p.dia).label}.`);
      } else out.push("Давление не поняла. Скажите, например: давление 130 на 80.");
    } else if (p.sys >= 60 && p.sys <= 260) {
      pendingSys = { sys: p.sys, at: Date.now() };
      out.push(`Верхнее давление ${p.sys}. А нижнее какое?`);
    }
  }
  if (free.pulse !== undefined && free.pulse >= 30 && free.pulse <= 220) {
    void st.addMeasurement(pid, { type: "pulse", value: free.pulse });
    out.push(`Записала пульс ${free.pulse}.`);
  }
  if (free.sugar !== undefined && free.sugar >= 1 && free.sugar <= 40) {
    void st.addMeasurement(pid, { type: "sugar", value: free.sugar });
    out.push(`Записала сахар ${free.sugar}.`);
  }
  if (free.symptoms.length) {
    void st.logNote(pid, `Жалоба: ${free.symptoms.join(", ")}`);
    out.push(`Записала жалобу: ${free.symptoms.join(", ")}. Передам близким и врачу.`);
  }
  if (free.urgent) {
    useUI.getState().showToast("Если стало плохо — нажмите SOS или позвоните 103", "error");
    out.push("Если боль сильная или трудно дышать, нажмите SOS или позвоните один ноль три.");
  }
  if (wantsTake) {
    const d = st.data[pid];
    const named = d.meds.filter((m) => {
      const stem = norm(m.name).slice(0, 6);
      return stem.length >= 4 && t.includes(stem);
    });
    const list = named.length ? named : nextMed(d) ? [nextMed(d)!] : [];
    if (list.length) {
      list.forEach((m) => void st.takeMed(pid, m.id));
      out.push(`Отметила, что вы приняли ${list.map((m) => m.name).join(", ")}.`);
    } else out.push("Все лекарства на сегодня уже приняты.");
  }
  if (!out.length) return handleSpeech(heard);
  const reply = out.join(" ");
  speak(reply);
  return reply;
}
