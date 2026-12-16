"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CircleHelp, Flower2, LogOut, Settings } from "lucide-react";
import { useStore } from "@/lib/store";
import { HelpModal } from "./HelpModal";
import { signOut } from "@/lib/auth";
import { Button } from "./ui/button";
import { Modal } from "./ui/modal";
import { Breathe } from "./ui/motion";

export function Header({ home }: { home: string }) {
  const router = useRouter();
  const [confirm, setConfirm] = useState(false);
  const [help, setHelp] = useState(false);
  const role = useStore((s) => s.profile?.role);

  return (
    <header className="flex items-center justify-between gap-2 px-4 pb-2 pt-5 sm:px-5">
      <Link
        href={home}
        className="flex min-w-0 items-center gap-2"
        aria-label="На главный экран"
      >
        <Breathe>
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-brand text-paper shadow-lg shadow-blue-600/25">
            <Flower2 size={26} />
          </span>
        </Breathe>
        <span className="truncate text-[clamp(18px,5.6vw,24px)] font-bold">НеЗабудка</span>
      </Link>
      <div className="flex shrink-0 items-center gap-2">
        <Link
          href="/settings"
          aria-label="Настройки"
          className="grid h-11 w-11 place-items-center rounded-full border border-line bg-paper text-brand shadow-sm hover:bg-cream"
        >
          <Settings size={26} />
        </Link>
        <button
          aria-label="Инструкция"
          onClick={() => setHelp(true)}
          className="grid h-11 w-11 place-items-center rounded-full border border-line bg-paper text-brand shadow-sm hover:bg-cream"
        >
          <CircleHelp size={26} />
        </button>
        <button
          aria-label="Выйти"
          onClick={() => setConfirm(true)}
          className="grid h-11 w-11 place-items-center rounded-full border border-line bg-paper text-ink shadow-sm hover:bg-cream"
        >
          <LogOut size={24} />
        </button>
      </div>
      <HelpModal open={help} onClose={() => setHelp(false)} role={role} />

      <Modal
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Выйти из приложения?"
      >
        <p className="mb-5 text-xl text-muted">
          Ваши данные сохранятся. Войти снова можно по почте и паролю.
        </p>
        <div className="space-y-3">
          <Button
            size="lg"
            variant="outline"
            className="w-full"
            onClick={() => setConfirm(false)}
          >
            Остаться
          </Button>
          <Button
            size="lg"
            variant="danger"
            className="w-full"
            onClick={() => {
              setConfirm(false);
              void signOut().then(() => router.replace("/"));
            }}
          >
            <LogOut size={28} />
            Выйти
          </Button>
        </div>
      </Modal>
    </header>
  );
}
