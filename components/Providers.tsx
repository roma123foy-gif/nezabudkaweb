"use client";

import { useEffect, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { isConfigured } from "@/lib/supabase";
import { useStore } from "@/lib/store";
import { useUI } from "@/lib/ui";
import { cn } from "@/lib/utils";
import { Splash } from "./AuthGuard";
import { ScrollTop } from "./ScrollTop";
import { isNative, registerPush } from "@/lib/native";
import { OfflineBanner } from "./OfflineBanner";

function Toast() {
  const toast = useUI((s) => s.toast);
  const hide = useUI((s) => s.hideToast);
  return (
    <div className="pointer-events-none fixed inset-x-0 top-4 z-[60] flex justify-center px-4">
      <AnimatePresence>
        {toast && (
          <motion.button
            key={toast.id}
            onClick={hide}
            initial={{ opacity: 0, y: -24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -24 }}
            className={cn(
              "pointer-events-auto max-w-md rounded-2xl px-6 py-4 text-left text-lg font-semibold shadow-xl",
              toast.tone === "ok" && "bg-ok text-paper",
              toast.tone === "error" && "bg-sos text-paper",
              toast.tone === "info" && "bg-ink text-cream",
            )}
          >
            {toast.text}
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  );
}

/** Размер текста из настроек: меняем базовый шрифт, весь интерфейс в rem масштабируется */
function EnterOnce() {
  useEffect(() => {
    const t = setTimeout(() => document.documentElement.classList.add("entered"), 1800);
    return () => clearTimeout(t);
  }, []);
  return null;
}

function FontScale() {
  const scale = useStore((s) => s.settings.fontScale) ?? 100;
  useEffect(() => {
    document.documentElement.style.fontSize = `${(16 * scale) / 100}px`;
  }, [scale]);
  return null;
}

/** Родственник и врач в приложении для телефона получают push о SOS и пропусках */
function PushRegistrar() {
  const profile = useStore((s) => s.profile);
  const showToast = useUI((s) => s.showToast);
  const id = profile?.id;
  const role = profile?.role;
  useEffect(() => {
    if (!isNative() || !id || role === "patient") return;
    void registerPush((title, body) =>
      showToast(`${title}${body ? `: ${body}` : ""}`, "error"),
    );
  }, [id, role, showToast]);
  return null;
}

/** Запускает проверку входа и рендерит приложение после монтирования */
export function Providers({ children }: { children: ReactNode }) {
  const [mounted, setMounted] = useState(false);
  const init = useStore((s) => s.init);

  useEffect(() => {
    setMounted(true);
    if (isNative()) document.documentElement.classList.add("native");
    if (isConfigured) init();
    // Сервис-воркер доступен только по https и на localhost — браузер сам это проверяет
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }
  }, [init]);

  if (!mounted) return <Splash />;
  return (
    <>
      <ScrollTop />
      <PushRegistrar />
      <OfflineBanner />
      <FontScale />
      <EnterOnce />
      {children}
      <Toast />
    </>
  );
}
