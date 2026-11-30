import type { Scenario } from "./types";

export type Intent =
  | { type: "sos" }
  | { type: "meds" }
  | { type: "take_med" }
  | { type: "schedule" }
  | { type: "visit" }
  | { type: "confirm_visit" }
  | { type: "help" }
  | { type: "pressure_status" }
  | { type: "record_pressure"; sys: number; dia: number }
  | { type: "record_pulse"; value: number }
  | { type: "record_sugar"; value: number }
  | { type: "unknown" };

export const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/(\d),(\d)/g, "$1.$2")
    .replace(/[,!?;:«»"]/g, " ")
    .replace(/\.(?!\d)/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Разбор фразы пациента. Сначала проверяются сценарии, настроенные родственником. */
export function parseIntent(raw: string, scenarios: Scenario[]): Intent {
  const t = norm(raw);

  for (const s of scenarios) {
    const p = norm(s.phrase);
    if (p && t.includes(p)) {
      if (s.action === "meds") return { type: "meds" };
      if (s.action === "sos") return { type: "sos" };
      return { type: "pressure_status" };
    }
  }

  if (/скор|на помощь|sos|помогите|мне плохо/.test(t)) return { type: "sos" };

  if (/что (ты )?умеешь|справк|что можно сказать/.test(t))
    return { type: "help" };

  if (/подтверд\w*\s+(мой\s+)?визит/.test(t)) return { type: "confirm_visit" };
  if (/когда.*(врач|визит|приём|прием)|ближайш\w+ визит|визит к врачу/.test(t))
    return { type: "visit" };

  const pressure = t.match(/давлени\w*\D{0,12}?(\d{2,3})\D{1,8}?(\d{2,3})/);
  if (pressure) {
    return {
      type: "record_pressure",
      sys: Number(pressure[1]),
      dia: Number(pressure[2]),
    };
  }

  const pulse = t.match(/пульс\w*\D{0,12}?(\d{2,3})/);
  if (pulse) return { type: "record_pulse", value: Number(pulse[1]) };

  const sugarWords = t.match(/сахар\w*\D{0,12}?(\d{1,2})\s*(?:и|точка)\s*(\d)/);
  if (sugarWords) {
    return {
      type: "record_sugar",
      value: Number(`${sugarWords[1]}.${sugarWords[2]}`),
    };
  }
  const sugar = t.match(/сахар\w*\D{0,12}?(\d{1,2}(?:\.\d{1,2})?)/);
  if (sugar) return { type: "record_sugar", value: Number(sugar[1]) };

  if (/давлени/.test(t)) return { type: "pressure_status" };

  // «какие лекарства сегодня», «что мне принять» — расписание
  if (/какие.*(лекарств|таблет)|что.*(принять|пить|выпить)|расписани/.test(t))
    return { type: "schedule" };

  const asksQuestion = /(^|\s)ли(\s|$)/.test(t);
  // «я принял», «выпил таблетку» — отметить приём (не вопрос «пил ли я»)
  if (!asksQuestion && /(принял|приняла|выпил|выпила)/.test(t))
    return { type: "take_med" };

  if (/таблет|лекарств|препарат|пил|принял|выпил/.test(t))
    return { type: "meds" };

  return { type: "unknown" };
}
