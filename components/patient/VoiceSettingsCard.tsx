"use client";

import { BellRing, Ear, FlaskConical } from "lucide-react";
import { usePatient } from "@/lib/store";
import { nextMed } from "@/lib/selectors";
import { useStore } from "@/lib/store";
import { useUI } from "@/lib/ui";
import {
  notificationsSupported,
  recognitionSupported,
  speak,
  ttsSupported,
  unlockSpeech,
} from "@/lib/voice";
import { isNative, requestNativeNotifications } from "@/lib/native";
import { Button } from "../ui/button";
import { Card } from "../ui/card";
import { Switch } from "../ui/switch";

export function VoiceSettingsCard() {
  const settings = useStore((s) => s.settings);
  const setSettings = useStore((s) => s.setSettings);
  const d = usePatient();
  const setUnlocked = useUI((s) => s.setUnlocked);
  const setReminder = useUI((s) => s.setReminder);
  const showToast = useUI((s) => s.showToast);

  function toggleReminders(v: boolean) {
    setSettings({ voiceReminders: v });
    if (v) {
      unlockSpeech();
      setUnlocked(true);
      if (
        !speak(
          "Голосовые напоминания включены. Я буду напоминать о лекарствах.",
        )
      ) {
        showToast("Голосовые функции недоступны, используйте кнопки", "error");
      }
      if (isNative()) {
        requestNativeNotifications().then((ok) => {
          setSettings({ notifications: ok });
          if (!ok)
            showToast("Разрешите уведомления в настройках телефона", "error");
        });
      } else if (
        notificationsSupported() &&
        Notification.permission === "default"
      ) {
        Notification.requestPermission().then((p) =>
          setSettings({ notifications: p === "granted" }),
        );
      } else if (notificationsSupported()) {
        setSettings({ notifications: Notification.permission === "granted" });
      }
    } else {
      showToast("Голосовые напоминания выключены");
    }
  }

  function testReminder() {
    unlockSpeech();
    setUnlocked(true);
    const med = nextMed(d) ?? d.meds[0];
    if (!med) return showToast("Нет лекарств для проверки", "error");
    setReminder({ kind: "med", medId: med.id });
  }

  return (
    <Card className="space-y-5 p-5">
      <div className="flex items-center gap-3">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-brand-soft text-brand">
          <BellRing size={28} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xl font-bold leading-tight">
            Голосовые напоминания
          </p>
          <p className="text-base text-muted">
            Скажу, когда пора принять лекарство
          </p>
        </div>
        <Switch
          on={settings.voiceReminders}
          onChange={toggleReminders}
          label="Голосовые напоминания"
        />
      </div>

      <div className="flex items-center gap-3">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-ok-soft text-ok">
          <Ear size={28} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xl font-bold leading-tight">Слушать всегда</p>
          <p className="text-base text-muted">
            Скажите: «Незабудка, пил ли я таблетки»
          </p>
        </div>
        <Switch
          on={settings.handsFree}
          label="Слушать всегда"
          onChange={(v) => {
            if (v && !recognitionSupported()) {
              showToast(
                "Голосовые функции недоступны, используйте кнопки",
                "error",
              );
              return;
            }
            setSettings({ handsFree: v });
            if (v) speak("Слушаю. Начинайте фразу со слова Незабудка.");
          }}
        />
      </div>

      <Button
        variant="soft"
        size="md"
        className="w-full"
        onClick={testReminder}
        disabled={!ttsSupported() && !recognitionSupported()}
      >
        <FlaskConical size={28} />
        Проверить напоминание
      </Button>
      <p className="text-base text-muted">
        В приложении для телефона напоминания приходят и при закрытом приложении. На сайте — пока страница открыта.
      </p>
    </Card>
  );
}
