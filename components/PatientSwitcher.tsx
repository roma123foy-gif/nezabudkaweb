"use client";

import { useStore } from "@/lib/store";
import { cn } from "@/lib/utils";

/** Переключатель между подключёнными пациентами */
export function PatientSwitcher() {
  const patients = useStore((s) => s.patients);
  const active = useStore((s) => s.activePid);
  const select = useStore((s) => s.selectPatient);
  if (patients.length < 2) return null;
  return (
    <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1">
      {patients.map((p) => (
        <button
          key={p.id}
          onClick={() => select(p.id)}
          className={cn(
            "shrink-0 rounded-full px-5 py-3 text-base font-semibold transition",
            active === p.id
              ? "bg-brand text-paper shadow-md shadow-blue-600/30"
              : "bg-paper text-ink shadow-soft",
          )}
        >
          {p.fullName}
        </button>
      ))}
    </div>
  );
}
