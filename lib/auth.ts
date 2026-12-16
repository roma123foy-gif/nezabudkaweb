import { clearCache } from "./cache";
import { clearQueue } from "./queue";
import { unregisterPush } from "./native";
import { supabase } from "./supabase";
import type { Role } from "./types";
import { useUI } from "./ui";
import { stopListening, stopSpeaking, unlockSpeech } from "./voice";

export const ROLE_HOME: Record<Role, string> = {
  patient: "/patient",
  relative: "/relative",
  doctor: "/doctor",
};

export const ROLE_LABEL: Record<Role, string> = {
  patient: "Пациент",
  relative: "Родственник",
  doctor: "Врач",
};

const ERRORS: [RegExp, string][] = [
  [/invalid login credentials/i, "Неверная почта или пароль"],
  [
    /user already registered|already been registered/i,
    "Эта почта уже зарегистрирована. Войдите в аккаунт",
  ],
  [
    /password should be at least|weak password/i,
    "Пароль слишком простой: не короче 6 символов",
  ],
  [
    /email not confirmed/i,
    "Почта не подтверждена. Откройте письмо, которое мы отправили",
  ],
  [/rate limit|too many/i, "Слишком много попыток. Подождите минуту"],
  [/invalid email|unable to validate email/i, "Проверьте адрес почты"],
  [/failed to fetch|network/i, "Нет связи с сервером. Проверьте интернет. В мобильной сети попробуйте Wi‑Fi: некоторые операторы блокируют соединение."],
];

export function friendlyError(message: string): string {
  return ERRORS.find(([re]) => re.test(message))?.[1] ?? message;
}

export async function signIn(email: string, password: string) {
  unlockSpeech();
  useUI.getState().setUnlocked(true);
  const { error } = await supabase.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error) throw new Error(friendlyError(error.message));
}

export interface SignUpInput {
  role: Role;
  fullName: string;
  email: string;
  password: string;
  birthYear?: string;
  condition?: string;
  inviteCode?: string;
}

/** Возвращает true, если нужно подтвердить почту (в Supabase включено подтверждение) */
export async function signUp(i: SignUpInput): Promise<boolean> {
  unlockSpeech();
  useUI.getState().setUnlocked(true);
  const { data, error } = await supabase.auth.signUp({
    email: i.email.trim(),
    password: i.password,
    options: {
      data: {
        role: i.role,
        full_name: i.fullName.trim(),
        birth_year: i.birthYear ?? "",
        condition: i.condition ?? "",
        invite_code: i.inviteCode ?? "",
      },
    },
  });
  if (error) throw new Error(friendlyError(error.message));
  return !data.session;
}

/** Выход: гасит голос, микрофон и окна, затем завершает сессию */
export async function signOut() {
  stopSpeaking();
  stopListening();
  const ui = useUI.getState();
  ui.setReminder(null);
  ui.closeSos();
  ui.setBusy(false);
  ui.hideToast();
  // не теряем то, что сделано без интернета: пробуем отправить очередь (не дольше 4 секунд)
  try {
    if (typeof navigator !== "undefined" && navigator.onLine) {
      const { useStore } = await import("./store");
      await Promise.race([
        useStore.getState().flushQueue(),
        new Promise((r) => setTimeout(r, 4000)),
      ]);
    }
  } catch {
    /* не вышло — выходим всё равно */
  }
  await unregisterPush();
  clearCache();
  clearQueue();
  await supabase.auth.signOut();
}

export async function requestPasswordReset(email: string) {
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
    redirectTo: `${window.location.origin}/reset`,
  });
  if (error) throw new Error(friendlyError(error.message));
}

export async function setNewPassword(password: string) {
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw new Error(friendlyError(error.message));
}
