"use client";

import { Siren } from "lucide-react";
import { useUI } from "@/lib/ui";
import { Button } from "../ui/button";
import { Modal } from "../ui/modal";

export function SosModal() {
  const open = useUI((s) => s.sosOpen);
  const close = useUI((s) => s.closeSos);
  const failed = useUI((s) => s.sosFailed);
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
            <Siren size={56} />
          </div>
        </div>
        {failed ? (
          <>
            <h2 className="text-[32px] font-bold leading-tight text-sos">
              Сигнал не отправился
            </h2>
            <p className="text-2xl font-semibold">Нет связи. Позвоните 112</p>
            <a
              href="tel:112"
              className="inline-flex h-16 w-full items-center justify-center rounded-full bg-sos text-2xl font-bold text-paper shadow-lg"
            >
              Позвонить 112
            </a>
          </>
        ) : (
          <>
            <h2 className="text-[32px] font-bold leading-tight">
              Вызов помощи отправлен
            </h2>
            <p className="text-2xl font-semibold">Близкие уведомлены</p>
            <p className="text-xl text-muted">
              Оставайтесь на месте. Помощь скоро будет.
            </p>
          </>
        )}
        <Button size="lg" variant="outline" className="w-full" onClick={close}>
          Закрыть
        </Button>
      </div>
    </Modal>
  );
}
