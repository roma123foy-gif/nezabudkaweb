"use client";

import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { BellRing, Check, Clock, Mic, Square } from "lucide-react";
import { handleSpeech, medReminderPhrase } from "@/lib/assistant";
import { getPid, usePatient } from "@/lib/store";
import { NOT_TAKEN_RE, SOS_RE, norm } from "@/lib/intents";
import { markSnoozed } from "@/lib/reminders";
import { useStore } from "@/lib/store";
import { useUI } from "@/lib/ui";
import {
  recognitionSupported,
  speak,
  startListening,
  stopSpeaking,
} from "@/lib/voice";
import { Button } from "../ui/button";
import { Modal } from "../ui/modal";

const YES = /(принял|приняла|выпил|выпила|готово|сделал|сделала|^да$|^да )/;
const LATER = /(позже|потом|не сейчас|нет|не хочу|попозже)/;
// «ещё не готово», «не сделал» — отрицание при слове из YES
const NOT_DONE =
  /(^|\s)не\s+(?:(?:еще|ни|я|пока|сегодня|вот)\s+)*(?:готово|сделал|сделала)(?=\s|$)/;

export function ReminderModal() {
  const rem = useUI((s) => s.activeReminder);
  const setRem = useUI((s) => s.setReminder);
  const setBusy = useUI((s) => s.setBusy);
  const showToast = useUI((s) => s.showToast);
  const d = usePatient();
  const takeMed = useStore((s) => s.takeMed);

  const med =
    rem?.kind === "med" ? d.meds.find((m) => m.id === rem.medId) : undefined;
  const [listening, setListening] = useState(false);
  const [heard, setHeard] = useState("");
  const stopRef = useRef<(() => void) | null>(null);
  const retries = useRef(0);
  const closed = useRef(false);

  function close() {
    closed.current = true;
    stopRef.current?.();
    stopSpeaking();
    setRem(null);
  }

  function confirmTaken() {
    if (!med) return;
    takeMed(getPid(), med.id);
    showToast(`${med.name} — принято`, "ok");
    speak(`Отлично! Отметила, что вы приняли ${med.name}.`);
    close();
  }

  function snooze(say = true) {
    if (say) speak("Хорошо, напомню через пять минут.");
    // «Позже» даёт ещё одну попытку, даже если повторы выключены
    if (med) markSnoozed(med.id);
    close();
  }

  function listen() {
    if (closed.current || !recognitionSupported()) return;
    stopRef.current = startListening({
      onStart: () => {
        setListening(true);
        setBusy(true);
      },
      onResult: onAnswer,
      onEnd: () => {
        setListening(false);
        setBusy(false);
      },
      onError: () => undefined,
    });
  }

  function retry(prompt: string) {
    if (retries.current >= 2) return;
    retries.current += 1;
    speak(prompt, listen);
  }

  function onAnswer(text: string) {
    setHeard(text);
    const t = norm(text);
    if (rem?.kind === "med") {
      if (SOS_RE.test(t)) {
        handleSpeech(text);
        close();
      } else if (
        NOT_TAKEN_RE.test(t) ||
        NOT_DONE.test(t) ||
        (LATER.test(t) && !YES.test(t))
      )
        snooze(); // «ещё не принял», «позже», «нет» — не отмечаем приём
      else if (YES.test(t)) confirmTaken();
      else retry("Не расслышала. Скажите «принял» или «позже».");
    }
  }

  // При появлении напоминания: озвучить и затем слушать ответ
  useEffect(() => {
    if (!rem) return;
    closed.current = false;
    retries.current = 0;
    setHeard("");
    if (!med) return;
    const text = `${medReminderPhrase(d, med)} Скажите «принял», когда выпьете, или «позже».`;
    const spoke = speak(text, listen);
    if (!spoke) listen();
    return () => {
      closed.current = true;
      stopRef.current?.();
      stopSpeaking();
      setBusy(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rem]);

  return (
    <Modal
      open={rem !== null && !!med}
      onClose={() => snooze(false)}
      title="Пора принять лекарство"
    >
      <div className="space-y-5 text-center">
        <motion.div
          animate={{ scale: [1, 1.12, 1], rotate: [0, -8, 8, 0] }}
          transition={{ duration: 1.6, repeat: Infinity }}
          className="mx-auto grid h-24 w-24 place-items-center rounded-full bg-brand-soft text-brand"
        >
          <BellRing size={52} />
        </motion.div>

        {med && (
          <div>
            <p className="text-[40px] font-extrabold leading-tight">
              {med.name}
            </p>
            <p className="text-[28px] font-semibold">{med.dose}</p>
            <p className="mt-1 flex items-center justify-center gap-2 text-[32px] font-bold text-brand">
              <Clock size={32} />
              {med.time}
            </p>
            {med.note && <p className="mt-2 text-xl text-muted">{med.note}</p>}
          </div>
        )}

        <div className="rounded-2xl bg-cream px-4 py-3 text-lg">
          {listening ? (
            <span className="font-semibold text-brand">Слушаю вас…</span>
          ) : heard ? (
            <span>Вы сказали: «{heard}»</span>
          ) : (
            <span className="text-muted">
              Ответьте голосом или нажмите кнопку
            </span>
          )}
        </div>

        <Button
          variant="success"
          size="xl"
          className="w-full"
          onClick={confirmTaken}
        >
          <Check size={32} />Я принял
        </Button>
        <Button
          variant="soft"
          size="lg"
          className="w-full"
          onClick={() => {
            if (listening) stopRef.current?.();
            else listen();
          }}
        >
          {listening ? <Square size={28} /> : <Mic size={28} />}
          {listening ? "Остановить" : "Ответить голосом"}
        </Button>
        <Button
          variant="outline"
          size="lg"
          className="w-full"
          onClick={() => snooze()}
        >
          Напомнить позже
        </Button>
      </div>
    </Modal>
  );
}
