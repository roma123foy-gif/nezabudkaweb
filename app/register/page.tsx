"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { MailCheck, Stethoscope, User, UserPlus, Users } from "lucide-react";
import { AuthShell } from "@/components/auth/AuthShell";
import { Field } from "@/components/auth/Field";
import { Splash } from "@/components/AuthGuard";
import { SetupNotice } from "@/components/SetupNotice";
import { Button } from "@/components/ui/button";
import { signUp } from "@/lib/auth";
import { useStore } from "@/lib/store";
import { isConfigured } from "@/lib/supabase";
import type { Role } from "@/lib/types";
import { useRedirectIfAuthed } from "@/lib/useRedirectIfAuthed";
import { cn } from "@/lib/utils";

const ROLES: { role: Role; title: string; hint: string; icon: typeof User }[] =
  [
    {
      role: "patient",
      title: "Пациент",
      hint: "Мне нужны напоминания",
      icon: User,
    },
    {
      role: "relative",
      title: "Родственник",
      hint: "Слежу за близким",
      icon: Users,
    },
    {
      role: "doctor",
      title: "Врач",
      hint: "Веду пациентов",
      icon: Stethoscope,
    },
  ];

/** «иван  петров» → «Иван Петров»; дефисные части тоже с большой буквы */
function properName(v: string) {
  return v
    .trim()
    .split(/\s+/)
    .map((w) =>
      w
        .split("-")
        .map((x) => (x ? x[0].toUpperCase() + x.slice(1).toLowerCase() : x))
        .join("-"),
    )
    .join(" ");
}

export default function RegisterPage() {
  const ready = useStore((s) => s.ready);
  const redirecting = useRedirectIfAuthed();

  const [role, setRole] = useState<Role>("patient");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [birthYear, setBirthYear] = useState("");
  const [condition, setCondition] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [agree, setAgree] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmMail, setConfirmMail] = useState(false);

  if (!isConfigured) return <SetupNotice />;
  if (!ready || redirecting) return <Splash />;

  if (confirmMail) {
    return (
      <AuthShell title="Проверьте почту" back={false}>
        <div className="space-y-4 rounded-3xl bg-ok-soft p-6 text-green-900">
          <MailCheck size={44} />
          <p className="text-xl font-bold">Мы отправили письмо на {email}</p>
          <p className="text-lg">
            Нажмите на ссылку в письме, затем войдите в аккаунт.
          </p>
          <Link
            href="/login"
            className="block text-lg font-semibold text-brand"
          >
            Перейти ко входу
          </Link>
        </div>
      </AuthShell>
    );
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (fullName.trim().split(/\s+/).filter(Boolean).length < 2)
      return setError("Введите Имя и Фамилию через пробел");
    if (!/^\S+@\S+\.\S+$/.test(email.trim()))
      return setError("Проверьте адрес почты");
    if (password.length < 6) return setError("Пароль — не короче 6 символов");
    if (role === "patient" && birthYear) {
      const y = Number(birthYear);
      if (!(y >= 1900 && y <= new Date().getFullYear()))
        return setError("Проверьте год рождения");
    }
    if (!agree) return setError("Подтвердите согласие на обработку данных");
    setBusy(true);
    try {
      const needsConfirm = await signUp({
        role,
        fullName: properName(fullName),
        email,
        password,
        birthYear: role === "patient" ? birthYear : undefined,
        condition: role === "patient" ? condition : undefined,
        inviteCode: role !== "patient" ? inviteCode : undefined,
      });
      if (needsConfirm) setConfirmMail(true);
      // иначе useRedirectIfAuthed откроет экран роли, когда загрузится профиль
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Не удалось зарегистрироваться",
      );
      setBusy(false);
    }
  }

  return (
    <AuthShell title="Создать аккаунт" subtitle="Это займёт минуту">
      <form onSubmit={submit} className="space-y-5">
        <div>
          <span className="mb-2 block text-base font-semibold">Кто вы?</span>
          <div className="grid grid-cols-3 gap-2" role="radiogroup">
            {ROLES.map((r) => {
              const Icon = r.icon;
              const active = role === r.role;
              return (
                <button
                  key={r.role}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setRole(r.role)}
                  className={cn(
                    "flex flex-col items-center gap-2 rounded-3xl border-2 px-2 py-4 text-center transition",
                    active
                      ? "border-brand bg-brand-soft text-brand shadow-md"
                      : "border-transparent bg-paper text-ink shadow-soft",
                  )}
                >
                  <Icon size={32} />
                  <span className="text-base font-bold leading-tight">
                    {r.title}
                  </span>
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-base text-muted">
            {ROLES.find((r) => r.role === role)?.hint}
          </p>
        </div>

        <Field
          label="Имя и Фамилия"
          autoComplete="name"
          value={fullName}
          autoCapitalize="words"
          onChange={(e) => setFullName(e.target.value)}
          onBlur={() => setFullName((v) => properName(v))}
          placeholder="Иван Петров"
        />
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
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          hint="Не короче 6 символов"
        />

        {role === "patient" && (
          <>
            <Field
              label="Год рождения"
              inputMode="numeric"
              maxLength={4}
              value={birthYear}
              onChange={(e) => setBirthYear(e.target.value.replace(/\D/g, ""))}
              placeholder="1947"
            />
            <Field
              label="Диагнозы (по желанию)"
              value={condition}
              onChange={(e) => setCondition(e.target.value)}
              placeholder="Например, гипертония"
            />
          </>
        )}

        {role !== "patient" && (
          <Field
            label="Код пациента (по желанию)"
            autoCapitalize="characters"
            value={inviteCode}
            onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
            placeholder="ABCD-EFGH"
            hint="Пациент увидит свой код у себя на главном экране. Можно ввести позже."
          />
        )}

        <label className="flex cursor-pointer items-start gap-3 text-base leading-snug">
          <input
            type="checkbox"
            checked={agree}
            onChange={(e) => setAgree(e.target.checked)}
            className="mt-0.5 h-7 w-7 shrink-0 accent-[#2563EB]"
          />
          <span>
            Согласен на обработку персональных и медицинских данных для работы
            приложения
          </span>
        </label>

        {error && (
          <p
            role="alert"
            className="rounded-2xl bg-sos-soft px-4 py-3 text-base font-semibold text-red-800"
          >
            {error}
          </p>
        )}

        <Button type="submit" size="lg" className="w-full" disabled={busy}>
          <UserPlus size={28} />
          {busy ? "Создаём…" : "Зарегистрироваться"}
        </Button>
        <p className="text-center text-lg text-muted">
          Уже есть аккаунт?{" "}
          <Link href="/login" className="font-semibold text-brand">
            Войти
          </Link>
        </p>
      </form>
    </AuthShell>
  );
}
