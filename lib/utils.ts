import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { format } from "date-fns";

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));

export const dayKey = (d: Date = new Date()) => format(d, "yyyy-MM-dd");

export const uid = () =>
  Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

export type Tone = "ok" | "warn" | "danger";

export function pressureStatus(
  sys: number,
  dia: number,
): { label: string; tone: Tone } {
  if (sys >= 160 || dia >= 100) return { label: "Высокое", tone: "danger" };
  if (sys >= 140 || dia >= 90) return { label: "Повышенное", tone: "warn" };
  if (sys < 100 || dia < 60) return { label: "Низкое", tone: "warn" };
  return { label: "Норма", tone: "ok" };
}

export const toneClasses: Record<Tone, string> = {
  ok: "bg-ok-soft text-green-800",
  warn: "bg-warn-soft text-warn",
  danger: "bg-sos-soft text-red-800",
};

/** «78 лет», «71 год», «72 года» */
export function ageText(age: number | null): string {
  if (age === null) return "";
  const n = age % 100;
  const m = age % 10;
  const word =
    n >= 11 && n <= 14
      ? "лет"
      : m === 1
        ? "год"
        : m >= 2 && m <= 4
          ? "года"
          : "лет";
  return `${age} ${word}`;
}
