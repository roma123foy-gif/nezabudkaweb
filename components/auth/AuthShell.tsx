"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronLeft, Flower2 } from "lucide-react";
import { motion } from "framer-motion";
import { signOut } from "@/lib/auth";
import { useStore } from "@/lib/store";

export function AuthShell({
  title,
  subtitle,
  children,
  back = true,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  back?: boolean;
}) {
  const authError = useStore((s) => s.authError);
  return (
    <main className="flex min-h-screen flex-col px-5 pb-10 pt-6">
      <div className="flex items-center justify-between">
        {back ? (
          <Link
            href="/"
            className="grid h-12 w-12 place-items-center rounded-full bg-paper/90 shadow-soft"
            aria-label="Назад"
          >
            <ChevronLeft size={28} />
          </Link>
        ) : (
          <span />
        )}
        <span className="flex items-center gap-2 text-xl font-bold">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-[#3B82F6] to-brand text-paper">
            <Flower2 size={24} />
          </span>
          НеЗабудка
        </span>
        <span className="w-12" />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45 }}
        className="mt-8 flex-1"
      >
        <h1 className="text-[34px] font-extrabold leading-tight">{title}</h1>
        {subtitle && <p className="mt-2 text-lg text-muted">{subtitle}</p>}
        {authError && (
          <div
            role="alert"
            className="mt-4 space-y-3 rounded-2xl bg-sos-soft p-4 text-red-900"
          >
            <p className="text-lg font-bold">
              Вход выполнен, но данные не загрузились
            </p>
            <p className="break-words text-base">{authError}</p>
            <button
              onClick={() => void signOut()}
              className="h-12 rounded-full bg-sos px-6 text-base font-semibold text-paper"
            >
              Выйти и попробовать снова
            </button>
          </div>
        )}
        <div className="mt-6">{children}</div>
      </motion.div>
    </main>
  );
}
