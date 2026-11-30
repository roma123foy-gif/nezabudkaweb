"use client";

import { Capacitor } from "@capacitor/core";
import { supabase } from "./supabase";

/** Работаем внутри Android/iOS-приложения (Capacitor), а не в браузере */
export const isNative = (): boolean =>
  typeof window !== "undefined" && Capacitor.isNativePlatform();

/** Адрес сервера с API (в приложении страницы лежат внутри, а /api — на сервере) */
export const apiBase = (): string =>
  isNative()
    ? process.env.NEXT_PUBLIC_API_BASE || "https://nezabudkaweb.vercel.app"
    : "";

const MED_CHANNEL = "meds";
const ALERT_CHANNEL = "alerts";

const localPlugin = async () =>
  (await import("@capacitor/local-notifications")).LocalNotifications;
const pushPlugin = async () =>
  (await import("@capacitor/push-notifications")).PushNotifications;

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h) % 200000;
}

/** Запросить разрешение на уведомления в приложении */
export async function requestNativeNotifications(): Promise<boolean> {
  if (!isNative()) return false;
  try {
    const L = await localPlugin();
    const cur = await L.checkPermissions();
    if (cur.display === "granted") return true;
    const res = await L.requestPermissions();
    return res.display === "granted";
  } catch {
    return false;
  }
}

export interface NativeMed {
  id: string;
  name: string;
  time: string; // HH:mm
  body: string;
  /** сегодня уже принято или отмечено — сегодняшние напоминания не нужны */
  doneToday: boolean;
}

let listenerReady = false;

/**
 * Ставит уведомления о лекарствах на ближайшие 3 дня: в назначенное время
 * и повторы через 5 и 10 минут. Работает при закрытом приложении, без интернета.
 * Вызывается заново при каждом изменении списка лекарств и приёмов.
 */
export async function syncMedReminders(
  meds: NativeMed[],
  onTake: (medId: string) => void,
  slots = 3,
): Promise<void> {
  if (!isNative()) return;
  try {
    const L = await localPlugin();
    const perm = await L.checkPermissions();
    if (perm.display !== "granted") return;

    await L.createChannel({
      id: MED_CHANNEL,
      name: "Лекарства",
      description: "Напоминания о приёме лекарств",
      importance: 5,
      visibility: 1,
      vibration: true,
    });
    await L.registerActionTypes({
      types: [
        {
          id: "MED",
          actions: [{ id: "take", title: "Принял(а)" }],
        },
      ],
    });
    if (!listenerReady) {
      listenerReady = true;
      await L.addListener("localNotificationActionPerformed", (e) => {
        const medId = (e.notification.extra as { medId?: string } | undefined)
          ?.medId;
        if (e.actionId === "take" && medId) onTake(medId);
      });
    }

    const pending = await L.getPending();
    if (pending.notifications.length > 0) {
      await L.cancel({
        notifications: pending.notifications.map((n) => ({ id: n.id })),
      });
    }

    const now = Date.now();
    const list: Array<{
      id: number;
      title: string;
      body: string;
      schedule: { at: Date; allowWhileIdle: boolean };
      channelId: string;
      actionTypeId: string;
      extra: { medId: string };
    }> = [];
    for (const m of meds) {
      const [h, min] = m.time.split(":").map(Number);
      for (let day = 0; day < 3; day++) {
        if (day === 0 && m.doneToday) continue;
        for (let slot = 0; slot < slots; slot++) {
          const at = new Date();
          at.setDate(at.getDate() + day);
          at.setHours(h, min + slot * 5, 0, 0);
          if (at.getTime() <= now + 5000) continue;
          list.push({
            id: hash(m.id) * 100 + day * 10 + slot,
            title: slot === 0 ? "Пора принять лекарство" : "Напоминаю ещё раз",
            body: m.body,
            schedule: { at, allowWhileIdle: true },
            channelId: MED_CHANNEL,
            actionTypeId: "MED",
            extra: { medId: m.id },
          });
        }
      }
    }
    if (list.length > 0) await L.schedule({ notifications: list });

    // Android 12+: точные будильники могут быть выключены в настройках
    try {
      const exact = await L.checkExactNotificationSetting();
      if (exact.exact_alarm === "denied") {
        await L.changeExactNotificationSetting();
      }
    } catch {
      /* на этой версии системы не требуется */
    }
  } catch {
    /* уведомления недоступны — приложение продолжает работать */
  }
}

let pushToken: string | null = null;

/** Регистрирует устройство для push-сигналов родственнику и врачу (SOS, пропуски) */
export async function registerPush(
  onForeground: (title: string, body: string) => void,
): Promise<void> {
  // Без файла Firebase (google-services.json) регистрация роняет Android-приложение
  if (!isNative() || process.env.NEXT_PUBLIC_PUSH_ENABLED !== "1") return;
  try {
    const P = await pushPlugin();
    let perm = await P.checkPermissions();
    if (perm.receive === "prompt" || perm.receive === "prompt-with-rationale") {
      perm = await P.requestPermissions();
    }
    if (perm.receive !== "granted") return;

    await P.createChannel({
      id: ALERT_CHANNEL,
      name: "Сигналы от близких",
      description: "SOS и пропущенные лекарства",
      importance: 5,
      visibility: 1,
      vibration: true,
    });
    await P.removeAllListeners();
    await P.addListener("registration", async (t) => {
      pushToken = t.value;
      try {
        await supabase.rpc("save_push_token", {
          t: t.value,
          p: Capacitor.getPlatform(),
        });
      } catch {
        /* повторим при следующем входе */
      }
    });
    await P.addListener("registrationError", () => undefined);
    await P.addListener("pushNotificationReceived", (n) =>
      onForeground(n.title ?? "НеЗабудка", n.body ?? ""),
    );
    await P.register();
  } catch {
    /* push недоступен */
  }
}

/** При выходе из аккаунта отвязать устройство, чтобы чужие сигналы не приходили */
export async function unregisterPush(): Promise<void> {
  if (!isNative() || !pushToken) return;
  try {
    await supabase.rpc("delete_push_token", { t: pushToken });
  } catch {
    /* не страшно */
  }
}

/** Сообщить привязанным родственникам и врачам push-уведомлением */
export async function notifyViewers(
  pid: string,
  kind: "sos" | "miss",
  text: string,
): Promise<void> {
  try {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) return;
    await fetch(`${apiBase()}/api/push`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ pid, kind, text }),
      keepalive: true,
    });
  } catch {
    /* сигнал в приложении уже сохранён, push — дополнительный канал */
  }
}

export interface PushPrefs {
  sos: boolean;
  miss: boolean;
}

/** Какие сигналы пользователь хочет получать push-уведомлением */
export async function loadPushPrefs(): Promise<PushPrefs> {
  const { data } = await supabase.rpc("get_push_prefs");
  const row = Array.isArray(data) ? data[0] : data;
  return { sos: row?.sos ?? true, miss: row?.miss ?? true };
}

export async function savePushPrefs(p: PushPrefs): Promise<boolean> {
  const { error } = await supabase.rpc("set_push_prefs", {
    s: p.sos,
    m: p.miss,
  });
  return !error;
}

/** Пациенты, по которым этот пользователь отключил push */
export async function loadMuted(): Promise<string[]> {
  const { data } = await supabase.rpc("get_push_muted");
  return Array.isArray(data) ? (data as string[]) : [];
}

export async function setMuted(pid: string, muted: boolean): Promise<boolean> {
  const { error } = await supabase.rpc("set_push_muted", { pid, muted });
  return !error;
}
