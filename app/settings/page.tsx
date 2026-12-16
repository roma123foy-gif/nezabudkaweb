"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, BellRing, Repeat, Siren, Pill } from "lucide-react";
import { AuthGuard } from "@/components/AuthGuard";
import { Header } from "@/components/Header";
import { VoiceSettingsCard } from "@/components/patient/VoiceSettingsCard";
import { Card } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import {
  isNative,
  loadPushPrefs,
  loadMuted,
  setMuted,
  savePushPrefs,
  type PushPrefs,
} from "@/lib/native";
import { useStore } from "@/lib/store";
import { useUI } from "@/lib/ui";

const ROLE_TITLE = {
  patient: "Пациент",
  relative: "Родственник",
  doctor: "Врач",
} as const;

const HOME = {
  patient: "/patient",
  relative: "/relative",
  doctor: "/doctor",
} as const;

function Row({
  icon,
  title,
  hint,
  children,
}: {
  icon: ReactNode;
  title: string;
  hint: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-center gap-3">
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-brand-soft text-brand">
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-lg font-bold leading-tight">{title}</p>
        <p className="text-[15px] leading-snug text-muted">{hint}</p>
      </div>
      {children}
    </div>
  );
}

function FontSizeCard() {
  const scale = useStore((s) => s.settings.fontScale) ?? 100;
  const setSettings = useStore((s) => s.setSettings);
  const opts: { v: 100 | 112 | 125; t: string; px: string }[] = [
    { v: 100, t: "Обычный", px: "text-base" },
    { v: 112, t: "Крупный", px: "text-lg" },
    { v: 125, t: "Очень крупный", px: "text-xl" },
  ];
  return (
    <Card className="space-y-4 p-5">
      <p className="text-xl font-bold">Размер текста</p>
      <div className="grid grid-cols-3 gap-2">
        {opts.map((o) => (
          <button
            key={o.v}
            onClick={() => setSettings({ fontScale: o.v })}
            aria-pressed={scale === o.v}
            className={`min-h-[56px] rounded-2xl border-2 px-1 font-semibold ${o.px} ${
              scale === o.v ? "border-ink bg-ink text-cream" : "border-ink/20 bg-paper"
            }`}
          >
            {o.t}
          </button>
        ))}
      </div>
    </Card>
  );
}

function PatientSettings() {
  const repeat = useStore((s) => s.settings.repeatReminders);
  const setSettings = useStore((s) => s.setSettings);
  return (
    <>
      <VoiceSettingsCard />
      <Card className="space-y-5 p-5">
        <Row
          icon={<Repeat size={26} />}
          title="Повторять напоминание"
          hint={
            repeat
              ? "Напомню ещё 2 раза с интервалом 5 минут"
              : "Напомню один раз, потом отмечу пропуск"
          }
        >
          <Switch
            on={repeat}
            onChange={(v) => setSettings({ repeatReminders: v })}
            label="Повторять напоминание"
          />
        </Row>
        <p className="text-base text-muted">
          Если вы не ответили, близкие получат сигнал о пропущенном приёме.
        </p>
      </Card>
    </>
  );
}

function ViewerSettings() {
  const showToast = useUI((s) => s.showToast);
  const [prefs, setPrefs] = useState<PushPrefs | null>(null);
  const patients = useStore((s) => s.patients);
  const [muted, setMutedList] = useState<string[]>([]);

  useEffect(() => {
    void loadMuted().then(setMutedList);
    loadPushPrefs()
      .then(setPrefs)
      .catch(() => setPrefs({ sos: true, miss: true }));
  }, []);

  async function change(next: PushPrefs) {
    const prev = prefs;
    setPrefs(next);
    const ok = await savePushPrefs(next);
    if (!ok) {
      setPrefs(prev);
      showToast("Не удалось сохранить настройку", "error");
    }
  }

  return (
    <Card className="space-y-5 p-5">
      <p className="text-2xl font-bold">Push-уведомления</p>
      <Row
        icon={<Siren size={26} />}
        title="SOS"
        hint="Когда пациент нажал кнопку SOS"
      >
        <Switch
          on={prefs?.sos ?? true}
          onChange={(v) => prefs && change({ ...prefs, sos: v })}
          label="Push о SOS"
        />
      </Row>
      <Row
        icon={<Pill size={26} />}
        title="Пропуски лекарств"
        hint="Когда пациент пропустил приём"
      >
        <Switch
          on={prefs?.miss ?? true}
          onChange={(v) => prefs && change({ ...prefs, miss: v })}
          label="Push о пропусках"
        />
      </Row>
      {patients.length > 0 && (
        <div className="space-y-4 border-t border-line pt-5">
          <p className="text-xl font-bold">По пациентам</p>
          {patients.map((pt) => (
            <Row
              key={pt.id}
              icon={<BellRing size={26} />}
              title={pt.fullName}
              hint={muted.includes(pt.id) ? "Push отключены" : "Push приходят"}
            >
              <Switch
                on={!muted.includes(pt.id)}
                onChange={async (v) => {
                  const prev = muted;
                  setMutedList(v ? muted.filter((x) => x !== pt.id) : [...muted, pt.id]);
                  if (!(await setMuted(pt.id, !v))) {
                    setMutedList(prev);
                    showToast("Не удалось сохранить настройку", "error");
                  }
                }}
                label={`Push по пациенту ${pt.fullName}`}
              />
            </Row>
          ))}
        </div>
      )}
      <p className="text-base text-muted">
        {isNative()
          ? "Сигналы приходят на этот телефон, даже когда приложение закрыто."
          : "Push-уведомления работают в приложении для телефона. На сайте сигналы видны в ленте событий."}
      </p>
    </Card>
  );
}

function Content() {
  const profile = useStore((s) => s.profile);
  const email = useStore((s) => s.email);
  if (!profile) return null;
  const back = HOME[profile.role];
  return (
    <div className="min-h-screen pb-10 text-[20px]">
      <Header home={back} />
      <main className="space-y-5 px-5 pt-3">
        <div className="flex items-center gap-3">
          <Link
            href={back}
            aria-label="Назад"
            className="grid h-12 w-12 place-items-center rounded-full border border-line bg-paper text-brand shadow-sm"
          >
            <ArrowLeft size={26} />
          </Link>
          <h1 className="text-3xl font-bold">Настройки</h1>
        </div>

        <Card className="space-y-1 p-5">
          <div className="flex items-center gap-3">
            <BellRing className="text-brand" size={26} />
            <p className="text-2xl font-bold">{profile.fullName}</p>
          </div>
          <p className="text-lg text-muted">{ROLE_TITLE[profile.role]}</p>
          {email && <p className="break-all text-lg text-muted">{email}</p>}
        </Card>

        <FontSizeCard />

        {profile.role === "patient" ? <PatientSettings /> : <ViewerSettings />}
      </main>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <AuthGuard>
      <Content />
    </AuthGuard>
  );
}
