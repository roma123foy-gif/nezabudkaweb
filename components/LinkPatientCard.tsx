"use client";

import { useState } from "react";
import { Link2 } from "lucide-react";
import { useStore } from "@/lib/store";
import { useUI } from "@/lib/ui";
import { Field } from "./auth/Field";
import { Button } from "./ui/button";
import { Card } from "./ui/card";

/** Подключение пациента по коду-приглашению (для родственника и врача) */
export function LinkPatientCard({ first = false }: { first?: boolean }) {
  const linkByCode = useStore((s) => s.linkByCode);
  const showToast = useUI((s) => s.showToast);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    setError("");
    if (code.replace(/[^A-Za-z0-9]/g, "").length < 8)
      return setError("Код состоит из 8 символов");
    setBusy(true);
    try {
      await linkByCode(code);
      showToast("Пациент подключён", "ok");
      setCode("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось подключить");
    }
    setBusy(false);
  }

  return (
    <Card className="space-y-4 p-5">
      <div className="flex items-center gap-3">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-brand-soft text-brand">
          <Link2 size={28} />
        </span>
        <div>
          <p className="text-xl font-bold leading-tight">
            {first ? "Подключите первого пациента" : "Добавить пациента"}
          </p>
          <p className="text-base text-muted">
            Код — на главном экране у пациента, в карточке «Ваш код»
          </p>
        </div>
      </div>
      <Field
        label="Код пациента"
        value={code}
        autoCapitalize="characters"
        onChange={(e) => setCode(e.target.value.toUpperCase())}
        placeholder="ABCD-EFGH"
      />
      {error && <p className="text-base font-semibold text-sos">{error}</p>}
      <Button size="lg" className="w-full" onClick={submit} disabled={busy}>
        {busy ? "Подключаем…" : "Подключить"}
      </Button>
    </Card>
  );
}
