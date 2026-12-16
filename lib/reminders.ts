import { dayKey } from "./utils";

/**
 * Состояние напоминаний на сегодня. Лежит в модуле, а не в компоненте, чтобы
 * не сбрасываться при переходе между экранами и чтобы окно напоминания
 * (ReminderModal) могло сообщить планировщику (ReminderEngine) о «Позже».
 */
export interface Fired {
  /** сколько раз уже напомнили */
  count: number;
  /** когда напомнили в последний раз (мс) */
  last: number;
  /** человек нажал «Позже»: даём ещё одну попытку, даже если повторы выключены */
  snoozed?: boolean;
}

export const fired: Record<string, Fired> = {};

export const firedKey = (medId: string, day = dayKey()) => `${day}:${medId}`;

export function markSnoozed(medId: string) {
  const f = fired[firedKey(medId)];
  if (f) f.snoozed = true;
}

/** Сколько напоминаний допустимо до статуса «пропущено» */
export function reminderLimit(f: Fired, repeatOn: boolean, max: number) {
  return repeatOn ? max : f.snoozed ? 2 : 1;
}
