"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { Dumbbell, HeartPulse, Pill, Stethoscope } from "lucide-react";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/patient/meds", label: "Лекарства", icon: Pill },
  { href: "/patient/vitals", label: "Показатели", icon: HeartPulse },
  { href: "/patient/doctor", label: "Врач", icon: Stethoscope },
  { href: "/patient/exercises", label: "Гимнастика", icon: Dumbbell },
];

export function BottomNav() {
  const path = usePathname();
  return (
    <nav
      aria-label="Разделы"
      className="fixed bottom-[calc(max(0.375rem,env(safe-area-inset-bottom)_-_1.25rem)_+_var(--native-gap,0px))] left-1/2 z-40 w-[calc(100%-1.5rem)] max-w-[25rem] -translate-x-1/2 rounded-[30px] border border-white/70 bg-paper p-2 shadow-[0_14px_44px_rgba(31,41,55,0.2)]"
    >
      <ul className="grid grid-cols-[repeat(4,minmax(0,1fr))] gap-1">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = path.startsWith(t.href);
          return (
            <li key={t.href} className="min-w-0">
              <Link
                href={t.href}
                className={cn(
                  "relative flex flex-col items-center gap-1 rounded-[22px] px-0.5 py-2.5 text-[clamp(11px,3.3vw,13px)] leading-tight font-semibold transition-colors duration-200 active:scale-95",
                  active ? "text-paper" : "text-ink hover:bg-cream",
                )}
              >
                {active && (
                  <motion.span
                    layoutId="nav-pill"
                    className="absolute inset-0 rounded-[22px] bg-brand shadow-md shadow-blue-600/30"
                    transition={{ type: "spring", stiffness: 420, damping: 34 }}
                  />
                )}
                <Icon size={30} className="relative shrink-0" />
                <span className="relative max-w-full truncate">{t.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
