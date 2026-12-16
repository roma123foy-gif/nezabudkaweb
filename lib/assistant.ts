import { format, formatDistanceToNow } from "date-fns";
import { ru } from "date-fns/locale";
import { parseIntent } from "./intents";
import {
  lastMeasurement,
  nextMed,
  nextVisit,
  sortedMeds,
  takenToday,
} from "./selectors";
import { getPid, useStore } from "./store";
import { useUI } from "./ui";
import { pressureStatus } from "./utils";
import { speak } from "./voice";
import type { Medication, PatientData } from "./types";

/** Текст напоминания о конкретном лекарстве (для озвучки) */
export function medReminderPhrase(d: PatientData, med: Medication): string {
  return `${d.name}, пора принять ${med.name}, ${med.dose}.${med.note ? ` ${med.note}.` : ""}`;
}

export function reminderText(d: PatientData): string {
  const med = nextMed(d);
  if (!med) return "На сегодня все лекарства приняты. Молодец!";
  return `Напоминание. Пора принять ${med.name}, ${med.dose}. Время приёма — ${med.time}.`;
}

export function medsStatusText(d: PatientData): string {
  const med = nextMed(d);
  const taken = takenToday(d);
  const total = d.meds.length;
  if (!med)
    return `Да, сегодня вы приняли все лекарства. Принято ${taken} из ${total}. Молодец!`;
  return `Ближайшее лекарство — ${med.name}, ${med.dose}, в ${med.time}. Оно ещё не принято. Сегодня принято ${taken} из ${total}.`;
}

/** Расписание на день одним текстом (для голоса и для сценариев Алисы) */
export function dailyScheduleText(d: PatientData): string {
  const items = sortedMeds(d).map((m) => `${m.name}, ${m.dose}, в ${m.time}`);
  if (items.length === 0) return "На сегодня лекарств не назначено.";
  return `Сегодня нужно принять: ${items.join("; ")}.`;
}

export function pressureText(d: PatientData): string {
  const m = lastMeasurement(d, "pressure");
  if (!m || m.sys === undefined || m.dia === undefined)
    return "Измерений давления пока нет.";
  const st = pressureStatus(m.sys, m.dia);
  const ago = formatDistanceToNow(new Date(m.ts), {
    addSuffix: true,
    locale: ru,
  });
  return `Ваше последнее давление ${m.sys} на ${m.dia}. ${st.label}. Измерено ${ago}.`;
}

function upcomingVisit(d: PatientData) {
  return nextVisit(d.visits);
}

export function visitText(d: PatientData): string {
  const v = upcomingVisit(d);
  if (!v) return "Предстоящих визитов к врачу нет.";
  const when = format(new Date(v.ts), "d MMMM, 'в' HH:mm", { locale: ru });
  return v.status === "confirmed"
    ? `Ближайший визит: ${when}, ${v.doctor}. Визит подтверждён.`
    : `Ближайший визит: ${when}, ${v.doctor}. Визит пока не подтверждён. Скажите: подтвердить визит.`;
}

export const HELP_TEXT =
  "Я умею отвечать на вопросы. Скажите: пил ли я таблетки. Какое давление. Какие лекарства сегодня. Когда визит к врачу. Или: я принял лекарство. Давление 130 на 80. Вызови скорую.";

/** Вызов помощи: запись события, модальное окно, озвучка */
let lastSos = 0;

const SOS_TIMEOUT_MS = 10000;

/**
 * SOS: окно открывается мгновенно и показывает «Отправляю…». Слова «близкие уведомлены»
 * звучат только после того, как запись реально дошла до сервера. Если связи нет
 * (или ответа нет 10 секунд) — советуем звонить 112; если близких не подключено — говорим об этом.
 */
export function triggerSos() {
  const ui = useUI.getState();
  ui.openSos();
  const now = Date.now();
  if (now - lastSos < 8000) return; // защита от двойного нажатия
  lastSos = now;
  ui.setSosStatus("sending");
  setTimeout(() => {
    const st = useStore.getState();
    const alone = st.viewers.length === 0;
    const timeout = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error("timeout")), SOS_TIMEOUT_MS),
    );
    Promise.race([st.logSos(getPid()), timeout])
      .then(() => {
        if (alone) {
          useUI.getState().setSosStatus("alone");
          speak(
            "Сигнал записан, но к вам пока не подключены близкие или врач. Если опасно, позвоните один ноль три или один один два.",
          );
        } else {
          useUI.getState().setSosStatus("sent");
          speak("Вызов помощи отправлен. Близкие уведомлены.");
        }
      })
      .catch(() => {
        lastSos = 0;
        useUI.getState().setSosStatus("failed");
        speak("Не удалось отправить сигнал. Позвоните один один два.");
      });
  }, 0);
}

/** Выполнить распознанную фразу. Возвращает текст ответа. */
export function handleSpeech(heard: string): string {
  const st = useStore.getState();
  const d = st.data[getPid()];
  const intent = parseIntent(
    heard,
    st.scenarios.filter((s) => s.patientId === getPid()),
  );

  let reply: string;
  switch (intent.type) {
    case "sos":
      triggerSos();
      return "Отправляю сигнал близким.";
    case "meds":
      reply = medsStatusText(d);
      break;
    case "schedule":
      reply = dailyScheduleText(d);
      break;
    case "visit":
      reply = visitText(d);
      break;
    case "confirm_visit": {
      const v = upcomingVisit(d);
      if (!v) reply = "Предстоящих визитов нет.";
      else if (v.status === "confirmed") reply = "Этот визит уже подтверждён.";
      else {
        st.confirmVisit(getPid(), v.id);
        reply = "Визит подтверждён. Врач вас ждёт.";
      }
      break;
    }
    case "help":
      reply = HELP_TEXT;
      break;
    case "not_taken":
      // «я не принял» — ничего не отмечаем (раньше это ошибочно записывалось как приём)
      reply = "Хорошо, не отмечаю. Когда примете лекарство, скажите: я принял.";
      break;
    case "take_med": {
      const med = nextMed(d);
      if (!med) {
        reply = "Все лекарства на сегодня уже приняты.";
      } else {
        st.takeMed(getPid(), med.id);
        reply = `Отлично! Отметила, что вы приняли ${med.name}.`;
      }
      break;
    }
    case "pressure_status":
      reply = pressureText(d);
      break;
    case "record_pressure": {
      const { sys, dia } = intent;
      if (sys < 60 || sys > 260 || dia < 30 || dia > 160 || dia >= sys) {
        reply =
          "Не поняла значения давления. Скажите, например: давление 130 на 80.";
        break;
      }
      st.addMeasurement(getPid(), { type: "pressure", sys, dia });
      reply = `Записала давление ${sys} на ${dia}. ${pressureStatus(sys, dia).label}.`;
      break;
    }
    case "record_pulse": {
      if (intent.value < 30 || intent.value > 220) {
        reply = "Не поняла значение пульса. Скажите, например: пульс 72.";
        break;
      }
      st.addMeasurement(getPid(), { type: "pulse", value: intent.value });
      reply = `Записала пульс ${intent.value}.`;
      break;
    }
    case "record_sugar": {
      if (intent.value < 1 || intent.value > 40) {
        reply = "Не поняла значение сахара. Скажите, например: сахар 5.6.";
        break;
      }
      st.addMeasurement(getPid(), { type: "sugar", value: intent.value });
      reply = `Записала сахар ${intent.value}.`;
      break;
    }
    default:
      reply =
        "Я не поняла. Скажите: что ты умеешь — и я расскажу, чем могу помочь.";
  }
  speak(reply);
  return reply;
}
