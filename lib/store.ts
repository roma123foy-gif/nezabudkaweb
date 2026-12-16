/* eslint-disable @typescript-eslint/no-explicit-any */
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { RealtimeChannel, Session } from "@supabase/supabase-js";
import { format } from "date-fns";
import {
  check,
  fetchAccessible,
  fetchPatient,
  fetchViewers,
  mapProfile,
} from "./db";
import { supabase } from "./supabase";
import { notifyViewers } from "./native";
import {
  loadQueue,
  enqueueTake,
  enqueueMeasure,
  setQueue,
  queueKey,
  type PendingItem,
} from "./queue";
import { loadCache, saveCache } from "./cache";
import { exerciseById } from "./exercises";
import type {
  FeedEvent,
  IntakeLog,
  Measurement,
  PatientData,
  Profile,
  Scenario,
  ScenarioAction,
  Settings,
  Visit,
} from "./types";
import { useUI } from "./ui";
import { dayKey } from "./utils";

interface State {
  /** Проверка сохранённого входа завершена */
  ready: boolean;
  authError: string | null;
  /** Пользователь открыл ссылку из письма для смены пароля */
  recovery: boolean;
  userId: string | null;
  email: string | null;
  /** Нет связи: показаны сохранённые на устройстве записи */
  offline: boolean;
  pendingCount: number;
  flushQueue: () => Promise<void>;
  /** Когда сохранённые записи обновлялись в последний раз (мс) */
  cachedAt: number | null;
  profile: Profile | null;
  /** Пациенты, доступные пользователю (для пациента — он сам) */
  patients: Profile[];
  /** Кто наблюдает за пациентом (только для пациента) */
  viewers: Profile[];
  activePid: string | null;
  data: Record<string, PatientData>;
  scenarios: Scenario[];
  /** Хранится на устройстве */
  exerciseDone: string[];
  settings: Settings;
  /** Чьи это настройки (аккаунт), чтобы не смешивать на одном устройстве */
  settingsUser: string | null;

  init: () => void;
  bootstrap: (s: Session | null) => Promise<void>;
  selectPatient: (pid: string) => void;
  refreshPatient: (pid: string) => Promise<void>;
  refreshAll: () => Promise<void>;
  linkByCode: (code: string) => Promise<string>;
  unlink: (patientId: string, viewerId: string) => Promise<void>;
  regenerateCode: () => Promise<void>;

  setSettings: (p: Partial<Settings>) => void;
  completeExercise: (exId: string) => void;
  addAssignment: (
    pid: string,
    exerciseId: string,
    time: string,
  ) => Promise<void>;
  removeAssignment: (pid: string, id: string) => Promise<void>;

  takeMed: (pid: string, medId: string) => Promise<void>;
  markMissed: (pid: string, medId: string) => Promise<void>;
  addMeasurement: (
    pid: string,
    m: {
      type: Measurement["type"];
      sys?: number;
      dia?: number;
      value?: number;
    },
  ) => Promise<void>;
  addMed: (
    pid: string,
    med: { name: string; dose: string; time: string },
    comment: string,
  ) => Promise<void>;
  removeMed: (pid: string, medId: string) => Promise<void>;
  addVisit: (
    pid: string,
    v: { ts: string; doctor: string; place: string; note: string },
  ) => Promise<void>;
  confirmVisit: (pid: string, visitId: string) => Promise<void>;
  /** Врач отмечает, что визит состоялся */
  markVisitDone: (pid: string, visitId: string) => Promise<void>;
  logSos: (pid: string) => Promise<void>;
  logNote: (pid: string, text: string) => Promise<void>;
  addScenario: (s: {
    phrase: string;
    action: ScenarioAction;
    patientId: string;
  }) => Promise<void>;
  removeScenario: (id: string) => Promise<void>;
}

const DEFAULT_SETTINGS: Settings = {
  voiceReminders: false,
  notifications: false,
  handsFree: false,
  repeatReminders: true,
  fontScale: 100,
};

