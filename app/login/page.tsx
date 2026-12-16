"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { LogIn } from "lucide-react";
import { AuthShell } from "@/components/auth/AuthShell";
import { Field } from "@/components/auth/Field";
import { Splash } from "@/components/AuthGuard";
import { SetupNotice } from "@/components/SetupNotice";
import { Button } from "@/components/ui/button";
import { signIn } from "@/lib/auth";
import { useStore } from "@/lib/store";
import { isConfigured } from "@/lib/supabase";
import { useRedirectIfAuthed } from "@/lib/useRedirectIfAuthed";

export default function LoginPage() {
  const ready = useStore((s) => s.ready);
  const redirecting = useRedirectIfAuthed();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const authError = useStore((s) => s.authError);

  useEffect(() => {
    if (authError) setBusy(false);
  }, [authError]);

  if (!isConfigured) return <SetupNotice />;
  if (!ready || redirecting) return <Splash />;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (!email.trim() || !password) return setError("Введите почту и пароль");
    setBusy(true);
    try {
      await signIn(email, password);
      // дальше переход выполнит useRedirectIfAuthed, когда загрузится профиль;
      // если за 15 секунд ничего не открылось — снимаем «Входим…»
      setTimeout(() => setBusy(false), 15000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось войти");
      setBusy(false);
    }
  }

  return (
    <AuthShell
      title="С возвращением"
      subtitle="Войдите, чтобы увидеть напоминания и данные близких"
    >
      <form onSubmit={submit} className="space-y-4">
        <Field
          label="Электронная почта"
          type="email"
          autoComplete="email"
          inputMode="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="name@mail.ru"
        />
        <Field
          label="Пароль"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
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
          <LogIn size={28} />
          {busy ? "Входим…" : "Войти"}
        </Button>
        <div className="flex flex-col items-center gap-3 pt-2 text-lg">
          <Link href="/reset" className="font-semibold text-brand">
            Забыли пароль?
          </Link>
          <span className="text-muted">
            Нет аккаунта?{" "}
            <Link href="/register" className="font-semibold text-brand">
              Зарегистрироваться
            </Link>
          </span>
        </div>
      </form>
    </AuthShell>
  );
}
