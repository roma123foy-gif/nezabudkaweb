import { create } from "zustand";

export type ToastTone = "info" | "ok" | "error";

export type Reminder = { kind: "med"; medId: string };

/**
 * Состояние отправки SOS:
 * sending — отправляем, sent — доставлено близким, alone — записано, но уведомлять некого,
 * failed — отправить не удалось
 */
export type SosStatus = "sending" | "sent" | "alone" | "failed";

interface UI {
  sosOpen: boolean;
  sosStatus: SosStatus;
  setSosStatus: (s: SosStatus) => void;
  toast: { id: number; text: string; tone: ToastTone } | null;
  activeReminder: Reminder | null;
  /** Микрофон занят диалогом (кнопка «Спросить голосом», напоминание) */
  voiceBusy: boolean;
  /** Пользователь уже коснулся экрана — браузер разрешил озвучку */
  audioUnlocked: boolean;
  openSos: () => void;
  closeSos: () => void;
  showToast: (text: string, tone?: ToastTone) => void;
  hideToast: () => void;
  setReminder: (r: Reminder | null) => void;
  setBusy: (b: boolean) => void;
  setUnlocked: (b: boolean) => void;
}

let toastTimer: ReturnType<typeof setTimeout> | undefined;

export const useUI = create<UI>((set) => ({
  sosOpen: false,
  sosStatus: "sending",
  setSosStatus: (sosStatus) => set({ sosStatus }),
  toast: null,
  activeReminder: null,
  voiceBusy: false,
  audioUnlocked: false,
  openSos: () => set({ sosOpen: true }),
  closeSos: () => set({ sosOpen: false }),
  showToast: (text, tone = "info") => {
    if (toastTimer) clearTimeout(toastTimer);
    set({ toast: { id: Date.now(), text, tone } });
    toastTimer = setTimeout(() => set({ toast: null }), 5000);
  },
  hideToast: () => set({ toast: null }),
  setReminder: (activeReminder) => set({ activeReminder }),
  setBusy: (voiceBusy) => set({ voiceBusy }),
  setUnlocked: (audioUnlocked) => set({ audioUnlocked }),
}));
