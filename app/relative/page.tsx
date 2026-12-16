"use client";

import { useState } from "react";
import { format, formatDistanceToNow, isToday } from "date-fns";
import { ru } from "date-fns/locale";
import {
  Activity,
  Check,
  Pill,
  Plus,
  Siren,
  Trash2,
  Wand2,
  X,
} from "lucide-react";
import { exerciseById } from "@/lib/exercises";
import { lastMeasurement, sortedMeds, takenToday } from "@/lib/selectors";
import { useStore } from "@/lib/store";
import { useUI } from "@/lib/ui";
import type { FeedEvent, ScenarioAction } from "@/lib/types";
import { ageText, cn, pressureStatus, toneClasses } from "@/lib/utils";
import { AuthGuard } from "@/components/AuthGuard";
import { Header } from "@/components/Header";
import { LinkPatientCard } from "@/components/LinkPatientCard";
import { PatientSwitcher } from "@/components/PatientSwitcher";
import { AiSummary } from "@/components/relative/AiSummary";
import { AliceRecipes } from "@/components/relative/AliceRecipes";
import { Field } from "@/components/auth/Field";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Modal } from "@/components/ui/modal";
import { FadeIn } from "@/components/ui/motion";

const ACTIONS: { id: ScenarioAction; label: string }[] = [
  { id: "meds", label: "Статус лекарств" },
  { id: "vitals", label: "Показатели" },
  { id: "sos", label: "SOS" },
];

const EVENT_STYLE: Record<
  FeedEvent["kind"],
  { box: string; icon: typeof Check }
> = {
  ok: { box: "bg-ok-soft text-green-800", icon: Check },
  miss: { box: "bg-sos-soft text-red-800", icon: X },
  sos: { box: "bg-sos text-paper", icon: Siren },
  info: { box: "bg-brand-soft text-brand", icon: Activity },
};

