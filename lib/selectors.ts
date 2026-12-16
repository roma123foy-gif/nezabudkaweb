import { format, subDays } from "date-fns";
import type {
  Measurement,
  Medication,
  PatientData,
  Visit,
  VitalType,
} from "./types";
import { dayKey } from "./utils";

export type MedStatus = "taken" | "missed" | "pending" | "none";

/** Статус приёма лекарства в конкретный день */
export function statusOn(
  d: PatientData,
  med: Medication,
  key: string,
): MedStatus {
  const log = d.logs.find((l) => l.medId === med.id && l.date === key);
  if (log) return log.status;
  if (key === dayKey()) return "pending";
  if (key < med.createdAt) return "none";
  return "missed";
}

export const todayStatus = (d: PatientData, med: Medication): MedStatus =>
  statusOn(d, med, dayKey());

export const sortedMeds = (d: PatientData): Medication[] =>
  [...d.meds].sort((a, b) => a.time.localeCompare(b.time));

export function takenToday(d: PatientData): number {
  return d.meds.filter((m) => todayStatus(d, m) === "taken").length;
}

/** Ближайшее непринятое лекарство */
export function nextMed(d: PatientData): Medication | null {
  const nowHHmm = format(new Date(), "HH:mm");
  const pending = sortedMeds(d).filter((m) => todayStatus(d, m) !== "taken");
  if (pending.length === 0) return null;
  return pending.find((m) => m.time >= nowHHmm) ?? pending[0];
}

export function lastMeasurement(
  d: PatientData,
  type: VitalType,
): Measurement | null {
  const items = d.measurements.filter((m) => m.type === type);
  if (items.length === 0) return null;
  return items.reduce((a, b) => (a.ts > b.ts ? a : b));
}

/** Пропуски за последние N дней (включая сегодняшние явно отмеченные) */
export function missedCount(d: PatientData, medId?: string, days = 7): number {
  const meds = medId ? d.meds.filter((m) => m.id === medId) : d.meds;
  let count = 0;
  for (let i = 0; i < days; i++) {
    const key = dayKey(subDays(new Date(), i));
    for (const m of meds) {
      if (statusOn(d, m, key) === "missed") count++;
    }
  }
  return count;
}

export interface ChartPoint {
  label: string;
  sys?: number;
  dia?: number;
  value?: number;
}

export function chartData(
  ms: Measurement[],
  type: VitalType,
  days = 14,
): ChartPoint[] {
  const out: ChartPoint[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const day = subDays(new Date(), i);
    const key = dayKey(day);
    const items = ms
      .filter((m) => m.type === type && dayKey(new Date(m.ts)) === key)
      .sort((a, b) => a.ts.localeCompare(b.ts));
    const last = items[items.length - 1];
    out.push({
      label: format(day, "d.MM"),
      sys: last?.sys,
      dia: last?.dia,
      value: last?.value,
    });
  }
  return out;
}

/** Через сколько после назначенного времени визит считается прошедшим, даже если врач не нажал «Состоялся» */
export const VISIT_GRACE_MS = 3 * 60 * 60 * 1000;

export function isPastVisit(v: Visit, now = Date.now()): boolean {
  return v.status === "done" || new Date(v.ts).getTime() < now - VISIT_GRACE_MS;
}

/**
 * Ближайший предстоящий визит. Прошедшие не в счёт (иначе старый визит закрывал бы новый).
 * Визит, время которого только что наступило (в пределах льготы), показываем, только если будущих нет.
 */
export function nextVisit(visits: Visit[], now = Date.now()): Visit | undefined {
  const live = visits
    .filter((v) => !isPastVisit(v, now))
    .sort((a, b) => a.ts.localeCompare(b.ts));
  return live.find((v) => new Date(v.ts).getTime() >= now) ?? live[0];
}

/** Прошедшие визиты, новые сверху */
export function pastVisits(visits: Visit[], now = Date.now()): Visit[] {
  return visits
    .filter((v) => isPastVisit(v, now))
    .sort((a, b) => b.ts.localeCompare(a.ts));
}
