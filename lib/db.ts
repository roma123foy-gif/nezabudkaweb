/* Чтение данных из Supabase и приведение к типам приложения */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { format, subDays } from "date-fns";
import { supabase } from "./supabase";
import type {
  ExerciseAssignment,
  ExerciseLog,
  FeedEvent,
  IntakeLog,
  Measurement,
  Medication,
  PatientData,
  Prescription,
  Profile,
  Scenario,
  Visit,
} from "./types";

export function check(res: {
  data: any;
  error: { message: string } | null;
}): any {
  if (res.error) throw new Error(res.error.message);
  return res.data;
}

const iso = (v: string) => new Date(v).toISOString();

export const mapProfile = (r: any): Profile => ({
  id: r.id,
  role: r.role,
  fullName: r.full_name,
  birthYear: r.birth_year ?? null,
  condition: r.condition ?? null,
  inviteCode: r.invite_code ?? null,
});

const mapMed = (r: any): Medication => ({
  id: r.id,
  name: r.name,
  dose: r.dose,
  time: String(r.time).slice(0, 5),
  note: r.note ?? undefined,
  createdAt: r.created_on,
});

const mapLog = (r: any): IntakeLog => ({
  id: r.id,
  medId: r.med_id,
  date: r.date,
  status: r.status,
  at: r.at ? iso(r.at) : undefined,
});

const mapMeasurement = (r: any): Measurement => ({
  id: r.id,
  type: r.type,
  sys: r.sys ?? undefined,
  dia: r.dia ?? undefined,
  value: r.value ?? undefined,
  ts: iso(r.ts),
});

const mapVisit = (r: any): Visit => ({
  id: r.id,
  ts: iso(r.ts),
  doctor: r.doctor,
  place: r.place,
  status: r.status,
  note: r.note ?? undefined,
});

const mapRx = (r: any): Prescription => ({
  id: r.id,
  text: r.text,
  comment: r.comment,
  ts: iso(r.ts),
});

const mapPlan = (r: any): ExerciseAssignment => ({
  id: r.id,
  exerciseId: r.exercise_id,
  time: String(r.time).slice(0, 5),
});

const mapExLog = (r: any): ExerciseLog => ({
  exerciseId: r.exercise_id,
  date: r.date,
});

const mapEvent = (r: any): FeedEvent => ({
  id: r.id,
  ts: iso(r.ts),
  kind: r.kind,
  text: r.text,
});

const mapScenario = (r: any): Scenario => ({
  id: r.id,
  phrase: r.phrase,
  action: r.action,
  patientId: r.patient_id,
});

/** Все данные одного пациента (последние 14 дней измерений, 8 дней приёмов) */
export async function fetchPatient(
  pid: string,
): Promise<{ patient: PatientData; scenarios: Scenario[] }> {
  const since = subDays(new Date(), 14).toISOString();
  const logsFrom = format(subDays(new Date(), 8), "yyyy-MM-dd");

  const [prof, meds, logs, ms, visits, rx, events, scenarios, plan, exLogs] =
    await Promise.all([
      supabase.from("profiles").select("*").eq("id", pid).single(),
      supabase
        .from("medications")
        .select("*")
        .eq("patient_id", pid)
        .order("time"),
      supabase
        .from("intake_logs")
        .select("*")
        .eq("patient_id", pid)
        .gte("date", logsFrom),
      supabase
        .from("measurements")
        .select("*")
        .eq("patient_id", pid)
        .gte("ts", since)
        .order("ts"),
      supabase.from("visits").select("*").eq("patient_id", pid).order("ts"),
      supabase
        .from("prescriptions")
        .select("*")
        .eq("patient_id", pid)
        .order("ts", { ascending: false })
        .limit(50),
      supabase
        .from("events")
        .select("*")
        .eq("patient_id", pid)
        .order("ts", { ascending: false })
        .limit(60),
      supabase.from("scenarios").select("*").eq("patient_id", pid),
      supabase
        .from("exercise_assignments")
        .select("*")
        .eq("patient_id", pid)
        .order("time"),
      supabase
        .from("exercise_logs")
        .select("*")
        .eq("patient_id", pid)
        .gte("date", logsFrom),
    ]);

  const p = mapProfile(check(prof));
  return {
    patient: {
      id: p.id,
      name: p.fullName,
      age: p.birthYear ? new Date().getFullYear() - p.birthYear : null,
      condition: p.condition ?? "",
      meds: (check(meds) as any[]).map(mapMed),
      logs: (check(logs) as any[]).map(mapLog),
      measurements: (check(ms) as any[]).map(mapMeasurement),
      visits: (check(visits) as any[]).map(mapVisit),
      prescriptions: (check(rx) as any[]).map(mapRx),
      feed: (check(events) as any[]).map(mapEvent),
      plan: (check(plan) as any[]).map(mapPlan),
      exLogs: (check(exLogs) as any[]).map(mapExLog),
    },
    scenarios: (check(scenarios) as any[]).map(mapScenario),
  };
}

/** Пациенты, к которым у пользователя есть доступ */
export async function fetchAccessible(me: Profile): Promise<Profile[]> {
  if (me.role === "patient") return [me];
  const links = check(
    await supabase.from("links").select("patient_id").eq("viewer_id", me.id),
  ) as any[];
  const ids = links.map((l) => l.patient_id);
  if (ids.length === 0) return [];
  const rows = check(
    await supabase.from("profiles").select("*").in("id", ids),
  ) as any[];
  return rows.map(mapProfile);
}

/** Родственники и врачи, подключённые к пациенту */
export async function fetchViewers(pid: string): Promise<Profile[]> {
  const links = check(
    await supabase.from("links").select("viewer_id").eq("patient_id", pid),
  ) as any[];
  const ids = links.map((l) => l.viewer_id);
  if (ids.length === 0) return [];
  const rows = check(
    await supabase.from("profiles").select("*").in("id", ids),
  ) as any[];
  return rows.map(mapProfile);
}
