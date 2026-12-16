"use client";

import { Siren } from "lucide-react";
import { triggerSos } from "@/lib/assistant";

/** Большая кнопка SOS: чистый CSS (без JS-анимаций) — не лагает на слабых телефонах */
export function SosButton() {
  return (
    <div className="relative mx-auto grid h-[280px] w-[280px] place-items-center">
      <span
        aria-hidden
        className="sos-ring absolute h-[224px] w-[224px] rounded-full bg-sos/30"
      />
      <span
        aria-hidden
        className="sos-ring absolute h-[224px] w-[224px] rounded-full bg-sos/30"
        style={{ animationDelay: "1.1s" }}
      />
      <button
        type="button"
        aria-label="SOS — вызвать помощь"
        onClick={triggerSos}
        className="sos-btn relative flex h-[224px] w-[224px] flex-col items-center justify-center gap-2 rounded-full bg-[radial-gradient(circle_at_30%_25%,#F87171,#DC2626_55%,#B91C1C)] text-paper shadow-lg shadow-red-600/40 ring-8 ring-red-200/80 focus-visible:outline-none focus-visible:ring-red-400"
      >
        <Siren size={56} />
        <span className="text-[56px] font-extrabold leading-none tracking-wide">
          SOS
        </span>
        <span className="text-lg font-semibold">Нужна помощь</span>
      </button>
    </div>
  );
}