let initialized = false;
let flushing = false;
let channel: RealtimeChannel | null = null;
let refreshTimer: ReturnType<typeof setTimeout> | undefined;
let poll: ReturnType<typeof setInterval> | undefined;

function teardown() {
  if (channel) {
    supabase.removeChannel(channel);
    channel = null;
  }
  if (poll) clearInterval(poll);
  if (refreshTimer) clearTimeout(refreshTimer);
}

const NET_HINT =
  "Нет связи с сервером. Проверьте интернет. Если вы в мобильной сети, попробуйте Wi‑Fi или другого оператора: некоторые операторы блокируют соединение.";
const NET_RE =
  /failed to fetch|networkerror|load failed|network request failed|timeout/i;
/** Ошибки, при которых повторная отправка из очереди бессмысленна */
const QUEUE_FATAL_RE =
  /violates foreign key constraint|violates check constraint|invalid input syntax/i;
const isNetErr = (e: unknown) =>
  NET_RE.test(e instanceof Error ? e.message : String(e));
const msg = (e: unknown) => {
  const t = e instanceof Error ? e.message : String(e);
  return NET_RE.test(t) ? NET_HINT : t;
};

interface Snapshot {
  userId: string;
  email: string | null;
  profile: Profile;
  patients: Profile[];
  viewers: Profile[];
  activePid: string | null;
  data: Record<string, PatientData>;
  scenarios: Scenario[];
}

