"use client";

import { Loader2, Siren } from "lucide-react";
import { useUI } from "@/lib/ui";
import { Button } from "../ui/button";
import { Modal } from "../ui/modal";

export function SosModal() {
  const open = useUI((s) => s.sosOpen);
  const close = useUI((s) => s.closeSos);
  const status = useUI((s) => s.sosStatus);
  const bad = status === "failed" || status === "alone";
  return (
    <Modal open={open} onClose={close}>
      <div className="flex flex-col items-center gap-5 pb-2 text-center">
        <div className="relative grid h-40 w-40 place-items-center">
          <span
            aria-hidden
            className="sos-ring absolute inset-2 rounded-full bg-sos/30"
          />
          <span
            aria-hidden
            className="sos-ring absolute inset-2 rounded-full bg-sos/30"
            style={{ animationDelay: "1s" }}
          />
          <div className="relative grid h-28 w-28 place-items-center rounded-full bg-sos text-paper shadow-lg shadow-red-600/40">
            {status === "sending" ? (
              <Loader2 size={56} className="animate-spin" />
            ) : (
              <Siren size={56} />
            )}
          </div>
        </div>

        {status === "sending" && (
          <>
            <h2 className="text-[32px] font-bold leading-tight">
              Отправляю сигнал…
            </h2>
            <p className="text-xl text-muted">
              Если опасно для жизни, не ждите: позвоните 112.
            </p>
          </>
        )}
        {status === "sent" && (
          <>
            <h2 className="text-[32px] font-bold leading-tight">
              Вызов помощи отправлен
            </h2>
            <p className="text-2xl font-semibold">Близкие уведомлены</p>
            <p className="text-xl text-muted">
              Оставайтесь на месте. Если станет хуже, позвоните 112.
            </p>
          </>
        )}
        {status === "alone" && (
          <>
            <h2 className="text-[32px] font-bold leading-tight text-sos">
              Сигнал записан, но его некому передать
            </h2>
            <p className="text-2xl font-semibold">
              К вам пока не подключены близкие или врач
            </p>
            <p className="text-xl text-muted">
              Если опасно для жизни, позвоните 112 или 103.
            </p>
          </>
        )}
        {status === "failed" && (
          <>
            <h2 className="text-[32px] font-bold leading-tight text-sos">
              Сигнал не отправился
            </h2>
            <p className="text-2xl font-semibold">Нет связи. Позвоните 112</p>
          </>
        )}

        <a
          href="tel:112"
          className={
            bad || status === "sending"
              ? "inline-flex h-16 w-full items-center justify-center rounded-full bg-sos text-2xl font-bold text-paper shadow-lg"
              : "inline-flex h-14 w-full items-center justify-center rounded-full border-2 border-sos text-xl font-bold text-sos"
          }
        >
          Позвонить 112
        </a>
        <Button size="lg" variant="outline" className="w-full" onClick={close}>
          Закрыть
        </Button>
      </div>
    </Modal>
  );
}
