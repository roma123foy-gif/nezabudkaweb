"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import {
  BellRing,
  Flower2,
  HeartPulse,
  Mic,
  ShieldCheck,
  Users,
} from "lucide-react";
import { Splash } from "@/components/AuthGuard";
import { SetupNotice } from "@/components/SetupNotice";
import { Button } from "@/components/ui/button";
import { Breathe } from "@/components/ui/motion";
import { useStore } from "@/lib/store";
import { isConfigured } from "@/lib/supabase";
import { useRedirectIfAuthed } from "@/lib/useRedirectIfAuthed";

const FEATURES = [
  {
    icon: Mic,
    title: "Говорит и слушает",
    text: "Напомнит о лекарствах голосом и поймёт ответ «принял»",
  },
  {
    icon: HeartPulse,
    title: "Показатели",
    text: "Давление, пульс, сахар — с графиками для врача",
  },
  {
    icon: Users,
    title: "Близкие рядом",
    text: "Родственник и врач видят приёмы и SOS сразу",
  },
];

export default function Landing() {
  const ready = useStore((s) => s.ready);
  const redirecting = useRedirectIfAuthed();

  if (!isConfigured) return <SetupNotice />;
  if (!ready || redirecting) return <Splash />;

  return (
    <main className="flex min-h-screen flex-col px-5 pb-8 pt-10">
      <div className="relative overflow-hidden rounded-[32px] bg-gradient-to-br from-[#3B82F6] via-brand to-indigo-700 px-6 pb-8 pt-10 text-paper shadow-glow">
        <div className="pointer-events-none absolute -right-10 -top-10 h-44 w-44 rounded-full bg-white/10" />
        <div className="pointer-events-none absolute -bottom-12 -left-8 h-40 w-40 rounded-full bg-white/10" />
        <Breathe>
          <span className="grid h-20 w-20 place-items-center rounded-[26px] bg-paper/95 text-brand shadow-lg">
            <Flower2 size={46} />
          </span>
        </Breathe>
        <h1 className="mt-6 text-[44px] font-extrabold leading-[1.05]">
          НеЗабудка
        </h1>
        <p className="mt-3 text-xl leading-snug text-blue-50">
          Голосовой помощник, который напомнит о лекарствах и всегда позовёт
          помощь
        </p>
      </div>

      <div className="mt-6 space-y-3">
        {FEATURES.map((f, i) => {
          const Icon = f.icon;
          return (
            <motion.div
              key={f.title}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.15 + i * 0.1 }}
              className="flex items-center gap-4 rounded-3xl bg-paper/90 p-4 shadow-soft ring-1 ring-black/[0.04]"
            >
              <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-brand-soft text-brand">
                <Icon size={30} />
              </span>
              <span>
                <span className="block text-lg font-bold leading-tight">
                  {f.title}
                </span>
                <span className="block text-base text-muted">{f.text}</span>
              </span>
            </motion.div>
          );
        })}
      </div>

      <div className="mt-auto space-y-3 pt-8">
        <Link href="/register" className="block">
          <Button size="xl" className="w-full">
            <BellRing size={30} />
            Создать аккаунт
          </Button>
        </Link>
        <Link href="/login" className="block">
          <Button size="lg" variant="outline" className="w-full">
            Войти
          </Button>
        </Link>
        <p className="flex items-center justify-center gap-2 pt-2 text-center text-base text-muted">
          <ShieldCheck size={24} className="shrink-0" />
          Данные защищены и видны только вашим близким
        </p>
      </div>
    </main>
  );
}
