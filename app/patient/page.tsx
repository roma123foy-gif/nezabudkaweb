"use client";

import { format } from "date-fns";
import { ru } from "date-fns/locale";
import { Check, Clock, Pill, Volume2 } from "lucide-react";
import { reminderText } from "@/lib/assistant";
import { lastMeasurement, nextMed, takenToday } from "@/lib/selectors";
import { getPid, usePatient, useStore } from "@/lib/store";
import { useUI } from "@/lib/ui";
import { pressureStatus } from "@/lib/utils";
import { speak, ttsSupported } from "@/lib/voice";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Breathe, FadeIn } from "@/components/ui/motion";
import { AliceLinkCard } from "@/components/patient/AliceLinkCard";
import { InviteCard } from "@/components/patient/InviteCard";
import { SosButton } from "@/components/patient/SosButton";
import { VoiceButton } from "@/components/patient/VoiceButton";
import { VoiceSettingsCard } from "@/components/patient/VoiceSettingsCard";

function greeting(): string {
  const h = new Date().getHours();
  if (h < 5) return "Доброй ночи";
  if (h < 12) return "Доброе утро";
  if (h < 18) return "Добрый день";
  return "Добрый вечер";
}

export default function PatientHome() {
  const d = usePatient();
  const takeMed = useStore((s) => s.takeMed);
  const showToast = useUI((s) => s.showToast);
  const med = nextMed(d);
  const taken = takenToday(d);
  const total = d.meds.length;
  const pressure = lastMeasurement(d, "pressure");
  const pst = pressure
    ? pressureStatus(pressure.sys ?? 0, pressure.dia ?? 0)
    : null;

  function listen() {
    if (!speak(reminderText(d))) {
      showToast("Голосовые функции недоступны, используйте кнопки", "error");
    }
  }

  return (
    <div className="space-y-6">
      <FadeIn>
        <div className="relative overflow-hidden rounded-[30px] bg-gradient-to-br from-[#3B82F6] via-brand to-indigo-700 p-6 text-paper shadow-glow">
          <div className="pointer-events-none absolute -right-8 -top-10 h-40 w-40 rounded-full bg-white/10" />
          <div className="pointer-events-none absolute -bottom-14 right-10 h-32 w-32 rounded-full bg-white/10" />
          <p className="text-lg capitalize text-blue-100">
            {format(new Date(), "EEEE, d MMMM", { locale: ru })}
          </p>
          <h1 className="mt-1 text-[32px] font-extrabold leading-tight">
            {greeting()},
            <br />
            {d.name}!
          </h1>
          <div className="mt-5 grid grid-cols-2 gap-3">
            <div className="rounded-2xl bg-white/15 px-4 py-3 backdrop-blur">
              <p className="text-base text-blue-100">Принято сегодня</p>
              <p className="text-[28px] font-extrabold leading-tight">
                {total ? `${taken} из ${total}` : "—"}
              </p>
            </div>
            <div className="rounded-2xl bg-white/15 px-4 py-3 backdrop-blur">
              <p className="text-base text-blue-100">Давление</p>
              <p className="text-[28px] font-extrabold leading-tight">
                {pressure ? `${pressure.sys}/${pressure.dia}` : "—"}
              </p>
              {pst && (
                <p className="text-base font-semibold text-blue-50">
                  {pst.label}
                </p>
              )}
            </div>
          </div>
        </div>
      </FadeIn>

      <FadeIn delay={0.08}>
        <SosButton />
      </FadeIn>

      <FadeIn delay={0.16}>
        <Card className="space-y-4 border-l-[10px] border-l-brand p-7">
          <p className="text-xl font-semibold text-muted">
            Ближайшее лекарство
          </p>
          {total === 0 ? (
            <div className="space-y-4">
              <div className="flex items-center gap-4 text-brand">
                <Pill size={44} />
                <p className="text-[28px] font-bold leading-tight text-ink">
                  Лекарств пока нет
                </p>
              </div>
              <p className="text-xl text-muted">
                Их назначает врач. Дайте ему код для близких ниже, и лекарства
                появятся здесь вместе с напоминаниями.
              </p>
            </div>
          ) : med ? (
            <>
              <div>
                <p className="text-[40px] font-extrabold leading-tight">
                  {med.name}
                </p>
                <p className="text-[28px] font-semibold">{med.dose}</p>
              </div>
              <div className="flex items-center gap-3 text-brand">
                <Breathe>
                  <Clock size={36} />
                </Breathe>
                <span className="text-[40px] font-extrabold tabular-nums">
                  {med.time}
                </span>
              </div>
              {med.note && <p className="text-xl text-muted">{med.note}</p>}
              <Button
                variant="success"
                size="xl"
                className="w-full"
                onClick={() => {
                  void takeMed(getPid(), med.id);
                  showToast(`${med.name} — отмечено как принятое`, "ok");
                  speak("Отлично! Отметила, что вы приняли лекарство.");
                }}
              >
                <Check size={32} />Я принял
              </Button>
            </>
          ) : (
            <div className="flex items-center gap-4 text-ok">
              <Check size={48} className="pop" />
              <p className="text-[32px] font-bold leading-tight">
                Все лекарства на сегодня приняты
              </p>
            </div>
          )}
        </Card>
      </FadeIn>

      <FadeIn delay={0.24} className="space-y-4">
        <VoiceButton hint="Скажите: «пил ли я таблетки», «давление 130 на 80», «болела голова, давление 140» или «вызови скорую»" />
        <Button
          variant="soft"
          size="xl"
          className="w-full"
          onClick={listen}
          disabled={typeof window !== "undefined" && !ttsSupported()}
        >
          <Volume2 size={32} />
          Прослушать
        </Button>
      </FadeIn>

      <FadeIn delay={0.3}>
        <VoiceSettingsCard />
      </FadeIn>

      <FadeIn delay={0.33}>
        <AliceLinkCard />
      </FadeIn>

      <FadeIn delay={0.36}>
        <InviteCard />
      </FadeIn>
    </div>
  );
}
