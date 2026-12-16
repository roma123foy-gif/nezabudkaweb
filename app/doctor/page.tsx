"use client";

import { useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Pill,
  Plus,
  Trash2,
  TriangleAlert,
  CalendarPlus,
} from "lucide-react";
import { format } from "date-fns";
import { ru } from "date-fns/locale";
import { exerciseById } from "@/lib/exercises";
import {
  isPastVisit,
  lastMeasurement,
  missedCount,
  sortedMeds,
} from "@/lib/selectors";
import { useStore } from "@/lib/store";
import { useUI } from "@/lib/ui";
import { ageText, cn, pressureStatus, toneClasses } from "@/lib/utils";
import { AuthGuard } from "@/components/AuthGuard";
import { AddMedModal } from "@/components/forms/AddMedModal";
import { AddVisitModal } from "@/components/forms/AddVisitModal";
import { AssignExerciseModal } from "@/components/forms/AssignExerciseModal";
import { Header } from "@/components/Header";
import { LinkPatientCard } from "@/components/LinkPatientCard";
import dynamic from "next/dynamic";
const VitalsPanel = dynamic(
  () => import("@/components/VitalsPanel").then((m) => m.VitalsPanel),
  {
    ssr: false,
    loading: () => <div className="h-48 animate-pulse rounded-card bg-line" />,
  },
);
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FadeIn } from "@/components/ui/motion";

function PatientDetail({ pid, onBack }: { pid: string; onBack: () => void }) {
  const p = useStore((s) => s.data[pid]);
  const removeMed = useStore((s) => s.removeMed);
  const showToast = useUI((s) => s.showToast);
  const [medOpen, setMedOpen] = useState(false);
  const [visitOpen, setVisitOpen] = useState(false);
  const [exOpen, setExOpen] = useState(false);
  const removeAssignment = useStore((s) => s.removeAssignment);
  const markVisitDone = useStore((s) => s.markVisitDone);

  if (!p) return null;
  const visits = [...p.visits].sort((a, b) => b.ts.localeCompare(a.ts));

  return (
    <>
      <Button variant="outline" size="sm" onClick={onBack}>
        <ChevronLeft size={24} />
        Все пациенты
      </Button>

      <FadeIn>
        <h1 className="text-2xl font-bold">{p.name}</h1>
        <p className="text-base text-muted">
          {[ageText(p.age), p.condition].filter(Boolean).join(" · ")}
        </p>
      </FadeIn>

      <FadeIn delay={0.05}>
        <VitalsPanel measurements={p.measurements} />
      </FadeIn>

      <FadeIn delay={0.1}>
        <h2 className="mb-3 text-xl font-bold">Принимаемые лекарства</h2>
        <div className="space-y-3">
          {sortedMeds(p).map((m) => {
            const missed = missedCount(p, m.id);
            return (
              <Card key={m.id} className="flex items-center gap-3 p-5">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-brand-soft text-brand">
                  <Pill size={28} />
                </span>
                <div className="flex-1">
                  <p className="text-lg font-bold leading-tight">
                    {m.name} · {m.dose}
                  </p>
                  <p className="text-base text-muted">
                    В {m.time}
                    {m.note ? ` · ${m.note}` : ""}
                  </p>
                  <p
                    className={cn(
                      "mt-1 inline-flex items-center gap-1 text-base font-semibold",
                      missed > 0 ? "text-warn" : "text-green-800",
                    )}
                  >
                    {missed > 0 && <TriangleAlert size={24} />}
                    Пропуски за 7 дней: {missed}
                  </p>
                </div>
                <button
                  aria-label={`Отменить ${m.name}`}
                  onClick={() => {
                    if (window.confirm(`Отменить назначение «${m.name}»?`)) {
                      void removeMed(p.id, m.id);
                      showToast("Лекарство удалено из списка");
                    }
                  }}
                  className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-sos-soft text-sos hover:bg-red-200"
                >
                  <Trash2 size={24} />
                </button>
              </Card>
            );
          })}
          {p.meds.length === 0 && (
            <p className="text-base text-muted">Лекарств нет</p>
          )}
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <Button size="md" onClick={() => setMedOpen(true)}>
            <Plus size={26} />
            Назначение
          </Button>
          <Button size="md" variant="soft" onClick={() => setVisitOpen(true)}>
            <CalendarPlus size={26} />
            Визит
          </Button>
        </div>
      </FadeIn>

      <FadeIn delay={0.12}>
        <h2 className="mb-3 text-xl font-bold">Упражнения</h2>
        <div className="space-y-3">
          {p.plan.map((a) => (
            <Card key={a.id} className="flex items-center gap-3 p-4">
              <span className="flex-1 text-base">
                <b>{exerciseById(a.exerciseId)?.title ?? a.exerciseId}</b> ·
                каждый день в {a.time}
              </span>
              <button
                aria-label="Убрать упражнение"
                onClick={() => {
                  if (window.confirm("Убрать упражнение из плана?"))
                    void removeAssignment(p.id, a.id);
                }}
                className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-sos-soft text-sos hover:bg-red-200"
              >
                <Trash2 size={24} />
              </button>
            </Card>
          ))}
          {p.plan.length === 0 && (
            <p className="text-base text-muted">Упражнения не назначены</p>
          )}
          <Button
            size="md"
            variant="outline"
            className="w-full"
            onClick={() => setExOpen(true)}
          >
            <Plus size={26} />
            Назначить упражнение
          </Button>
        </div>
      </FadeIn>

      <FadeIn delay={0.15}>
        <h2 className="mb-3 text-xl font-bold">Визиты</h2>
        <Card className="space-y-3 p-5">
          {visits.map((v) => (
            <div
              key={v.id}
              className="border-b border-line pb-3 last:border-0 last:pb-0"
            >
              <p className="text-base font-semibold">
                {format(new Date(v.ts), "d MMMM yyyy, HH:mm", { locale: ru })} ·{" "}
                {v.status === "done"
                  ? "был"
                  : isPastVisit(v)
                    ? "время прошло"
                    : v.status === "confirmed"
                      ? "подтверждён"
                      : "ожидает подтверждения"}
              </p>
              <p className="text-base text-muted">
                {v.doctor}
                {v.place ? `, ${v.place}` : ""}
              </p>
              {v.status !== "done" && (
                <Button
                  size="md"
                  variant="soft"
                  className="mt-2"
                  onClick={() => markVisitDone(pid, v.id)}
                >
                  Визит состоялся
                </Button>
              )}
            </div>
          ))}
          {visits.length === 0 && (
            <p className="text-base text-muted">Визитов пока нет</p>
          )}
        </Card>
      </FadeIn>

      <FadeIn delay={0.2}>
        <h2 className="mb-3 text-xl font-bold">История назначений</h2>
        <Card className="space-y-3 p-5">
          {p.prescriptions.slice(0, 8).map((r) => (
            <div
              key={r.id}
              className="border-b border-line pb-3 last:border-0 last:pb-0"
            >
              <p className="text-base font-semibold">{r.text}</p>
              {r.comment && <p className="text-base text-muted">{r.comment}</p>}
              <p className="text-base text-muted">
                {format(new Date(r.ts), "d MMMM yyyy", { locale: ru })}
              </p>
            </div>
          ))}
          {p.prescriptions.length === 0 && (
            <p className="text-base text-muted">Назначений пока нет</p>
          )}
        </Card>
      </FadeIn>

      <AddMedModal pid={pid} open={medOpen} onClose={() => setMedOpen(false)} />
      <AddVisitModal
        pid={pid}
        open={visitOpen}
        onClose={() => setVisitOpen(false)}
      />
      <AssignExerciseModal
        pid={pid}
        open={exOpen}
        onClose={() => setExOpen(false)}
      />
    </>
  );
}

