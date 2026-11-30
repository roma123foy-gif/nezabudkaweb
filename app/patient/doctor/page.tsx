"use client";

import { format } from "date-fns";
import { ru } from "date-fns/locale";
import { Calendar, Check, MapPin, Pill } from "lucide-react";
import { getPid, usePatient } from "@/lib/store";
import { useStore } from "@/lib/store";
import { useUI } from "@/lib/ui";
import { speak } from "@/lib/voice";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FadeIn } from "@/components/ui/motion";

export default function PatientDoctorPage() {
  const d = usePatient();
  const confirmVisit = useStore((s) => s.confirmVisit);
  const showToast = useUI((s) => s.showToast);

  const upcoming = d.visits
    .filter((v) => v.status !== "done")
    .sort((a, b) => a.ts.localeCompare(b.ts))[0];
  const past = d.visits
    .filter((v) => v.status === "done")
    .sort((a, b) => b.ts.localeCompare(a.ts));
  const rx = [...d.prescriptions].sort((a, b) => b.ts.localeCompare(a.ts));

  return (
    <div className="space-y-6">
      <h1 className="text-[32px] font-bold">Врач</h1>

      <FadeIn>
        <Card className="space-y-4 p-7">
          <p className="text-xl font-semibold text-muted">Ближайший визит</p>
          {upcoming ? (
            <>
              <div className="flex items-start gap-3">
                <Calendar size={32} className="mt-1 shrink-0 text-brand" />
                <p className="text-[28px] font-bold leading-tight">
                  {format(new Date(upcoming.ts), "d MMMM, EEEE", {
                    locale: ru,
                  })}
                  <span className="block text-brand">
                    в {format(new Date(upcoming.ts), "HH:mm")}
                  </span>
                </p>
              </div>
              <p className="text-xl font-semibold">{upcoming.doctor}</p>
              <p className="flex items-start gap-2 text-xl text-muted">
                <MapPin size={28} className="shrink-0" />
                {upcoming.place}
              </p>
              {upcoming.note && <p className="text-xl">{upcoming.note}</p>}
              {upcoming.status === "confirmed" ? (
                <div className="flex items-center gap-3 rounded-full bg-ok-soft px-6 py-4 text-2xl font-bold text-green-800">
                  <Check size={32} />
                  Визит подтверждён
                </div>
              ) : (
                <Button
                  variant="success"
                  size="xl"
                  className="w-full"
                  onClick={() => {
                    void confirmVisit(getPid(), upcoming.id);
                    showToast("Визит подтверждён", "ok");
                    speak("Визит подтверждён. Врач вас ждёт.");
                  }}
                >
                  <Check size={32} />
                  Подтвердить визит
                </Button>
              )}
            </>
          ) : (
            <p className="text-xl">Предстоящих визитов нет.</p>
          )}
        </Card>
      </FadeIn>

      <FadeIn delay={0.1}>
        <h2 className="mb-3 text-[28px] font-bold">Назначения врача</h2>
        <div className="space-y-3">
          {rx.length === 0 && (
            <p className="text-xl text-muted">Назначений пока нет.</p>
          )}
          {rx.map((p) => (
            <Card key={p.id} className="flex gap-4 p-5">
              <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-brand-soft text-brand">
                <Pill size={32} />
              </span>
              <div>
                <p className="text-xl font-bold">{p.text}</p>
                {p.comment && <p className="text-lg text-muted">{p.comment}</p>}
              </div>
            </Card>
          ))}
        </div>
      </FadeIn>

      <FadeIn delay={0.15}>
        <h2 className="mb-3 text-[28px] font-bold">История визитов</h2>
        <div className="space-y-3">
          {past.map((v) => (
            <Card key={v.id} className="space-y-1 p-5">
              <p className="text-xl font-bold">
                {format(new Date(v.ts), "d MMMM yyyy, HH:mm", { locale: ru })}
              </p>
              <p className="text-lg font-semibold">{v.doctor}</p>
              {v.note && <p className="text-lg text-muted">{v.note}</p>}
            </Card>
          ))}
          {past.length === 0 && (
            <p className="text-xl text-muted">Пока пусто.</p>
          )}
        </div>
      </FadeIn>
    </div>
  );
}
