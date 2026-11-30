"use client";

import { cn } from "@/lib/utils";

export function Switch({
  on,
  onChange,
  label,
}: {
  on: boolean;
  onChange: (v: boolean) => void;
  label: string;
}) {
  return (
    <button
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={cn(
        "relative h-9 w-[64px] shrink-0 rounded-full transition",
        on ? "bg-ok" : "bg-line",
      )}
    >
      <span
        className={cn(
          "absolute top-1 h-7 w-7 rounded-full bg-paper shadow-md transition-all",
          on ? "left-[32px]" : "left-1",
        )}
      />
    </button>
  );
}
