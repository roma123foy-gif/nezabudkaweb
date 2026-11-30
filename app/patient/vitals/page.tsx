"use client";

import { useState } from "react";
import { Activity, Droplet, HeartPulse } from "lucide-react";
import { usePatient } from "@/lib/store";
import type { VitalType } from "@/lib/types";
import { Card } from "@/components/ui/card";
import { FadeIn } from "@/components/ui/motion";
import { VitalModal } from "@/components/patient/VitalModal";
import { VoiceButton } from "@/components/patient/VoiceButton";
import dynamic from "next/dynamic";
const VitalsPanel = dynamic(
  () => import("@/components/VitalsPanel").then((m) => m.VitalsPanel),
  {
    ssr: false,
    loading: () => <div className="h-48 animate-pulse rounded-card bg-line" />,
  },
);

const BUTTONS: {
  type: VitalType;
  label: string;
  icon: typeof Activity;
  tint: string;
}[] = [
  {
    type: "pressure",
    label: "Давление",
    icon: Activity,
    tint: "bg-sos-soft text-sos",
  },
  {
    type: "pulse",
    label: "Пульс",
    icon: HeartPulse,
    tint: "bg-brand-soft text-brand",
  },
  { type: "sugar", label: "Сахар", icon: Droplet, tint: "bg-ok-soft text-ok" },
];

export default function VitalsPage() {
  const measurements = usePatient().measurements;
  const [modal, setModal] = useState<VitalType | null>(null);

  return (
    <div className="space-y-6">
      <h1 className="text-[32px] font-bold">Показатели</h1>

      <div className="grid grid-cols-3 gap-3">
        {BUTTONS.map((b, i) => {
          const Icon = b.icon;
          return (
            <FadeIn key={b.type} delay={i * 0.07}>
              <button
                onClick={() => setModal(b.type)}
                className="w-full active:scale-95"
                aria-label={`Ввести: ${b.label}`}
              >
                <Card className="flex h-[140px] flex-col items-center justify-center gap-3 p-3 transition hover:shadow-xl">
                  <span
                    className={`grid h-16 w-16 place-items-center rounded-2xl ${b.tint}`}
                  >
                    <Icon size={36} />
                  </span>
                  <span className="text-xl font-bold">{b.label}</span>
                </Card>
              </button>
            </FadeIn>
          );
        })}
      </div>

      <VoiceButton hint="Можно сказать: «давление 130 на 80», «пульс 72» или «сахар 5.6»" />

      <VitalsPanel measurements={measurements} large />

      <VitalModal type={modal} onClose={() => setModal(null)} />
    </div>
  );
}
