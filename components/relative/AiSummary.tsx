"use client";

import { useState } from "react";
import { Sparkles } from "lucide-react";
import { factsText, localSummary, weekFacts } from "@/lib/summary";
import type { PatientData } from "@/lib/types";
import { Button } from "../ui/button";
import { Card } from "../ui/card";

/** Сводка за неделю: нейросеть (если включена на сервере), иначе автосводка по тем же цифрам */
export function AiSummary({ d }: { d: PatientData }) {
  const [text, setText] = useState("");
  const [ai, setAi] = useState(false);
  const [busy, setBusy] = useState(false);

  async function run() {
    setBusy(true);
    const f = weekFacts(d);
    try {
      const r = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "summary", text: factsText(f) }),
        signal: AbortSignal.timeout(14000),
      });
      const j = r.ok ? ((await r.json()) as { text?: string }) : null;
      if (j?.text) {
        setText(j.text);
        setAi(true);
      } else throw new Error("no ai");
    } catch {
      setText(localSummary(f));
      setAi(false);
    }
    setBusy(false);
  }

  return (
    <Card className="space-y-3 p-5">
      <div className="flex items-center gap-3">
        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-brand-soft text-brand">
          <Sparkles size={26} />
        </span>
        <div>
          <p className="text-xl font-bold leading-tight">Сводка за неделю</p>
          <p className="text-base text-muted">Коротко: давление, лекарства, жалобы</p>
        </div>
      </div>
      {text && (
        <div className="rounded-2xl bg-cream p-4">
          <p className="text-lg leading-snug">{text}</p>
          <p className="mt-2 text-sm text-muted">
            {ai ? "Составлено ИИ по данным приложения. Это не диагноз." : "Автосводка по данным приложения. Это не диагноз."}
          </p>
        </div>
      )}
      <Button variant="soft" className="w-full" onClick={run} disabled={busy}>
        {busy ? "Считаю…" : text ? "Обновить" : "Показать сводку"}
      </Button>
    </Card>
  );
}
