"use client";

import { useEffect, useMemo, useRef } from "react";
import { motion, useReducedMotion } from "framer-motion";
import type { Exercise } from "@/lib/types";
import { sceneFor } from "@/lib/exerciseScenes";

const R = 78;
const C = 2 * Math.PI * R;

/** Анимированная иллюстрация упражнения: живая сценка (SVG) внутри кольца прогресса */
export function ExerciseVisual({
  ex,
  running,
  progress,
  label,
}: {
  ex: Exercise;
  running: boolean;
  progress: number; // 0..100
  label: string;
}) {
  const reduce = useReducedMotion();
  const box = useRef<HTMLDivElement>(null);
  const scene = useMemo(() => sceneFor(ex.id, ex.kind), [ex.id, ex.kind]);

  // «Уменьшить движение» в системе: ставим сценку на паузу
  useEffect(() => {
    const svg = box.current?.querySelector("svg");
    if (!svg) return;
    if (reduce) svg.pauseAnimations();
    else svg.unpauseAnimations();
  }, [reduce, scene]);

  return (
    <div className="relative mx-auto grid h-[240px] w-[240px] place-items-center">
      {!reduce && running && (
        <motion.span
          className="absolute inset-3 rounded-full bg-brand/10"
          animate={{ scale: [1, 1.12, 1], opacity: [0.6, 0, 0.6] }}
          transition={{ duration: 2.4, repeat: Infinity, ease: "easeOut" }}
        />
      )}
      <svg
        className="absolute inset-0 -rotate-90"
        viewBox="0 0 180 180"
        aria-hidden
      >
        <circle
          cx="90"
          cy="90"
          r={R}
          fill="none"
          strokeWidth="9"
          className="stroke-line"
        />
        <circle
          cx="90"
          cy="90"
          r={R}
          fill="none"
          strokeWidth="9"
          strokeLinecap="round"
          className="stroke-ok transition-all duration-1000 ease-linear"
          strokeDasharray={C}
          strokeDashoffset={
            C - (C * Math.min(100, Math.max(0, progress))) / 100
          }
        />
      </svg>
      <div
        ref={box}
        className="h-[176px] w-[176px] overflow-hidden rounded-full"
        dangerouslySetInnerHTML={{ __html: scene }}
      />
      <span className="absolute -bottom-1 rounded-full bg-paper px-4 py-1 text-xl font-extrabold tabular-nums shadow">
        {label}
      </span>
    </div>
  );
}
