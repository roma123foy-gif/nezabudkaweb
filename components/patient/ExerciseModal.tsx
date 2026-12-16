"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Play, Square, Volume2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Exercise } from "@/lib/types";
import { useStore } from "@/lib/store";
import { useUI } from "@/lib/ui";
import { speak, stopSpeaking } from "@/lib/voice";
import { Button } from "../ui/button";
import { Modal } from "../ui/modal";
import { ExerciseVisual } from "./ExerciseVisual";

const fmt = (s: number) =>
  `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(Math.max(s, 0) % 60).padStart(2, "0")}`;

function Body({ ex, onClose }: { ex: Exercise; onClose: () => void }) {
  const complete = useStore((s) => s.completeExercise);
  const showToast = useUI((s) => s.showToast);
  const [left, setLeft] = useState(ex.seconds);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setLeft((l) => l - 1), 1000);
    return () => clearInterval(t);
  }, [running]);

  useEffect(() => () => stopSpeaking(), []);

  function finish(auto: boolean) {
    setRunning(false);
    complete(ex.id);
    speak(
      auto
        ? "Время вышло. Отлично! Упражнение выполнено."
        : "Молодец! Упражнение завершено.",
    );
    showToast("Упражнение выполнено. Молодец!", "ok");
    onClose();
  }

  useEffect(() => {
    if (running && left <= 0) finish(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [left, running]);

  function start() {
    setLeft(ex.seconds);
    setRunning(true);
    speak(ex.instruction);
  }

  const progress = ((ex.seconds - left) / ex.seconds) * 100;
  const steps = (
    ex.instruction.match(/[^.!?]+[.!?]+\s*/g) ?? [ex.instruction]
  ).map((t) => t.trim());
  const active = running
    ? Math.min(steps.length - 1, Math.floor((progress / 100) * steps.length))
    : -1;

  return (
    <div className="space-y-5">
      <ExerciseVisual
        ex={ex}
        running={running}
        progress={running ? progress : 0}
        label={fmt(left)}
      />

      <ol className="space-y-2">
        {steps.map((t, i) => (
          <motion.li
            key={i}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0, scale: i === active ? 1.02 : 1 }}
            transition={{ delay: i * 0.07, duration: 0.35 }}
            className={cn(
              "flex gap-3 rounded-2xl px-4 py-3 text-lg leading-snug transition-colors",
              i === active
                ? "bg-brand-soft font-semibold text-ink"
                : "bg-cream",
              running && i < active && "text-muted",
            )}
          >
            <span
              className={cn(
                "mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full text-sm font-bold",
                i < active
                  ? "bg-ok text-paper"
                  : i === active
                    ? "bg-brand text-paper"
                    : "bg-line text-muted",
              )}
            >
              {i < active ? "✓" : i + 1}
            </span>
            <span>{t}</span>
          </motion.li>
        ))}
      </ol>

      <Button
        variant="soft"
        size="md"
        className="w-full"
        onClick={() => speak(ex.instruction)}
      >
        <Volume2 size={28} />
        Прослушать инструкцию
      </Button>

      {running ? (
        <Button
          variant="danger"
          size="lg"
          className="w-full"
          onClick={() => finish(false)}
        >
          <Square size={28} />
          Завершить
        </Button>
      ) : (
        <Button variant="success" size="lg" className="w-full" onClick={start}>
          <Play size={28} />
          Начать
        </Button>
      )}
    </div>
  );
}

export function ExerciseModal({
  ex,
  onClose,
}: {
  ex: Exercise | null;
  onClose: () => void;
}) {
  const [shown, setShown] = useState<Exercise | null>(null);
  useEffect(() => {
    if (ex) setShown(ex);
  }, [ex]);

  return (
    <Modal open={ex !== null} onClose={onClose} title={shown?.title}>
      {shown && <Body key={shown.id} ex={shown} onClose={onClose} />}
    </Modal>
  );
}
