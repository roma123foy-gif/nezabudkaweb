"use client";

import { useState } from "react";
import { CalendarPlus } from "lucide-react";
import { useStore } from "@/lib/store";
import { useUI } from "@/lib/ui";
import { Field } from "../auth/Field";
import { Button } from "../ui/button";
import { Modal } from "../ui/modal";

export function AddVisitModal({
  pid,
  open,
  onClose,
}: {
  pid: string;
  open: boolean;
  onClose: () => void;
}) {
  const addVisit = useStore((s) => s.addVisit);
  const me = useStore((s) => s.profile);
  const showToast = useUI((s) => s.showToast);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("11:00");
  const [doctor, setDoctor] = useState("");
  const [place, setPlace] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    const doc = doctor.trim() || (me?.role === "doctor" ? me.fullName : "");
    if (!date || !time || !doc) {
      setError("Укажите дату, время и врача");
      return;
    }
    const ts = new Date(`${date}T${time}`);
    if (Number.isNaN(ts.getTime())) {
      setError("Проверьте дату и время");
      return;
    }
    setBusy(true);
    try {
      await addVisit(pid, {
        ts: ts.toISOString(),
        doctor: doc,
        place: place.trim(),
        note: note.trim(),
      });
      showToast("Визит добавлен", "ok");
      setDate("");
      setDoctor("");
      setPlace("");
      setNote("");
      setError("");
      onClose();
    } catch {
      /* ошибка уже показана */
    }
    setBusy(false);
  }

  return (
    <Modal open={open} onClose={onClose} title="Новый визит">
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Field
            label="Дата"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
          <Field
            label="Время"
            type="time"
            value={time}
            onChange={(e) => setTime(e.target.value)}
          />
        </div>
        <Field
          label="Врач"
          value={doctor}
          onChange={(e) => setDoctor(e.target.value)}
          placeholder={
            me?.role === "doctor" ? me.fullName : "Петрова А. С., терапевт"
          }
        />
        <Field
          label="Где"
          value={place}
          onChange={(e) => setPlace(e.target.value)}
          placeholder="Поликлиника №3, каб. 214"
        />
        <Field
          label="Заметка"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Что взять с собой"
        />
        {error && <p className="text-base font-semibold text-sos">{error}</p>}
        <Button size="lg" className="w-full" onClick={submit} disabled={busy}>
          <CalendarPlus size={28} />
          {busy ? "Сохраняем…" : "Добавить визит"}
        </Button>
      </div>
    </Modal>
  );
}
