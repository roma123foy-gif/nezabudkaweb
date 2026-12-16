import { subDays } from "date-fns";
import type { PatientData } from "./types";
import { statusOn } from "./selectors";
import { dayKey } from "./utils";

export interface Facts {
  n: number;
  avgSys: number;
  avgDia: number;
  high: number;
  low: number;
  taken: number;
  missed: number;
  sos: number;
  complaints: string[];
}

export function weekFacts(d: PatientData): Facts {
  const since = subDays(new Date(), 7).toISOString();
  const p = d.measurements.filter((m) => m.type === "pressure" && m.ts >= since && m.sys && m.dia);
  const avg = (k: "sys" | "dia") =>
    p.length ? Math.round(p.reduce((s, m) => s + (m[k] ?? 0), 0) / p.length) : 0;
  let taken = 0;
  let missed = 0;
  for (let i = 0; i < 7; i++) {
    const key = dayKey(subDays(new Date(), i));
    for (const m of d.meds) {
      const s = statusOn(d, m, key);
      if (s === "taken") taken++;
      else if (s === "missed") missed++;
    }
  }
  const week = d.feed.filter((e) => e.ts >= since);
  return {
    n: p.length,
    avgSys: avg("sys"),
    avgDia: avg("dia"),
    high: p.filter((m) => (m.sys ?? 0) >= 140 || (m.dia ?? 0) >= 90).length,
    low: p.filter((m) => (m.sys ?? 0) < 100 || (m.dia ?? 0) < 60).length,
    taken,
    missed,
    sos: week.filter((e) => e.kind === "sos").length,
    complaints: [...new Set(week.filter((e) => e.text.startsWith("Жалоба:")).map((e) => e.text.slice(8)))],
  };
}

export const factsText = (f: Facts) =>
  `Измерений давления за неделю: ${f.n}. ${f.n ? `Среднее ${f.avgSys}/${f.avgDia}. Повышенных: ${f.high}. Пониженных: ${f.low}.` : ""}
Приёмов лекарств: принято ${f.taken}, пропущено ${f.missed}. Вызовов SOS: ${f.sos}.
Жалобы: ${f.complaints.length ? f.complaints.join("; ") : "не было"}.`;

/** Сводка без нейросети — по тем же цифрам */
export function localSummary(f: Facts): string {
  const s: string[] = [];
  s.push(
    f.n
      ? `За неделю ${f.n} измерений давления, в среднем ${f.avgSys}/${f.avgDia}.`
      : "За неделю давление не измеряли.",
  );
  if (f.high) s.push(`Повышенное давление было ${f.high} раз.`);
  if (f.low) s.push(`Пониженное давление было ${f.low} раз.`);
  s.push(`Лекарства: принято ${f.taken}, пропущено ${f.missed}.`);
  if (f.complaints.length) s.push(`Жалобы: ${f.complaints.join("; ")}.`);
  if (f.sos) s.push(`Был вызов SOS: ${f.sos}.`);
  if (f.high >= 2 || f.missed >= 3 || f.complaints.length || f.sos)
    s.push("Стоит обсудить это с врачом.");
  else s.push("Всё спокойно, так держать.");
  return s.join(" ");
}
