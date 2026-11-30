"use client";

import { useState } from "react";
import { Check, Copy, ExternalLink, Speaker } from "lucide-react";
import { dailyScheduleText, medReminderPhrase } from "@/lib/assistant";
import { sortedMeds } from "@/lib/selectors";
import { useUI } from "@/lib/ui";
import type { PatientData, Scenario } from "@/lib/types";
import { Card } from "../ui/card";

const GUIDE_URL =
  "https://alice.yandex.ru/support/ru/smart-home/scenarios/create";

function CopyRow({ label, text }: { label: string; text: string }) {
  const [done, setDone] = useState(false);
  const showToast = useUI((s) => s.showToast);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    setDone(true);
    showToast("Скопировано", "ok");
    setTimeout(() => setDone(false), 2000);
  }

  return (
    <div className="rounded-2xl bg-cream p-4">
      <p className="text-base font-semibold text-muted">{label}</p>
      <p className="mt-1 text-base leading-snug">{text}</p>
      <button
        onClick={copy}
        className="mt-3 inline-flex h-12 items-center gap-2 rounded-full bg-brand-soft px-5 text-base font-semibold text-brand hover:bg-blue-200"
      >
        {done ? <Check size={24} /> : <Copy size={24} />}
        {done ? "Скопировано" : "Скопировать текст"}
      </button>
    </div>
  );
}

/** Готовые тексты и инструкция для сценариев Алисы в приложении «Дом с Алисой» */
export function AliceRecipes({
  patient,
  scenarios,
}: {
  patient: PatientData;
  scenarios: Scenario[];
}) {
  const meds = sortedMeds(patient);
  const mine = scenarios.filter((s) => s.patientId === patient.id);

  return (
    <Card className="space-y-4 p-5">
      <div className="flex items-center gap-3">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-ok-soft text-ok">
          <Speaker size={28} />
        </span>
        <div>
          <p className="text-lg font-bold leading-tight">
            Напоминания на колонке Алисы
          </p>
          <p className="text-base text-muted">
            Работают, даже если приложение закрыто
          </p>
        </div>
      </div>

      <ol className="list-decimal space-y-1 pl-6 text-base leading-snug">
        <li>Откройте приложение «Дом с Алисой» на телефоне.</li>
        <li>Нажмите «+» в правом верхнем углу и выберите «Сценарий».</li>
        <li>
          Условие запуска: «По расписанию» — время и дни из карточки ниже.
        </li>
        <li>
          Действие: колонка пациента озвучивает текст (пункт вроде «Озвучить
          текст» или «Выполнить команду»; название зависит от версии
          приложения).
        </li>
        <li>Вставьте скопированный текст и сохраните сценарий.</li>
      </ol>

      <a
        href={GUIDE_URL}
        target="_blank"
        rel="noreferrer"
        className="inline-flex h-12 items-center gap-2 rounded-full border border-line bg-paper px-5 text-base font-semibold shadow-sm hover:bg-cream"
      >
        <ExternalLink size={24} />
        Инструкция Яндекса
      </a>

      <h3 className="pt-2 text-lg font-bold">
        Умные напоминания через навык «Незабудка»
      </h3>
      <p className="text-base leading-snug text-muted">
        Сценарий в «Доме с Алисой» по расписанию выполняет команду на колонке
        пациента. Навык отвечает по данным приложения (что принято, что нет),
        спрашивает «Приняли?» и записывает ответ. Нужен подключённый навык
        (раздел «Алиса» на экране пациента).
      </p>
      {Array.from(new Set(meds.map((m) => m.time))).map((t) => (
        <div key={t} className="space-y-2">
          <p className="text-base font-bold">Каждый день в {t} · лекарства</p>
          <CopyRow
            label="Команда для сценария"
            text="Спроси у Незабудки, что мне принять"
          />
        </div>
      ))}
      {Array.from(new Set(patient.plan.map((a) => a.time))).map((t) => (
        <div key={t} className="space-y-2">
          <p className="text-base font-bold">
            Каждый день в {t} · упражнения (назначил врач)
          </p>
          <CopyRow
            label="Команда для сценария"
            text="Спроси у Незабудки про зарядку"
          />
        </div>
      ))}
      {patient.plan.length === 0 && (
        <p className="text-base text-muted">
          Упражнений нет: их назначает врач.
        </p>
      )}
      <div className="space-y-2">
        <p className="text-base font-bold">
          Утром — лекарства, упражнения и визит
        </p>
        <CopyRow
          label="Команда для сценария"
          text="Спроси у Незабудки, что у меня сегодня"
        />
      </div>

      <h3 className="pt-2 text-lg font-bold">
        Запасной вариант: просто озвучить текст
      </h3>
      {meds.map((m) => (
        <div key={m.id} className="space-y-2">
          <p className="text-base font-bold">
            Каждый день в {m.time} · {m.name}
          </p>
          <CopyRow
            label="Текст для озвучивания"
            text={medReminderPhrase(patient, m)}
          />
        </div>
      ))}
      {meds.length === 0 && (
        <p className="text-base text-muted">Лекарств пока нет.</p>
      )}

      <h3 className="pt-2 text-lg font-bold">По фразе — «Алиса, …»</h3>
      <CopyRow
        label="Фраза: «напомни про таблетки» → озвучить"
        text={dailyScheduleText(patient)}
      />
      {mine
        .filter((s) => s.action === "sos")
        .map((s) => (
          <CopyRow
            key={s.id}
            label={`Фраза: «${s.phrase}» → озвучить`}
            text="Вызываю помощь. Оставайтесь на месте, близкие уже уведомлены."
          />
        ))}
      <p className="text-base text-muted">
        Сценарии колонки не знают, принял ли пациент лекарство: это напоминание
        по времени. Статус приёма и SOS ведёт приложение «НеЗабудка».
      </p>
    </Card>
  );
}
