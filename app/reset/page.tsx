"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { KeyRound, MailCheck } from "lucide-react";
import { AuthShell } from "@/components/auth/AuthShell";
import { Field } from "@/components/auth/Field";
import { SetupNotice } from "@/components/SetupNotice";
import { Button } from "@/components/ui/button";
import { requestPasswordReset, setNewPassword } from "@/lib/auth";
import { useStore } from "@/lib/store";
import { isConfigured } from "@/lib/supabase";
import { useRouter } from "next/navigation";

export default function ResetPage() {
  const recovery = useStore((s) => s.recovery);
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (!isConfigured) return <SetupNotice />;

  async function sendLink(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (!email.trim()) return setError("Введите почту");
    setBusy(true);
    try {
      await requestPasswordReset(email);
      setSent(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Не удалось отправить письмо",
      );
    }
    setBusy(false);
  }

  async function savePassword(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (password.length < 6) return setError("Пароль — не короче 6 символов");
    setBusy(true);
    try {
      await setNewPassword(password);
      useStore.setState({ recovery: false });
      router.replace("/");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Не удалось сменить пароль",
      );
      setBusy(false);
    }
  }

  if (recovery) {
    return (
      <AuthShell
        title="Новый пароль"
        subtitle="Придумайте пароль, который легко запомнить"
        back={false}
      >
        <form onSubmit={savePassword} className="space-y-4">
          <Field
            label="Новый пароль"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            hint="Не короче 6 символов"
          />
          {error && (
            <p
              role="alert"
              className="rounded-2xl bg-sos-soft px-4 py-3 text-base font-semibold text-red-800"
            >
              {error}
            </p>
          )}
          <Button type="submit" size="lg" className="w-full" disabled={busy}>
            <KeyRound size={28} />
            Сохранить пароль
          </Button>
        </form>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Забыли пароль?"
      subtitle="Пришлём на почту ссылку для создания нового"
    >
      {sent ? (
        <div className="space-y-4 rounded-3xl bg-ok-soft p-6 text-green-900">
          <MailCheck size={40} />
          <p className="text-xl font-bold">Письмо отправлено</p>
          <p className="text-lg">
            Откройте его на этом устройстве и нажмите на ссылку.
          </p>
          <Link
            href="/login"
            className="block text-lg font-semibold text-brand"
          >
            Вернуться ко входу
          </Link>
        </div>
      ) : (
        <form onSubmit={sendLink} className="space-y-4">
          <Field
            label="Электронная почта"
            type="email"
            autoComplete="email"
            inputMode="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          {error && (
            <p
              role="alert"
              className="rounded-2xl bg-sos-soft px-4 py-3 text-base font-semibold text-red-800"
            >
              {error}
            </p>
          )}
          <Button type="submit" size="lg" className="w-full" disabled={busy}>
            {busy ? "Отправляем…" : "Отправить ссылку"}
          </Button>
        </form>
      )}
    </AuthShell>
  );
}
