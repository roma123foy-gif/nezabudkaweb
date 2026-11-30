"use client";

import { useState } from "react";
import { Plus, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  MED_GROUPS,
  MED_SCHEMES,
  MED_TEMPLATES,
  medTemplateById,
  type MedTemplate,
} from "@/lib/medTemplates";
import { useStore } from "@/lib/store";
import { useUI } from "@/lib/ui";
import { Field } from "../auth/Field";
import { Button } from "../ui/button";
import { Modal } from "../ui/modal";

export function AddMedModal({
  pid,
  open,
  onClose,
}: {
  pid: string;
  open: boolean;
  onClose: () => void;
}) {
  const addMed = useStore((s) => s.addMed);
  const showToast = useUI((s) => s.showToast);
  const [name, setName] = useState("");
  const [dose, setDose] = useState("");
  const [time, setTime] = useState("09:00");
  const [comment, setComment] = useState("");
  const [extra, setExtra] = useState<string[]>([]); // дополнительное время приёма
  const [group, setGroup] = useState<MedTemplate["group"]>("ag");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!name.trim() || !dose.trim() || !time) {
      setError("Заполните название, дозировку и время");
      return;
    }
    setBusy(true);
    try {
      for (const t of [time, ...extra.filter((x) => x !== time)])
        await addMed(
          pid,
          { name: name.trim(), dose: dose.trim(), time: t },
          comment.trim(),
        );
      showToast(`Добавлено: ${name.trim()}`, "ok");
      setName("");
      setDose("");
      setTime("09:00");
      setComment("");
      setExtra([]);
      setError("");
      onClose();
    } catch {
      /* ошибка уже показана */
    }
    setBusy(false);
  }

  function fill(t: MedTemplate) {
    setName(t.name);
    setDose(t.dose);
    setTime(t.times[0]);
    setExtra(t.times.slice(1));
    setComment(t.note);
    setError("");
  }

  async function addScheme(id: string) {
    const sch = MED_SCHEMES.find((x) => x.id === id);
    if (!sch) return;
    setBusy(true);
    try {
      for (const tid of sch.items) {
        const t = medTemplateById(tid);
        if (!t) continue;
        for (const tm of t.times)
          await addMed(pid, { name: t.name, dose: t.dose, time: tm }, t.note);
      }
      showToast(`Схема добавлена: ${sch.title}`, "ok");
      onClose();
    } catch {
      /* ошибка уже показана */
    }
    setBusy(false);
  }

  return (
    <Modal open={open} onClose={onClose} title="Новое лекарство">
      <div className="space-y-4">
        <div className="rounded-2xl bg-brand-soft/60 p-3">
          <p className="mb-2 flex items-center gap-2 text-base font-bold text-brand">
            <Sparkles size={20} />
            Готовые заготовки
          </p>
          <div className="mb-2 flex flex-wrap gap-2">
            {MED_GROUPS.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => setGroup(g.id)}
                className={cn(
                  "rounded-full px-3 py-1.5 text-sm font-semibold",
                  group === g.id ? "bg-brand text-paper" : "bg-paper text-ink",
                )}
              >
                {g.title}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            {MED_TEMPLATES.filter((t) => t.group === group).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => fill(t)}
                title={t.cls}
                className={cn(
                  "rounded-xl border px-3 py-1.5 text-left text-sm font-semibold",
                  name === t.name
                    ? "border-brand bg-paper text-brand"
                    : "border-line bg-paper",
                )}
              >
                {t.name}
                <span className="block text-xs font-normal text-muted">
                  {t.dose}
                  {t.times.length > 1 ? ` · ${t.times.length} раза в день` : ""}
                </span>
              </button>
            ))}
          </div>
          <p className="mb-1 mt-3 text-sm font-bold text-ink">Схемы целиком</p>
          <div className="flex flex-wrap gap-2">
            {MED_SCHEMES.map((x) => (
              <button
                key={x.id}
                type="button"
                disabled={busy}
                onClick={() => void addScheme(x.id)}
                className="rounded-xl bg-paper px-3 py-1.5 text-left text-sm font-semibold text-ink shadow-sm hover:bg-white"
              >
                {x.title}
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs leading-snug text-muted">
            Заготовки справочные: дозу, время и схему определяет врач. Проверьте
            и при необходимости измените перед назначением.
          </p>
        </div>
        <Field
          label="Лекарство"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Например, Амлодипин"
        />
        <div className="grid grid-cols-2 gap-3">
          <Field
            label="Дозировка"
            value={dose}
            onChange={(e) => setDose(e.target.value)}
            placeholder="5 мг"
          />
          <Field
            label="Время приёма"
            type="time"
            value={time}
            onChange={(e) => setTime(e.target.value)}
          />
        </div>
        {extra.length > 0 && (
          <p className="text-sm font-semibold text-brand">
            Будет добавлено ещё на время: {extra.join(", ")}
          </p>
        )}
        <label className="block">
          <span className="mb-2 block text-base font-semibold">
            Комментарий
          </span>
          <textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            rows={3}
            placeholder="Например, после еды"
            className="w-full rounded-2xl border border-line bg-paper px-4 py-3 text-lg shadow-sm outline-none focus:border-brand focus:ring-4 focus:ring-brand/20"
          />
        </label>
        {error && <p className="text-base font-semibold text-sos">{error}</p>}
        <Button
          size="lg"
          variant="success"
          className="w-full"
          onClick={submit}
          disabled={busy}
        >
          <Plus size={28} />
          {busy ? "Сохраняем…" : "Добавить"}
        </Button>
      </div>
    </Modal>
  );
}
