"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { EXERCISES, GROUP_LABEL } from "@/lib/exercises";
import { useStore } from "@/lib/store";
import { useUI } from "@/lib/ui";
import type { Exercise } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Field } from "../auth/Field";
import { Button } from "../ui/button";
import { Modal } from "../ui/modal";

const GROUPS: Exercise["kind"][] = ["body", "hands", "memory"];

/** Врач назначает упражнение пациенту на каждый день в указанное время */
export function AssignExerciseModal({
  pid,
  open,
  onClose,
}: {
  pid: string;
  open: boolean;
  onClose: () => void;
}) {
  const add = useStore((s) => s.addAssignment);
  const plan = useStore((s) => s.data[pid]?.plan ?? []);
  const showToast = useUI((s) => s.showToast);
  const [group, setGroup] = useState<Exercise["kind"]>("body");
  const [exId, setExId] = useState("");
  const [time, setTime] = useState("11:00");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const list = EXERCISES.filter((e) => e.kind === group);

  async function submit() {
    if (!exId) {
      setError("Выберите упражнение");
      return;
    }
    if (plan.some((a) => a.exerciseId === exId && a.time === time)) {
      setError("Это упражнение на это время уже назначено");
      return;
    }
    setBusy(true);
    try {
      await add(pid, exId, time);
      showToast("Упражнение назначено", "ok");
      setExId("");
      setError("");
      onClose();
    } catch {
      /* ошибка уже показана */
    }
    setBusy(false);
  }

  return (
    <Modal open={open} onClose={onClose} title="Назначить упражнение">
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {GROUPS.map((g) => (
            <button
              key={g}
              onClick={() => {
                setGroup(g);
                setExId("");
              }}
              className={cn(
                "rounded-full px-4 py-2 text-base font-semibold transition",
                group === g
                  ? "bg-brand text-paper shadow-md"
                  : "bg-cream text-ink hover:bg-line",
              )}
            >
              {GROUP_LABEL[g]}
            </button>
          ))}
        </div>
        <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
          {list.map((e) => (
            <button
              key={e.id}
              onClick={() => setExId(e.id)}
              className={cn(
                "w-full rounded-2xl border px-4 py-3 text-left text-base transition",
                exId === e.id
                  ? "border-brand bg-brand-soft font-semibold"
                  : "border-line bg-paper hover:bg-cream",
              )}
            >
              {e.title}
            </button>
          ))}
        </div>
        <Field
          label="Время каждый день"
          type="time"
          value={time}
          onChange={(e) => setTime(e.target.value)}
        />
        {error && <p className="text-base font-semibold text-sos">{error}</p>}
        <Button
          size="lg"
          variant="success"
          className="w-full"
          onClick={submit}
          disabled={busy}
        >
          <Plus size={28} />
          {busy ? "Сохраняем…" : "Назначить"}
        </Button>
      </div>
    </Modal>
  );
}
