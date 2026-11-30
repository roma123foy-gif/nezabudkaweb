import { DatabaseZap } from "lucide-react";

/** Показывается, пока на хостинге не заданы ключи Supabase */
export function SetupNotice() {
  return (
    <main className="flex min-h-screen flex-col justify-center gap-5 px-6 py-10">
      <span className="grid h-16 w-16 place-items-center rounded-2xl bg-warn-soft text-warn">
        <DatabaseZap size={36} />
      </span>
      <h1 className="text-3xl font-extrabold leading-tight">
        Нужно подключить базу данных
      </h1>
      <p className="text-lg text-muted">
        Приложение ещё не знает адрес Supabase. Добавьте в настройках хостинга
        (Vercel → Settings → Environment Variables) две переменные и
        пересоберите проект:
      </p>
      <pre className="overflow-x-auto rounded-2xl bg-ink p-4 text-sm text-cream">
        {`NEXT_PUBLIC_SUPABASE_URL\nNEXT_PUBLIC_SUPABASE_ANON_KEY`}
      </pre>
      <p className="text-lg text-muted">
        Значения — в Supabase: Project Settings → API. Схему базы возьмите из
        файла <b>supabase/schema.sql</b> (SQL Editor → Run).
      </p>
    </main>
  );
}
