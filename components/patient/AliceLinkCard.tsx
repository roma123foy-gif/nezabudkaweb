"use client";

import { useCallback, useEffect, useState } from "react";
import { Mic, RefreshCw, Trash2 } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useUI } from "@/lib/ui";
import { Button } from "../ui/button";
import { Card } from "../ui/card";

type Link = { alice_id: string; created_at: string };

/** Подключение навыка «Незабудка» в Яндекс Алисе по коду */
export function AliceLinkCard() {
  const showToast = useUI((s) => s.showToast);
  const [code, setCode] = useState<string | null>(null);
  const [until, setUntil] = useState(0);
  const [left, setLeft] = useState(0);
  const [links, setLinks] = useState<Link[]>([]);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data } = await supabase
      .from("alice_links")
      .select("alice_id, created_at");
    setLinks((data as Link[] | null) ?? []);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // обратный отсчёт; когда код подключили — обновляем список
  useEffect(() => {
    if (!code) return;
    const t = setInterval(() => {
      const s = Math.max(0, Math.round((until - Date.now()) / 1000));
      setLeft(s);
      if (s === 0) setCode(null);
    }, 1000);
    const p = setInterval(() => void load(), 4000);
    return () => {
      clearInterval(t);
      clearInterval(p);
    };
  }, [code, until, load]);

  async function create() {
    setBusy(true);
    const { data, error } = await supabase.rpc("alice_create_code");
    setBusy(false);
    if (error || !data) {
      showToast(
        error?.message?.includes("alice_create_code")
          ? "В базе нет настроек Алисы: выполните supabase/schema.sql"
          : "Не удалось создать код",
        "error",
      );
      return;
    }
    setCode(String(data));
    setUntil(Date.now() + 15 * 60 * 1000);
    setLeft(15 * 60);
  }

  async function remove(id: string) {
    if (!window.confirm("Отключить это устройство Алисы?")) return;
    await supabase.from("alice_links").delete().eq("alice_id", id);
    showToast("Алиса отключена");
    void load();
  }

  const mm = String(Math.floor(left / 60)).padStart(2, "0");
  const ss = String(left % 60).padStart(2, "0");

  return (
    <Card className="space-y-5 p-6">
      <div className="flex items-center gap-4">
        <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-brand-soft text-brand">
          <Mic size={32} />
        </span>
        <div>
          <p className="text-2xl font-bold leading-tight">Подключить Алису</p>
          <p className="text-lg text-muted">
            Голосом: лекарства, давление, сахар
          </p>
        </div>
      </div>

      {code ? (
        <div className="rounded-3xl bg-cream px-4 py-5 text-center">
          <p className="font-display text-[44px] font-extrabold tracking-[0.12em] text-brand">
            {code.slice(0, 3)} {code.slice(3)}
          </p>
          <p className="mt-2 text-lg text-muted">
            Скажите этот код навыку «Незабудка». Действует {mm}:{ss}
          </p>
        </div>
      ) : (
        <ol className="list-decimal space-y-1 pl-6 text-lg leading-snug">
          <li>Скажите: «Алиса, запусти навык Незабудка».</li>
          <li>Нажмите кнопку ниже и назовите код Алисе.</li>
        </ol>
      )}

      <Button size="md" className="w-full" onClick={create} disabled={busy}>
        <RefreshCw size={26} />
        {code ? "Новый код" : "Получить код"}
      </Button>

      {links.length > 0 && (
        <div>
          <p className="mb-3 text-xl font-bold">Подключённые устройства</p>
          <ul className="space-y-2">
            {links.map((l, i) => (
              <li
                key={l.alice_id}
                className="flex items-center gap-3 rounded-2xl bg-cream px-4 py-3"
              >
                <Mic size={26} className="shrink-0 text-ok" />
                <span className="flex-1 text-lg font-semibold">
                  Алиса {links.length > 1 ? i + 1 : ""}
                  <span className="block text-base font-normal text-muted">
                    с {new Date(l.created_at).toLocaleDateString("ru-RU")}
                  </span>
                </span>
                <button
                  aria-label="Отключить Алису"
                  onClick={() => remove(l.alice_id)}
                  className="grid h-12 w-12 place-items-center rounded-full bg-sos-soft text-sos hover:bg-red-200"
                >
                  <Trash2 size={24} />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}
