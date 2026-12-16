"use client";

import { useEffect } from "react";
import { BellRing } from "lucide-react";
import { handleSpeech, medReminderPhrase } from "@/lib/assistant";
import { fired, firedKey, reminderLimit } from "@/lib/reminders";
import { getPid } from "@/lib/store";
import { sortedMeds, todayStatus } from "@/lib/selectors";
import { useStore } from "@/lib/store";
import { useUI } from "@/lib/ui";
import { dayKey } from "@/lib/utils";
import {
  isSpeaking,
  notificationsSupported,
  recognitionSupported,
  speak,
  startListening,
  stopListening,
  ttsSupported,
  unlockSpeech,
} from "@/lib/voice";
import { isNative, syncMedReminders } from "@/lib/native";
import { ReminderModal } from "./ReminderModal";

const REPEAT_MS = 5 * 60 * 1000; // повтор напоминания каждые 5 минут
const MAX_REMINDS = 3; // после трёх напоминаний без ответа приём считается пропущенным
const GRACE_MIN = 120; // не напоминать о приёме, просроченном больше чем на 2 часа

function notify(title: string, body: string, tag: string) {
  if (!notificationsSupported()) return;
  if (!useStore.getState().settings.notifications) return;
  if (Notification.permission !== "granted") return;
  const opts = { body, tag, icon: "/icon-192.png" };
  const fallback = () => {
    try {
      new Notification(title, opts);
    } catch {
      /* уведомления недоступны */
    }
  };
  // На Android уведомления показываются только через сервис-воркер
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.ready
      .then((reg) => reg.showNotification(title, opts))
      .catch(fallback);
  } else {
    fallback();
  }
}

/** Планировщик голосовых напоминаний + режим «слушать всегда» + баннер разблокировки звука */
export function ReminderEngine() {
  const voiceReminders = useStore((s) => s.settings.voiceReminders);
  const handsFree = useStore((s) => s.settings.handsFree);
  const unlocked = useUI((s) => s.audioUnlocked);
  const setUnlocked = useUI((s) => s.setUnlocked);

  // Браузер разрешает озвучку после первого касания
  useEffect(() => {
    if (unlocked) return;
    const unlock = () => {
      unlockSpeech();
      setUnlocked(true);
    };
    window.addEventListener("pointerdown", unlock, { once: true });
    return () => window.removeEventListener("pointerdown", unlock);
  }, [unlocked, setUnlocked]);

  // В приложении для телефона напоминания ставятся в систему и приходят при закрытом приложении
  const meds = useStore((s) => s.data[getPid()]?.meds);
  const logs = useStore((s) => s.data[getPid()]?.logs);
  const notifOn = useStore((s) => s.settings.notifications);
  const repeatOn = useStore((s) => s.settings.repeatReminders);
  useEffect(() => {
    if (!isNative() || !voiceReminders || !meds) return;
    const st = useStore.getState();
    const d = st.data[getPid()];
    if (!d) return;
    void syncMedReminders(
      sortedMeds(d).map((m) => ({
        id: m.id,
        name: m.name,
        time: m.time,
        body: medReminderPhrase(d, m),
        doneToday: todayStatus(d, m) !== "pending",
      })),
      (medId) => void useStore.getState().takeMed(getPid(), medId),
      repeatOn ? 3 : 1,
    );
  }, [voiceReminders, meds, logs, notifOn, repeatOn]);

  // Планировщик напоминаний
  useEffect(() => {
    if (!voiceReminders) return;

    const tick = () => {
      const st = useStore.getState();
      const ui = useUI.getState();
      if (!st.settings.voiceReminders) return;
      const d = st.data[getPid()];
      if (!d) return;
      const now = new Date();
      const nowMin = now.getHours() * 60 + now.getMinutes();
      const key = dayKey(now);

      for (const med of sortedMeds(d)) {
        if (todayStatus(d, med) !== "pending") continue;
        const [h, m] = med.time.split(":").map(Number);
        const late = nowMin - (h * 60 + m);
        if (late < 0 || late > GRACE_MIN) continue;

        // Чужое окно или SOS на экране: новое окно поверх не открываем.
        // Но окно по ЭТОМУ же лекарству, которое никто не трогает, не должно
        // блокировать повторы и статус «пропущено» — иначе близкие ничего не узнают.
        const blocked =
          ui.sosOpen ||
          (!!ui.activeReminder && ui.activeReminder.medId !== med.id);

        const k = firedKey(med.id, key);
        const f = fired[k];
        if (!f) {
          if (blocked) continue;
          fired[k] = { count: 1, last: Date.now() };
          ui.setReminder({ kind: "med", medId: med.id });
          notify("Пора принять лекарство", medReminderPhrase(d, med), k);
          return;
        }
        if (Date.now() - f.last < REPEAT_MS) continue;
        if (f.count >= reminderLimit(f, st.settings.repeatReminders, MAX_REMINDS)) {
          void st.markMissed(getPid(), med.id);
          // окно по этому лекарству закрываем: оно уже не актуально
          if (ui.activeReminder?.medId === med.id) ui.setReminder(null);
          ui.showToast(
            `${med.name}: приём пропущен, близкие уведомлены`,
            "error",
          );
          continue;
        }
        if (blocked) continue;
        fired[k] = { ...f, count: f.count + 1, last: Date.now() };
        ui.setReminder({ kind: "med", medId: med.id });
        notify("Напоминаю ещё раз", medReminderPhrase(d, med), k);
        return;
      }
    };

    const first = setTimeout(tick, 1500);
    const timer = setInterval(tick, 15000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [voiceReminders]);

  // Режим «слушать всегда»: команды вида «Незабудка, пил ли я таблетки»
  useEffect(() => {
    if (!handsFree || !recognitionSupported()) return;
    let active = false;
    let alive = true;
    const loop = setInterval(() => {
      const ui = useUI.getState();
      if (!alive || active || ui.voiceBusy || ui.activeReminder || isSpeaking())
        return;
      active = true;
      startListening({
        onResult: (text) => {
          const m = text
            .toLowerCase()
            .match(/^\s*(незабудка|не забудка|не забудь|алиса)[\s,.!]*(.*)$/);
          if (!m) return; // без слова-обращения ничего не делаем
          const cmd = m[2].trim();
          if (!cmd) {
            speak("Слушаю вас.");
            return;
          }
          const reply = handleSpeech(cmd);
          useUI.getState().showToast(`«${cmd}» — ${reply}`, "info");
        },
        onEnd: () => {
          active = false;
        },
        onError: (msg) => {
          if (msg.includes("доступ")) {
            useStore.getState().setSettings({ handsFree: false });
            useUI.getState().showToast(msg, "error");
          }
        },
      });
    }, 1500);
    return () => {
      alive = false;
      clearInterval(loop);
      stopListening();
    };
  }, [handsFree]);

  return (
    <>
      <ReminderModal />
      {voiceReminders && !unlocked && ttsSupported() && (
        <button
          onClick={() => {
            unlockSpeech();
            setUnlocked(true);
          }}
          className="fixed inset-x-0 top-0 z-[55] mx-auto flex w-full max-w-md items-center justify-center gap-3 bg-warn px-5 py-4 text-lg font-bold text-paper shadow-lg"
        >
          <BellRing size={28} />
          Коснитесь, чтобы включить голос напоминаний
        </button>
      )}
    </>
  );
}
