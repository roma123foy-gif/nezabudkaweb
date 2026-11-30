export type Role = "patient" | "relative" | "doctor";
export type VitalType = "pressure" | "pulse" | "sugar";

export interface Medication {
  id: string;
  name: string;
  dose: string;
  time: string; // HH:mm
  note?: string;
  createdAt: string; // yyyy-MM-dd
}

export interface IntakeLog {
  id: string;
  medId: string;
  date: string; // yyyy-MM-dd
  status: "taken" | "missed";
  at?: string; // ISO
}

export interface Measurement {
  id: string;
  type: VitalType;
  sys?: number;
  dia?: number;
  value?: number;
  ts: string; // ISO
}

export interface Visit {
  id: string;
  ts: string; // ISO
  doctor: string;
  place: string;
  status: "upcoming" | "confirmed" | "done";
  note?: string;
}

export interface Prescription {
  id: string;
  text: string;
  comment: string;
  ts: string;
}

export interface FeedEvent {
  id: string;
  ts: string;
  kind: "ok" | "miss" | "sos" | "info";
  text: string;
}

export interface ExerciseAssignment {
  id: string;
  exerciseId: string;
  time: string; // HH:mm
}

export interface ExerciseLog {
  exerciseId: string;
  date: string; // yyyy-MM-dd
}

export interface PatientData {
  id: string;
  name: string;
  age: number | null;
  condition: string;
  meds: Medication[];
  logs: IntakeLog[];
  measurements: Measurement[];
  visits: Visit[];
  prescriptions: Prescription[];
  feed: FeedEvent[];
  plan: ExerciseAssignment[];
  exLogs: ExerciseLog[];
}

export type ScenarioAction = "meds" | "vitals" | "sos";

export interface Scenario {
  id: string;
  phrase: string;
  action: ScenarioAction;
  patientId: string;
}

export interface Exercise {
  id: string;
  title: string;
  icon: "eye" | "wind" | "apple" | "brain" | "hand" | "steps";
  seconds: number;
  kind: "body" | "hands" | "memory";
  instruction: string;
}

export interface Settings {
  /** Голосовые напоминания о лекарствах, пока приложение открыто */
  voiceReminders: boolean;
  /** Системные уведомления браузера */
  notifications: boolean;
  /** Слушать всегда: команды со словом «Незабудка» / «Алиса» */
  handsFree: boolean;
  /** Повторять напоминание, если пациент не ответил (3 раза с интервалом 5 минут) */
  repeatReminders: boolean;
  /** Размер текста: 100% / 112% / 125% */
  fontScale: 100 | 112 | 125;
}

export interface Profile {
  id: string;
  role: Role;
  fullName: string;
  birthYear: number | null;
  condition: string | null;
  inviteCode: string | null;
}