export default function DoctorPage() {
  const patients = useStore((s) => s.patients);
  const data = useStore((s) => s.data);
  const me = useStore((s) => s.profile);
  const [selected, setSelected] = useState<string | null>(null);

  return (
    <AuthGuard role="doctor">
      <div className="pb-10">
        <Header home="/doctor" />
        <main className="space-y-5 px-5 pt-3">
          {selected && data[selected] ? (
            <PatientDetail pid={selected} onBack={() => setSelected(null)} />
          ) : (
            <>
              <FadeIn>
                <h1 className="text-2xl font-bold">{me?.fullName}</h1>
                <p className="text-base text-muted">Ваши пациенты</p>
              </FadeIn>

              {patients.length === 0 && <LinkPatientCard first />}

              {patients.map((x, i) => {
                const d = data[x.id];
                if (!d) return null;
                const m = lastMeasurement(d, "pressure");
                const st = m ? pressureStatus(m.sys ?? 0, m.dia ?? 0) : null;
                const missed = missedCount(d);
                return (
                  <FadeIn key={x.id} delay={i * 0.08}>
                    <button
                      className="w-full text-left active:scale-[0.98]"
                      onClick={() => setSelected(x.id)}
                    >
                      <Card className="flex items-center gap-4 p-5 transition hover:shadow-xl">
                        <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#3B82F6] to-brand text-xl font-bold text-paper">
                          {x.fullName[0]}
                        </span>
                        <span className="flex-1">
                          <span className="block text-xl font-bold leading-tight">
                            {x.fullName}
                          </span>
                          <span className="block text-base text-muted">
                            {[ageText(d.age), d.condition]
                              .filter(Boolean)
                              .join(" · ")}
                          </span>
                          <span className="mt-2 flex flex-wrap gap-2">
                            {m && st && (
                              <span
                                className={cn(
                                  "rounded-full px-3 py-1 text-base font-semibold",
                                  toneClasses[st.tone],
                                )}
                              >
                                {m.sys}/{m.dia} · {st.label}
                              </span>
                            )}
                            <span
                              className={cn(
                                "rounded-full px-3 py-1 text-base font-semibold",
                                missed > 0
                                  ? "bg-warn-soft text-warn"
                                  : "bg-ok-soft text-green-800",
                              )}
                            >
                              Пропусков за 7 дней: {missed}
                            </span>
                          </span>
                        </span>
                        <ChevronRight
                          size={28}
                          className="shrink-0 text-muted"
                        />
                      </Card>
                    </button>
                  </FadeIn>
                );
              })}

              {patients.length > 0 && <LinkPatientCard />}
            </>
          )}
        </main>
      </div>
    </AuthGuard>
  );
}
