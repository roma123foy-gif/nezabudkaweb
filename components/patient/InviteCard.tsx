"use client";

import { useState } from "react";
import {
  Check,
  Copy,
  KeyRound,
  RefreshCw,
  Trash2,
  UserCheck,
} from "lucide-react";
import { useStore } from "@/lib/store";
import { useUI } from "@/lib/ui";
import { ROLE_LABEL } from "@/lib/auth";
import { Button } from "../ui/button";
import { Card } from "../ui/card";

const fmt = (c: string | null) => (c ? `${c.slice(0, 4)}-${c.slice(4)}` : "—");

/** Код для близких и список тех, кто наблюдает за пациентом */
export function InviteCard() {
  const profile = useStore((s) => s.profile);
  const viewers = useStore((s) => s.viewers);
  const regenerate = useStore((s) => s.regenerateCode);
  const unlink = useStore((s) => s.unlink);
  const showToast = useUI((s) => s.showToast);
  const [copied, setCopied] = useState(false);

  if (!profile) return null;
  const code = profile.inviteCode;

  async function copy() {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      /* копирование недоступно */
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <Card className="space-y-5 p-6">
      <div className="flex items-center gap-4">
        <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-ok-soft text-ok">
          <KeyRound size={32} />
        </span>
        <div>
          <p className="text-2xl font-bold leading-tight">
            Ваш код для близких
          </p>
          <p className="text-lg text-muted">Дайте его родственнику или врачу</p>
        </div>
      </div>

      <div className="rounded-3xl bg-cream px-4 py-5 text-center">
        <p className="font-display text-[44px] font-extrabold tracking-[0.12em] text-brand">
          {fmt(code)}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Button variant="soft" size="md" onClick={copy}>
          {copied ? <Check size={26} /> : <Copy size={26} />}
          {copied ? "Готово" : "Копировать"}
        </Button>
        <Button
          variant="outline"
          size="md"
          onClick={async () => {
            if (
              !window.confirm(
                "Создать новый код? Старый перестанет работать. Уже подключённые близкие останутся.",
              )
            )
              return;
            try {
              await regenerate();
              showToast("Новый код создан", "ok");
            } catch (e) {
              showToast(e instanceof Error ? e.message : "Не удалось", "error");
            }
          }}
        >
          <RefreshCw size={26} />
          Новый
        </Button>
      </div>

      <div>
        <p className="mb-3 text-xl font-bold">Кто за вами наблюдает</p>
        {viewers.length === 0 ? (
          <p className="text-lg text-muted">
            Пока никого. Родственник вводит код при регистрации.
          </p>
        ) : (
          <ul className="space-y-2">
            {viewers.map((v) => (
              <li
                key={v.id}
                className="flex items-center gap-3 rounded-2xl bg-cream px-4 py-3"
              >
                <UserCheck size={28} className="shrink-0 text-ok" />
                <span className="flex-1">
                  <span className="block text-lg font-semibold leading-tight">
                    {v.fullName}
                  </span>
                  <span className="block text-base text-muted">
                    {ROLE_LABEL[v.role]}
                  </span>
                </span>
                <button
                  aria-label={`Отключить ${v.fullName}`}
                  onClick={async () => {
                    if (
                      !window.confirm(
                        `Отключить ${v.fullName}? Доступ к вашим данным пропадёт.`,
                      )
                    )
                      return;
                    try {
                      await unlink(profile.id, v.id);
                      showToast("Доступ отозван");
                    } catch (e) {
                      showToast(
                        e instanceof Error ? e.message : "Не удалось",
                        "error",
                      );
                    }
                  }}
                  className="grid h-12 w-12 place-items-center rounded-full bg-sos-soft text-sos hover:bg-red-200"
                >
                  <Trash2 size={24} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}
