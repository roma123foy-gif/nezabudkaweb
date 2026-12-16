"use client";

import { useEffect, useState } from "react";
import { Delete } from "lucide-react";
import { getPid } from "@/lib/store";
import { useStore } from "@/lib/store";
import { useUI } from "@/lib/ui";
import { cn, pressureStatus } from "@/lib/utils";
import { speak } from "@/lib/voice";
import type { VitalType } from "@/lib/types";
import { Button } from "../ui/button";
import { Modal } from "../ui/modal";

interface Field {
  key: "sys" | "dia" | "value";
  label: string;
  decimal?: boolean;
}

const CONFIG: Record<VitalType, { title: string; fields: Field[] }> = {
  pressure: {
    title: "Давление",
    fields: [
      { key: "sys", label: "Верхнее (большое число)" },
      { key: "dia", label: "Нижнее (малое число)" },
    ],
  },
  pulse: {
    title: "Пульс",
    fields: [{ key: "value", label: "Ударов в минуту" }],
  },
  sugar: {
    title: "Сахар в крови",
    fields: [{ key: "value", label: "ммоль/л", decimal: true }],
  },
};

export function VitalModal({
  type,
  onClose,
}: {
  type: VitalType | null;
  onClose: () => void;
}) {
  const addMeasurement = useStore((s) => s.addMeasurement);
  const showToast = useUI((s) => s.showToast);
  const [last, setLast] = useState<VitalType>("pressure");
  const [values, setValues] = useState<Record<string, string>>({});
  const [active, setActive] = useState<Field["key"]>("sys");
  const [error, setError] = useState("");

  useEffect(() => {
    if (type) {
      setLast(type);
      setValues({});
      setError("");
      setActive(CONFIG[type].fields[0].key);
    }
  }, [type]);

  const cfg = CONFIG[type ?? last];
  const field = cfg.fields.find((f) => f.key === active) ?? cfg.fields[0];

  function press(k: string) {
    setError("");
    const cur = values[active] ?? "";
    if (k === "back") {
      setValues({ ...values, [active]: cur.slice(0, -1) });
      return;
    }
    if (k === ".") {
      if (!field.decimal || cur.includes(".") || cur === "") return;
    }
    const max = field.decimal ? 4 : 3;
    if (cur.length >= max) return;
    const next = cur + k;
    setValues({ ...values, [active]: next });
    if ((type ?? last) === "pressure" && active === "sys" && next.length === 3)
      setActive("dia");
  }

  function save() {
    const t = type ?? last;
    if (t === "pressure") {
      const sys = Number(values.sys);
      const dia = Number(values.dia);
      if (!sys || !dia) return setError("Введите оба числа");
      if (sys < 60 || sys > 260 || dia < 30 || dia > 160 || dia >= sys)
        return setError("Проверьте числа: верхнее должно быть больше нижнего");
      addMeasurement(getPid(), { type: "pressure", sys, dia });
      const st = pressureStatus(sys, dia);
      showToast(
        `Давление ${sys}/${dia} записано. ${st.label}`,
        st.tone === "ok" ? "ok" : "info",
      );
      speak(`Записано давление ${sys} на ${dia}. ${st.label}.`);
    } else {
      const v = Number(values.value);
      if (!v) return setError("Введите число");
      if (t === "pulse" && (v < 30 || v > 220))
        return setError("Проверьте пульс (от 30 до 220)");
      if (t === "sugar" && (v < 1 || v > 40))
        return setError("Проверьте сахар (от 1 до 40)");
      addMeasurement(getPid(), { type: t, value: v });
      showToast(`${cfg.title}: ${v} записано`, "ok");
      speak(`Записано. ${cfg.title} ${v}.`);
    }
    onClose();
  }

  const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "back"];

  return (
    <Modal open={type !== null} onClose={onClose} title={cfg.title}>
      <div className="space-y-3">
        {cfg.fields.map((f) => (
          <button
            key={f.key}
            onClick={() => setActive(f.key)}
            className={cn(
              "w-full rounded-2xl border-2 bg-cream px-5 py-3 text-left transition",
              active === f.key ? "border-brand shadow-md" : "border-line",
            )}
          >
            <span className="block text-base text-muted">{f.label}</span>
            <span className="block min-h-[3rem] text-[40px] font-bold leading-[3rem]">
              {values[f.key] || <span className="text-line">—</span>}
            </span>
          </button>
        ))}
      </div>

      <div className="mt-4 grid grid-cols-3 gap-3">
        {keys.map((k) => {
          const hidden = k === "." && !field.decimal;
          return (
            <button
              key={k}
              disabled={hidden}
              onClick={() => press(k)}
              aria-label={k === "back" ? "Стереть" : k === "." ? "Точка" : k}
              className={cn(
                "grid h-16 place-items-center rounded-2xl bg-cream text-3xl font-bold shadow-sm transition active:scale-95 active:bg-brand-soft",
                hidden && "invisible",
              )}
            >
              {k === "back" ? <Delete size={32} /> : k === "." ? "," : k}
            </button>
          );
        })}
      </div>

      {error && <p className="mt-3 text-lg font-semibold text-sos">{error}</p>}

      <Button
        size="lg"
        variant="success"
        className="mt-4 w-full"
        onClick={save}
      >
        Сохранить
      </Button>
    </Modal>
  );
}