function Content({ pid }: { pid: string }) {
  const d = useStore((s) => s.data[pid]);
  const allScenarios = useStore((s) => s.scenarios);
  const scenarios = allScenarios.filter((x) => x.patientId === pid);
  const addScenario = useStore((s) => s.addScenario);
  const removeScenario = useStore((s) => s.removeScenario);
  const showToast = useUI((s) => s.showToast);

  const [sc, setSc] = useState(false);
  const [phrase, setPhrase] = useState("");
  const [action, setAction] = useState<ScenarioAction>("meds");
  const [error, setError] = useState("");

  if (!d) return null;

  const taken = takenToday(d);
  const total = d.meds.length;
  const pressure = lastMeasurement(d, "pressure");
  const st = pressure
    ? pressureStatus(pressure.sys ?? 0, pressure.dia ?? 0)
    : null;
  const sos = d.feed.find(
    (e) =>
      e.kind === "sos" &&
      Date.now() - new Date(e.ts).getTime() < 24 * 3600 * 1000,
  );

  async function submit() {
    if (phrase.trim().length < 3) {
      setError("Введите фразу, например: «напомни про таблетки»");
      return;
    }
    try {
      await addScenario({ phrase: phrase.trim(), action, patientId: pid });
      showToast("Сценарий добавлен", "ok");
      setPhrase("");
      setError("");
      setSc(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось сохранить");
    }
  }

  return (
    <>
      <FadeIn>
        <h1 className="text-2xl font-bold">{d.name}</h1>
        <p className="text-base text-muted">
          {[ageText(d.age), d.condition].filter(Boolean).join(" · ") ||
            "Подключён к вам"}
        </p>
      </FadeIn>

      {sos && (
        <FadeIn>
          <div className="flex items-center gap-4 rounded-card bg-gradient-to-br from-[#EF4444] to-sos p-5 text-paper shadow-lg shadow-red-600/30">
            <Siren size={40} className="shrink-0" />
            <div>
              <p className="text-xl font-bold">Пациент нажал SOS!</p>
              <p className="text-base">
                {format(new Date(sos.ts), "d MMMM, HH:mm", { locale: ru })} —
                свяжитесь с ним
              </p>
            </div>
          </div>
        </FadeIn>
      )}

      <FadeIn delay={0.05}>
        <h2 className="mb-3 text-xl font-bold">Сегодня</h2>
        <div className="grid grid-cols-1 gap-3">
          <Card className="space-y-3 p-6">
            <div className="flex items-center gap-3">
              <span className="grid h-12 w-12 place-items-center rounded-2xl bg-brand-soft text-brand">
                <Pill size={28} />
              </span>
              <div>
                <p className="text-base text-muted">Лекарства</p>
                <p className="text-2xl font-bold">
                  {total ? `Принял ${taken} из ${total}` : "Не назначены"}
                </p>
              </div>
            </div>
            <div className="h-3 overflow-hidden rounded-full bg-line">
              <div
                className="h-full rounded-full bg-ok transition-all"
                style={{ width: total ? `${(taken / total) * 100}%` : "0%" }}
              />
            </div>
          </Card>

          <Card className="p-6">
            <div className="flex items-center gap-3">
              <span className="grid h-12 w-12 place-items-center rounded-2xl bg-sos-soft text-sos">
                <Activity size={28} />
              </span>
              <div className="flex-1">
                <p className="text-base text-muted">Давление</p>
                {pressure && st ? (
                  <p className="flex flex-wrap items-center gap-3 text-2xl font-bold">
                    {pressure.sys}/{pressure.dia}
                    <span
                      className={cn(
                        "rounded-full px-3 py-1 text-base font-semibold",
                        toneClasses[st.tone],
                      )}
                    >
                      {st.label}
                    </span>
                  </p>
                ) : (
                  <p className="text-xl">Нет измерений</p>
                )}
              </div>
            </div>
            {pressure && (
              <p className="mt-3 text-base text-muted">
                Последнее измерение:{" "}
                {formatDistanceToNow(new Date(pressure.ts), {
                  addSuffix: true,
                  locale: ru,
                })}
              </p>
            )}
          </Card>
        </div>
      </FadeIn>

      <FadeIn delay={0.08}>
        <h2 className="mb-3 text-xl font-bold">Назначения врача</h2>
        <Card className="space-y-2 p-4">
          {sortedMeds(d).map((m) => (
            <p key={m.id} className="text-base">
              <b>{m.name}</b> · {m.dose} · {m.time}
            </p>
          ))}
          {d.plan.map((a) => (
            <p key={a.id} className="text-base">
              <b>{exerciseById(a.exerciseId)?.title ?? "Упражнение"}</b> ·{" "}
              {a.time}
            </p>
          ))}
          {d.meds.length === 0 && d.plan.length === 0 && (
            <p className="text-base text-muted">Врач пока ничего не назначил</p>
          )}
          <p className="pt-1 text-sm text-muted">
            Лекарства, упражнения и визиты назначает только врач.
          </p>
        </Card>
      </FadeIn>

      <FadeIn delay={0.08}>
        <AiSummary d={d} />
      </FadeIn>

      <FadeIn delay={0.1}>
        <h2 className="mb-3 text-xl font-bold">Лента событий</h2>
        <Card className="space-y-3 p-5">
          {d.feed.slice(0, 12).map((e) => {
            const s = EVENT_STYLE[e.kind];
            const Icon = s.icon;
            const when = new Date(e.ts);
            return (
              <div key={e.id} className="flex items-center gap-3">
                <span
                  className={cn(
                    "grid h-11 w-11 shrink-0 place-items-center rounded-full",
                    s.box,
                  )}
                >
                  <Icon size={24} />
                </span>
                <div className="flex-1">
                  <p className="text-base font-semibold leading-snug">
                    {e.text}
                  </p>
                  <p className="text-base text-muted">
                    {isToday(when)
                      ? "Сегодня"
                      : format(when, "d MMMM", { locale: ru })}
                    , {format(when, "HH:mm")}
                  </p>
                </div>
              </div>
            );
          })}
          {d.feed.length === 0 && (
            <p className="text-base text-muted">Событий пока нет</p>
          )}
        </Card>
      </FadeIn>

      <FadeIn delay={0.15}>
        <h2 className="mb-3 text-xl font-bold">Сценарии Алисы</h2>
        <Button size="lg" className="w-full" onClick={() => setSc(true)}>
          <Wand2 size={28} />
          Настроить сценарии Алисы
        </Button>
        <div className="mt-4 space-y-3">
          {scenarios.map((s) => (
            <Card key={s.id} className="flex items-center gap-3 p-5">
              <div className="flex-1">
                <p className="text-lg font-bold">«{s.phrase}»</p>
                <p className="text-base text-muted">
                  {ACTIONS.find((a) => a.id === s.action)?.label}
                </p>
              </div>
              <button
                aria-label={`Удалить сценарий «${s.phrase}»`}
                onClick={() => {
                  void removeScenario(s.id);
                  showToast("Сценарий удалён");
                }}
                className="grid h-12 w-12 place-items-center rounded-full bg-sos-soft text-sos hover:bg-red-200"
              >
                <Trash2 size={24} />
              </button>
            </Card>
          ))}
          {scenarios.length === 0 && (
            <p className="text-base text-muted">Активных сценариев нет</p>
          )}
        </div>
        <p className="mt-3 text-base text-muted">
          Фразы работают на экране пациента: он говорит фразу — приложение
          выполняет действие.
        </p>
      </FadeIn>

      <FadeIn delay={0.2}>
        <AliceRecipes patient={d} scenarios={allScenarios} />
      </FadeIn>

      <Modal open={sc} onClose={() => setSc(false)} title="Новый сценарий">
        <div className="space-y-5">
          <Field
            label="Фраза-триггер"
            value={phrase}
            onChange={(e) => {
              setPhrase(e.target.value);
              setError("");
            }}
            placeholder="напомни про таблетки"
          />
          <div>
            <span className="mb-2 block text-base font-semibold">Действие</span>
            <div className="flex flex-wrap gap-2">
              {ACTIONS.map((a) => (
                <button
                  key={a.id}
                  onClick={() => setAction(a.id)}
                  className={cn(
                    "rounded-full px-5 py-3 text-base font-semibold transition",
                    action === a.id
                      ? "bg-brand text-paper shadow-md"
                      : "bg-cream text-ink hover:bg-line",
                  )}
                >
                  {a.label}
                </button>
              ))}
            </div>
          </div>
          <p className="text-base text-muted">Для пациента: {d.name}</p>
          {error && <p className="text-base font-semibold text-sos">{error}</p>}
          <Button size="lg" className="w-full" onClick={submit}>
            <Plus size={28} />
            Добавить сценарий
          </Button>
        </div>
      </Modal>
    </>
  );
}

export default function RelativePage() {
  const patients = useStore((s) => s.patients);
  const pid = useStore((s) => s.activePid);
  const me = useStore((s) => s.profile);

  return (
    <AuthGuard role="relative">
      <div className="pb-10">
        <Header home="/relative" />
        <main className="space-y-5 px-5 pt-3">
          <FadeIn>
            <p className="text-base text-muted">Здравствуйте, {me?.fullName}</p>
          </FadeIn>
          <PatientSwitcher />
          {pid ? <Content key={pid} pid={pid} /> : <LinkPatientCard first />}
          {patients.length > 0 && <LinkPatientCard />}
        </main>
      </div>
    </AuthGuard>
  );
}
