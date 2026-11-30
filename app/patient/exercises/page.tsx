"use client";

import { useState } from "react";
import { Check, Clock } from "lucide-react";
import { exerciseById, GROUP_LABEL } from "@/lib/exercises";
import { usePatient, useStore } from "@/lib/store";
import type { Exercise, ExerciseAssignment } from "@/lib/types";
import { cn, dayKey } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { FadeIn } from "@/components/ui/motion";
import { ExerciseIcon } from "@/components/patient/ExerciseIcon";
import { ExerciseModal } from "@/components/patient/ExerciseModal";

export default function ExercisesPage() {
  const d = usePatient();
  const localDone = useStore((s) => s.exerciseDone);
  const [current, setCurrent] = useState<Exercise | null>(null);
  const today = dayKey();

  const items = (d?.plan ?? [])
    .map((a) => ({ a, ex: exerciseById(a.exerciseId) }))
    .filter((x): x is { a: ExerciseAssignment; ex: Exercise } => Boolean(x.ex));
  const isDone = (id: string) =>
    localDone.includes(`${today}:${id}`) ||
    (d?.exLogs ?? []).some((l) => l.exerciseId === id && l.date === today);
  const doneCount = items.filter((x) => isDone(x.ex.id)).length;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[32px] font-bold leading-tight">
          Гимнастика и память
        </h1>
        <p className="text-xl text-muted">
          {items.length
            ? `Сегодня выполнено: ${doneCount} из ${items.length}`
            : "Упражнения назначает врач"}
        </p>
      </div>

      {items.length === 0 && (
        <Card className="p-6 text-xl text-muted">
          Врач пока не назначил упражнения. Когда назначит, они появятся здесь,
          а Алиса напомнит о них.
        </Card>
      )}

      <div className="space-y-4">
        {items.map(({ a, ex }, i) => {
          const done = isDone(ex.id);
          return (
            <FadeIn key={a.id} delay={i * 0.06}>
              <button
                className="w-full text-left active:scale-[0.98]"
                onClick={() => setCurrent(ex)}
              >
                <Card
                  className={cn(
                    "flex min-h-[110px] items-center gap-4 p-5",
                    done && "border-ok/40",
                  )}
                >
                  <span
                    className={cn(
                      "grid h-16 w-16 shrink-0 place-items-center rounded-2xl",
                      ex.kind === "memory"
                        ? "bg-warn-soft text-warn"
                        : ex.kind === "hands"
                          ? "bg-ok-soft text-ok"
                          : "bg-brand-soft text-brand",
                    )}
                  >
                    <ExerciseIcon icon={ex.icon} size={36} />
                  </span>
                  <span className="flex-1">
                    <span className="block text-2xl font-bold leading-tight">
                      {ex.title}
                    </span>
                    <span className="mt-1 flex items-center gap-2 text-lg text-muted">
                      <Clock size={24} />
                      {a.time} · {GROUP_LABEL[ex.kind]}
                    </span>
                  </span>
                  {done && (
                    <span className="pop grid h-12 w-12 place-items-center rounded-full bg-ok text-paper">
                      <Check size={28} />
                    </span>
                  )}
                </Card>
              </button>
            </FadeIn>
          );
        })}
      </div>

      <ExerciseModal ex={current} onClose={() => setCurrent(null)} />
    </div>
  );
}
