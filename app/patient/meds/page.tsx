"use client";

import { useState } from "react";
import { format, subDays } from "date-fns";
import { ru } from "date-fns/locale";
import { Check, Clock, X } from "lucide-react";
import { getPid, usePatient } from "@/lib/store";
import { sortedMeds, statusOn, todayStatus } from "@/lib/selectors";
import { useStore } from "@/lib/store";
import { useUI } from "@/lib/ui";
import { cn, dayKey } from "@/lib/utils";
import { speak } from "@/lib/voice";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FadeIn } from "@/components/ui/motion";

export default function MedsPage() {
  const d = usePatient();
  const takeMed = useStore((s) => s.takeMed);
  const showToast = useUI((s) => s.showToast);
  const [tab, setTab] = useState<"today" | "history">("today");
  const meds = sortedMeds(d);

  return (
    <div className="space-y-5">
      <h1 className="text-[32px] font-bold">Лекарства</h1>

      <div
        className="grid grid-cols-2 gap-2 rounded-full bg-line/60 p-1.5"
        role="tablist"
      >
        {(
          [
            ["today", "Сегодня"],
            ["history", "История"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={cn(
              "h-14 rounded-full text-xl font-semibold transition",
              tab === id ? "bg-paper text-brand shadow-md" : "text-ink",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "today" && (
        <div className="space-y-4">
          {meds.map((m, i) => {
            const st = todayStatus(d, m);
            const taken = st === "taken";
            return (
              <FadeIn key={m.id} delay={i * 0.06}>
                <Card
                  className={cn(
                    "min-h-[120px] space-y-3 p-6",
                    taken && "border-ok/40",
                  )}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-[28px] font-bold leading-tight">
                        {m.name}
                      </p>
                      <p className="text-xl font-semibold">{m.dose}</p>
                    </div>
                    <div className="flex items-center gap-2 text-2xl font-bold tabular-nums text-brand">
                      <Clock size={28} />
                      {m.time}
                    </div>
                  </div>
                  <div
                    className={cn(
                      "inline-flex items-center gap-2 rounded-full px-4 py-2 text-xl font-semibold",
                      taken && "bg-ok-soft text-green-800",
                      st === "pending" && "bg-warn-soft text-warn",
                      st === "missed" && "bg-sos-soft text-red-800",
                    )}
                  >
                    {taken
                      ? "✓ Принято"
                      : st === "missed"
                        ? "✗ Пропущено"
                        : "⏳ Ожидает"}
                  </div>
                  {!taken && (
                    <Button
                      variant="success"
                      size="lg"
                      className="w-full"
                      onClick={() => {
                        void takeMed(getPid(), m.id);
                        showToast(`${m.name} — принято`, "ok");
                        speak("Отлично! Отметила.");
                      }}
                    >
                      <Check size={32} />Я принял
                    </Button>
                  )}
                </Card>
              </FadeIn>
            );
          })}
          {meds.length === 0 && (
            <p className="text-xl text-muted">
              Лекарств пока нет. Их назначает врач, после этого заработают
              напоминания.
            </p>
          )}
        </div>
      )}

      {tab === "history" && (
        <div className="space-y-4">
          <p className="flex flex-wrap items-center gap-x-5 gap-y-1 text-lg text-muted">
            <span className="inline-flex items-center gap-2">
              <span className="h-4 w-4 rounded-full bg-ok" /> принял
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="h-4 w-4 rounded-full bg-sos" /> пропустил
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="h-4 w-4 rounded-full bg-line" /> ещё впереди
            </span>
          </p>
          {Array.from({ length: 7 }, (_, i) => {
            const day = subDays(new Date(), i);
            const key = dayKey(day);
            const rows = meds.map((m) => ({ m, st: statusOn(d, m, key) }));
            const taken = rows.filter((r) => r.st === "taken").length;
            return (
              <FadeIn key={key} delay={i * 0.05}>
                <Card className="space-y-3 p-5">
                  <div className="flex items-center justify-between">
                    <p className="text-2xl font-bold capitalize">
                      {i === 0
                        ? "Сегодня"
                        : i === 1
                          ? "Вчера"
                          : format(day, "EEEE, d MMMM", { locale: ru })}
                    </p>
                    <p className="text-xl font-semibold text-muted">
                      {taken} из {rows.length}
                    </p>
                  </div>
                  <ul className="space-y-2">
                    {rows.map(({ m, st }) => (
                      <li
                        key={m.id}
                        className="flex items-center gap-3 text-xl"
                      >
                        <span
                          className={cn(
                            "grid h-9 w-9 shrink-0 place-items-center rounded-full text-paper",
                            st === "taken" && "bg-ok",
                            st === "missed" && "bg-sos",
                            (st === "pending" || st === "none") && "bg-line",
                          )}
                        >
                          {st === "taken" && <Check size={24} className="pop" />}
                          {st === "missed" && <X size={24} />}
                        </span>
                        <span className="flex-1 font-semibold">{m.name}</span>
                        <span className="tabular-nums text-muted">
                          {m.time}
                        </span>
                      </li>
                    ))}
                  </ul>
                </Card>
              </FadeIn>
            );
          })}
        </div>
      )}
    </div>
  );
}
