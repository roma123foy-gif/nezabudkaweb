"use client";

import { useEffect } from "react";
import { WifiOff } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useStore } from "@/lib/store";

/** Полоса «нет связи» и возврат к свежим данным, когда интернет появился */
export function OfflineBanner() {
  const offline = useStore((s) => s.offline);
  const cachedAt = useStore((s) => s.cachedAt);
  const pending = useStore((s) => s.pendingCount);

  useEffect(() => {
    const back = () => {
      const st = useStore.getState();
      if (!st.offline) {
        void st.flushQueue();
        return;
      }
      void supabase.auth
        .getSession()
        .then(({ data }) => useStore.getState().bootstrap(data.session))
        .then(() => useStore.getState().flushQueue());
    };
    window.addEventListener("online", back);
    // вдруг очередь осталась с прошлого раза, а связь уже есть
    const t = setTimeout(() => {
      if (navigator.onLine) void useStore.getState().flushQueue();
    }, 4000);
    return () => {
      window.removeEventListener("online", back);
      clearTimeout(t);
    };
  }, []);

  if (!offline) return null;
  const when = cachedAt
    ? new Date(cachedAt).toLocaleString("ru-RU", {
        day: "numeric",
        month: "long",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "";
  return (
    <div
      role="status"
      style={{ background: "#FEF3C7", color: "#78350F" }}
      className="fixed inset-x-0 top-0 z-[60] flex items-center justify-center gap-2 px-4 py-2 text-center text-base font-semibold"
    >
      <WifiOff size={20} className="shrink-0" />
      <span>
        Нет связи. Показаны сохранённые записи{when ? ` от ${when}` : ""}.
        {pending > 0
          ? ` Отметок ждёт отправки: ${pending}, уйдут сами.`
          : " Изменения станут доступны, когда появится интернет."}
      </span>
    </div>
  );
}