const tmpEvent = (kind: FeedEvent["kind"], text: string): FeedEvent => ({
  id: `tmp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
  ts: new Date().toISOString(),
  kind,
  text,
});

export const useStore = create<State>()(
  persist(
    (set, get) => {
      const patch = (
        pid: string,
        fn: (p: PatientData) => Partial<PatientData>,
      ) =>
        set((s) => {
          const cur = s.data[pid];
          return cur
            ? { data: { ...s.data, [pid]: { ...cur, ...fn(cur) } } }
            : {};
        });

      /** Ошибка записи: показать и перечитать данные с сервера */
      const fail = (pid: string, e: unknown) => {
        useUI.getState().showToast(`Не удалось сохранить: ${msg(e)}`, "error");
        void get().refreshPatient(pid);
      };

      /** Запомнить текущие данные на устройстве для работы без интернета */
      const remember = () => {
        const st = get();
        if (!st.userId || !st.profile || st.offline) return;
        saveCache({
          userId: st.userId,
          email: st.email,
          profile: st.profile,
          patients: st.patients,
          viewers: st.viewers,
          activePid: st.activePid,
          data: st.data,
          scenarios: st.scenarios,
        });
      };

      /** Показать сохранённые записи, если связи нет */
      const useCached = (userId?: string): boolean => {
        const c = loadCache<Snapshot>();
        if (!c || (userId && c.userId !== userId)) return false;
        set({
          userId: c.userId,
          email: c.email,
          profile: c.profile,
          patients: c.patients,
          viewers: c.viewers,
          activePid: c.activePid,
          data: c.data,
          scenarios: c.scenarios,
          authError: null,
          offline: true,
          cachedAt: c.savedAt,
          ready: true,
        });
        // то, что отметили без интернета, показываем как сделанное
        for (const q of loadQueue()) {
          if (q.kind === "measure") {
            patch(q.pid, (p) => ({
              measurements: [
                ...p.measurements.filter((x) => x.id !== `q-${q.ts}`),
                { id: `q-${q.ts}`, type: q.type, sys: q.sys, dia: q.dia, value: q.value, ts: q.ts },
              ],
            }));
            continue;
          }
          patch(q.pid, (p) => ({
            logs: [
              ...p.logs.filter((l) => !(l.medId === q.medId && l.date === q.date)),
              { id: `${q.medId}-${q.date}`, medId: q.medId, date: q.date, status: "taken", at: q.at },
            ],
          }));
        }
        return true;
      };

      const event = (pid: string, kind: FeedEvent["kind"], text: string) =>
        supabase.from("events").insert({ patient_id: pid, kind, text });

      const scheduleRefresh = (pid?: string) => {
        if (refreshTimer) clearTimeout(refreshTimer);
        refreshTimer = setTimeout(() => {
          if (pid && get().data[pid]) void get().refreshPatient(pid);
          else void get().refreshAll();
        }, 400);
      };

      const subscribe = () => {
        teardown();
        const tables = [
          "medications",
          "intake_logs",
          "measurements",
          "visits",
          "prescriptions",
          "events",
          "scenarios",
          "exercise_assignments",
          "exercise_logs",
        ];
        let ch: any = supabase.channel("nezabudka-data");
        for (const table of tables) {
          ch = ch.on(
            "postgres_changes",
            { event: "*", schema: "public", table },
            (payload: any) => {
              const pid = payload.new?.patient_id ?? payload.old?.patient_id;
              scheduleRefresh(pid);
              // Уведомить родственника о SOS сразу
              if (
                table === "events" &&
                payload.eventType === "INSERT" &&
                payload.new?.kind === "sos"
              ) {
                const me = get().profile;
                if (me && me.role !== "patient") {
                  const name =
                    get().data[payload.new.patient_id]?.name ?? "Пациент";
                  useUI.getState().showToast(`${name} нажал SOS!`, "error");
                }
              }
            },
          );
        }
        ch = ch.on(
          "postgres_changes",
          { event: "*", schema: "public", table: "links" },
          () => {
            void get().refreshAll();
          },
        );
        ch.subscribe();
        channel = ch as RealtimeChannel;
        // Страховка, если соединение realtime оборвалось
        poll = setInterval(() => void get().refreshAll(), 60000);
      };

      return {
        ready: false,
        authError: null,
        recovery: false,
        userId: null,
        email: null,
        offline: false,
        pendingCount: loadQueue().length,
        cachedAt: null,
        profile: null,
        patients: [],
        viewers: [],
        activePid: null,
        data: {},
        scenarios: [],
        exerciseDone: [],
        settings: { ...DEFAULT_SETTINGS },
        settingsUser: null,

        init: () => {
          if (initialized) return;
          initialized = true;
          // Страховка: если сервер не ответил, не держать заставку вечно
          setTimeout(() => {
            if (!get().ready && useCached()) return;
            if (!get().ready)
              set({
                ready: true,
                authError:
                  "Сервер не отвечает. Проверьте интернет и обновите страницу. В мобильной сети попробуйте Wi‑Fi: некоторые операторы блокируют соединение.",
              });
          }, 10000);
          supabase.auth.onAuthStateChange((event, session) => {
            if (event === "PASSWORD_RECOVERY") set({ recovery: true });
            // не выполнять запросы прямо внутри колбэка
            setTimeout(() => {
              if (event === "TOKEN_REFRESHED") return;
              // Возврат на вкладку шлёт повторный SIGNED_IN — не перезагружаем всё заново
              const st = get();
              if (
                event === "SIGNED_IN" &&
                session &&
                st.userId === session.user.id &&
                st.profile
              )
                return;
              void get().bootstrap(session);
            }, 0);
          });
        },

        bootstrap: async (session) => {
          if (!session) {
            // нет интернета и сессию не удалось обновить — открываем сохранённые записи
            if (
              typeof navigator !== "undefined" &&
              !navigator.onLine &&
              useCached()
            )
              return;
            teardown();
            set({
              userId: null,
              email: null,
              profile: null,
              patients: [],
              viewers: [],
              activePid: null,
              data: {},
              scenarios: [],
              authError: null,
              ready: true,
            });
            return;
          }
          try {
            const profile = mapProfile(
              check(
                await supabase
                  .from("profiles")
                  .select("*")
                  .eq("id", session.user.id)
                  .single(),
              ),
            );
            const patients = await fetchAccessible(profile);
            let active: string | null = null;
            if (profile.role === "patient") active = profile.id;
            else {
              let saved: string | null = null;
              try {
                saved = localStorage.getItem("nezabudka-active");
              } catch {
                /* хранилище недоступно */
              }
              active =
                patients.find((p) => p.id === saved)?.id ??
                patients[0]?.id ??
                null;
            }
            const data: Record<string, PatientData> = {};
            let scenarios: Scenario[] = [];
            // данные пациентов и список близких грузим параллельно — вход быстрее
            const viewersP: Promise<Profile[]> =
              profile.role === "patient"
                ? fetchViewers(profile.id)
                : Promise.resolve([]);
            await Promise.all(
              patients.map(async (p) => {
                const r = await fetchPatient(p.id);
                data[p.id] = r.patient;
                scenarios = scenarios.concat(r.scenarios);
              }),
            );
            const viewers = await viewersP;
            set({
              userId: session.user.id,
              email: session.user.email ?? null,
              // настройки принадлежат аккаунту: чужие не подхватываем, у нового всё выключено
              ...(get().settingsUser === session.user.id
                ? {}
                : {
                    settings: { ...DEFAULT_SETTINGS },
                    settingsUser: session.user.id,
                  }),
              profile,
              patients,
              viewers,
              activePid: active,
              data,
              scenarios,
              authError: null,
              offline: false,
              ready: true,
            });
            remember();
            subscribe();
          } catch (e) {
            if (isNetErr(e) && useCached(session.user.id)) return;
            set({
              userId: session.user.id,
              email: session.user.email ?? null,
              authError: msg(e),
              ready: true,
            });
          }
        },

        selectPatient: (pid) => {
          try {
            localStorage.setItem("nezabudka-active", pid);
          } catch {
            /* ничего */
          }
          set({ activePid: pid });
        },

        refreshPatient: async (pid) => {
          try {
            const r = await fetchPatient(pid);
            set((s) => ({
              data: { ...s.data, [pid]: r.patient },
              scenarios: [
                ...s.scenarios.filter((x) => x.patientId !== pid),
                ...r.scenarios,
              ],
            }));
            remember();
          } catch {
            /* нет сети — оставляем то, что есть */
          }
        },

        refreshAll: async () => {
          const me = get().profile;
          if (!me) return;
          try {
            const patients = await fetchAccessible(me);
            const data: Record<string, PatientData> = {};
            let scenarios: Scenario[] = [];
            await Promise.all(
              patients.map(async (p) => {
                const r = await fetchPatient(p.id);
                data[p.id] = r.patient;
                scenarios = scenarios.concat(r.scenarios);
              }),
            );
            const viewers =
              me.role === "patient" ? await fetchViewers(me.id) : get().viewers;
            const cur = get().activePid;
            set({
              patients,
              data,
              scenarios,
              viewers,
              activePid: patients.some((p) => p.id === cur)
                ? cur
                : (patients[0]?.id ?? null),
              offline: false,
            });
            remember();
          } catch {
            /* нет сети */
          }
        },

        linkByCode: async (code) => {
          const pid = check(
            await supabase.rpc("link_by_code", { code }),
          ) as string;
          await get().refreshAll();
          get().selectPatient(pid);
          return pid;
        },

        unlink: async (patientId, viewerId) => {
          check(
            await supabase
              .from("links")
              .delete()
              .eq("patient_id", patientId)
              .eq("viewer_id", viewerId),
          );
          await get().refreshAll();
        },

        regenerateCode: async () => {
          const code = check(
            await supabase.rpc("regenerate_invite_code"),
          ) as string;
          set((s) =>
            s.profile ? { profile: { ...s.profile, inviteCode: code } } : {},
          );
        },

        setSettings: (p) =>
          set((s) => ({
            settings: { ...s.settings, ...p },
            settingsUser: s.userId ?? s.settingsUser,
          })),

        completeExercise: (exId) => {
          set((s) => {
            const key = `${dayKey()}:${exId}`;
            return s.exerciseDone.includes(key)
              ? {}
              : { exerciseDone: [...s.exerciseDone.slice(-60), key] };
          });
          const pid =
            get().profile?.role === "patient" ? get().profile?.id : null;
          if (pid) {
            void supabase
              .from("exercise_logs")
              .upsert(
                {
                  patient_id: pid,
                  exercise_id: exId,
                  date: dayKey(),
                  at: new Date().toISOString(),
                },
                { onConflict: "patient_id,exercise_id,date" },
              )
              .then(() => get().refreshPatient(pid));
          }
        },

        addAssignment: async (pid, exerciseId, time) => {
          try {
            check(
              await supabase
                .from("exercise_assignments")
                .insert({ patient_id: pid, exercise_id: exerciseId, time }),
            );
            const title = exerciseById(exerciseId)?.title ?? "упражнение";
            check(
              await event(
                pid,
                "info",
                `Врач назначил упражнение: ${title}, в ${time}`,
              ),
            );
            await get().refreshPatient(pid);
          } catch (e) {
            fail(pid, e);
            throw e;
          }
        },

        removeAssignment: async (pid, id) => {
          patch(pid, (p) => ({ plan: p.plan.filter((a) => a.id !== id) }));
          try {
            check(
              await supabase.from("exercise_assignments").delete().eq("id", id),
            );
          } catch (e) {
            fail(pid, e);
          }
        },

        takeMed: async (pid, medId) => {
          const med = get().data[pid]?.meds.find((m) => m.id === medId);
          if (!med) return;
          const key = dayKey();
          const now = new Date();
          const text = `Принял ${med.name} в ${format(now, "H:mm")}`;
          const log: IntakeLog = {
            id: `${medId}-${key}`,
            medId,
            date: key,
            status: "taken",
            at: now.toISOString(),
          };
          patch(pid, (p) => ({
            logs: [
              ...p.logs.filter((l) => !(l.medId === medId && l.date === key)),
              log,
            ],
            feed: [tmpEvent("ok", text), ...p.feed].slice(0, 100),
          }));
          try {
            check(
              await supabase.from("intake_logs").upsert(
                {
                  patient_id: pid,
                  med_id: medId,
                  date: key,
                  status: "taken",
                  at: now.toISOString(),
                },
                { onConflict: "med_id,date" },
              ),
            );
            check(await event(pid, "ok", text));
          } catch (e) {
            if (isNetErr(e) || !navigator.onLine) {
              // нет интернета: запоминаем на телефоне, отправим позже
              enqueueTake({ pid, medId, date: key, at: now.toISOString(), text });
              set({ pendingCount: loadQueue().length });
              useUI
                .getState()
                .showToast("Нет связи. Отметка сохранена и уйдёт, когда появится интернет.", "ok");
            } else fail(pid, e);
          }
        },

        flushQueue: async () => {
          if (flushing) return;
          const q = loadQueue();
          if (!q.length) return;
          flushing = true;
          const left: PendingItem[] = [];
          let sent = 0;
          let dropped = 0;
          try {
            for (const t of q) {
              try {
                if (t.kind === "measure") {
                  // если запись уже дошла, а ответ потерялся — второй раз не вставляем
                  const ex = check(
                    await supabase
                      .from("measurements")
                      .select("id")
                      .eq("patient_id", t.pid)
                      .eq("type", t.type)
                      .eq("ts", t.ts)
                      .limit(1),
                  );
                  if (!ex || ex.length === 0) {
                    check(
                      await supabase.from("measurements").insert({
                        patient_id: t.pid,
                        type: t.type,
                        sys: t.sys ?? null,
                        dia: t.dia ?? null,
                        value: t.value ?? null,
                        ts: t.ts,
                      }),
                    );
                  }
                  check(await event(t.pid, "info", t.text));
                } else {
                  check(
                    await supabase.from("intake_logs").upsert(
                      {
                        patient_id: t.pid,
                        med_id: t.medId,
                        date: t.date,
                        status: "taken",
                        at: t.at,
                      },
                      { onConflict: "med_id,date" },
                    ),
                  );
                  check(await event(t.pid, "ok", t.text));
                }
                sent++;
              } catch (e) {
                const text = e instanceof Error ? e.message : String(e);
                if (isNetErr(e)) {
                  left.push(t); // связи всё ещё нет — оставляем
                } else if (QUEUE_FATAL_RE.test(text) || (t.tries ?? 0) >= 4) {
                  dropped++; // лекарство удалено или запись недопустима — повторять бессмысленно
                } else {
                  // временная ошибка сервера или просроченный вход: пробуем ещё, но не бесконечно
                  left.push({ ...t, tries: (t.tries ?? 0) + 1 });
                }
              }
            }
          } finally {
            // за время отправки пациент мог добавить новые записи — не затираем их
            const done = new Set(q.map(queueKey));
            const added = loadQueue().filter((x) => !done.has(queueKey(x)));
            const rest = [...left, ...added];
            setQueue(rest);
            flushing = false;
            set({ pendingCount: rest.length });
          }
          if (dropped)
            useUI
              .getState()
              .showToast(`Не удалось отправить записей: ${dropped}. Проверьте данные и повторите.`, "error");
          if (sent) {
            useUI.getState().showToast(`Отправлено записей: ${sent}`, "ok");
            await get().refreshAll();
          }
        },

        markMissed: async (pid, medId) => {
          const med = get().data[pid]?.meds.find((m) => m.id === medId);
          const key = dayKey();
          if (
            !med ||
            get().data[pid].logs.some(
              (l) => l.medId === medId && l.date === key,
            )
          )
            return;
          const text = `Пропустил ${med.name} в ${med.time}`;
          patch(pid, (p) => ({
            logs: [
              ...p.logs,
              { id: `${medId}-${key}`, medId, date: key, status: "missed" },
            ],
            feed: [tmpEvent("miss", text), ...p.feed].slice(0, 100),
          }));
          try {
            check(
              await supabase.from("intake_logs").upsert(
                {
                  patient_id: pid,
                  med_id: medId,
                  date: key,
                  status: "missed",
                },
                { onConflict: "med_id,date", ignoreDuplicates: true },
              ),
            );
            check(await event(pid, "miss", text));
            void notifyViewers(pid, "miss", text);
          } catch (e) {
            fail(pid, e);
          }
        },

        addMeasurement: async (pid, m) => {
          const text =
            m.type === "pressure"
              ? `Измерил давление ${m.sys}/${m.dia}`
              : m.type === "pulse"
                ? `Измерил пульс ${m.value}`
                : `Измерил сахар ${m.value}`;
          const ts = new Date().toISOString();
          patch(pid, (p) => ({
            measurements: [...p.measurements, { id: `tmp-${ts}`, ts, ...m }],
            feed: [tmpEvent("info", text), ...p.feed].slice(0, 100),
          }));
          try {
            check(
              await supabase.from("measurements").insert({
                patient_id: pid,
                type: m.type,
                sys: m.sys ?? null,
                dia: m.dia ?? null,
                value: m.value ?? null,
                ts,
              }),
            );
            check(await event(pid, "info", text));
          } catch (e) {
            if (isNetErr(e) || !navigator.onLine) {
              // нет интернета: запоминаем замер на телефоне, отправим позже
              enqueueMeasure({
                kind: "measure",
                pid,
                type: m.type,
                sys: m.sys,
                dia: m.dia,
                value: m.value,
                ts,
                text,
              });
              set({ pendingCount: loadQueue().length });
              useUI
                .getState()
                .showToast("Нет связи. Замер сохранён и уйдёт, когда появится интернет.", "ok");
            } else fail(pid, e);
          }
        },

        addMed: async (pid, med, comment) => {
          try {
            check(
              await supabase.from("medications").insert({
                patient_id: pid,
                name: med.name,
                dose: med.dose,
                time: med.time,
                note: comment || null,
                // день назначения по часам пользователя: серверный current_date идёт по UTC
                // и для утра в Сибири или на Дальнем Востоке давал «вчера» (и ложный пропуск)
                created_on: dayKey(),
              }),
            );
            check(
              await supabase.from("prescriptions").insert({
                patient_id: pid,
                text: `${med.name} ${med.dose}, в ${med.time}`,
                comment,
              }),
            );
            check(
              await event(pid, "info", `Назначено: ${med.name} ${med.dose}`),
            );
            await get().refreshPatient(pid);
          } catch (e) {
            fail(pid, e);
            throw e;
          }
        },

        removeMed: async (pid, medId) => {
          patch(pid, (p) => ({
            meds: p.meds.filter((m) => m.id !== medId),
            logs: p.logs.filter((l) => l.medId !== medId),
          }));
          try {
            check(await supabase.from("medications").delete().eq("id", medId));
          } catch (e) {
            fail(pid, e);
          }
        },

        addVisit: async (pid, v) => {
          try {
            check(
              await supabase.from("visits").insert({
                patient_id: pid,
                ts: v.ts,
                doctor: v.doctor,
                place: v.place,
                note: v.note || null,
              }),
            );
            check(
              await event(pid, "info", `Назначен визит к врачу: ${v.doctor}`),
            );
            await get().refreshPatient(pid);
          } catch (e) {
            fail(pid, e);
            throw e;
          }
        },

        confirmVisit: async (pid, visitId) => {
          patch(pid, (p) => ({
            visits: p.visits.map((v: Visit) =>
              v.id === visitId ? { ...v, status: "confirmed" } : v,
            ),
            feed: [
              tmpEvent("info", "Подтвердил визит к врачу"),
              ...p.feed,
            ].slice(0, 100),
          }));
          try {
            check(
              await supabase
                .from("visits")
                .update({ status: "confirmed" })
                .eq("id", visitId),
            );
            check(await event(pid, "info", "Подтвердил визит к врачу"));
          } catch (e) {
            fail(pid, e);
          }
        },

        markVisitDone: async (pid, visitId) => {
          patch(pid, (p) => ({
            visits: p.visits.map((v: Visit) =>
              v.id === visitId ? { ...v, status: "done" } : v,
            ),
          }));
          try {
            check(
              await supabase
                .from("visits")
                .update({ status: "done" })
                .eq("id", visitId),
            );
          } catch (e) {
            fail(pid, e);
          }
        },

        logSos: async (pid) => {
          const text = `Нажал SOS в ${format(new Date(), "H:mm")}`;
          patch(pid, (p) => ({
            feed: [tmpEvent("sos", text), ...p.feed].slice(0, 100),
          }));
          check(await event(pid, "sos", text));
          void notifyViewers(pid, "sos", text);
        },

        logNote: async (pid, text) => {
          patch(pid, (p) => ({
            feed: [tmpEvent("info", text), ...p.feed].slice(0, 100),
          }));
          try {
            check(await event(pid, "info", text));
          } catch (e) {
            fail(pid, e);
          }
        },

        addScenario: async (s) => {
          check(
            await supabase.from("scenarios").insert({
              patient_id: s.patientId,
              phrase: s.phrase,
              action: s.action,
            }),
          );
          await get().refreshPatient(s.patientId);
        },

        removeScenario: async (id) => {
          const sc = get().scenarios.find((x) => x.id === id);
          set((s) => ({ scenarios: s.scenarios.filter((x) => x.id !== id) }));
          try {
            check(await supabase.from("scenarios").delete().eq("id", id));
          } catch (e) {
            if (sc) fail(sc.patientId, e);
          }
        },
      };
    },
    {
      name: "nezabudka-v3",
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({
        exerciseDone: s.exerciseDone,
        settings: s.settings,
        settingsUser: s.settingsUser,
      }),
    },
  ),
);

/** Текущий пациент (для экранов пациента — сам пользователь) */
export function usePatient(): PatientData {
  return useStore((s) => s.data[s.activePid as string]) as PatientData;
}

export const getPid = (): string => useStore.getState().activePid as string;
