"use client";

import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Mic, Square } from "lucide-react";
import { handleFreeSpeech } from "@/lib/freeVoice";
import { recognitionSupported, startListening } from "@/lib/voice";
import { useUI } from "@/lib/ui";
import { Button } from "../ui/button";

export function VoiceButton({ hint }: { hint?: string }) {
  const showToast = useUI((s) => s.showToast);
  const setBusy = useUI((s) => s.setBusy);
  const [listening, setListening] = useState(false);
  const [heard, setHeard] = useState("");
  const [reply, setReply] = useState("");
  const stopRef = useRef<(() => void) | null>(null);

  useEffect(
    () => () => {
      stopRef.current?.();
      setBusy(false);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  function onClick() {
    if (!recognitionSupported()) {
      showToast("Голосовые функции недоступны, используйте кнопки", "error");
      return;
    }
    if (listening) {
      stopRef.current?.();
      return;
    }
    setHeard("");
    setReply("");
    stopRef.current = startListening({
      onStart: () => {
        setListening(true);
        setBusy(true);
      },
      onResult: (text) => {
        setHeard(text);
        void handleFreeSpeech(text).then(setReply);
      },
      onEnd: () => {
        setListening(false);
        setBusy(false);
      },
      onError: (msg) => showToast(msg, "error"),
    });
  }

  return (
    <div className="space-y-3">
      <Button
        size="xl"
        variant={listening ? "danger" : "primary"}
        className="w-full"
        onClick={onClick}
        aria-pressed={listening}
      >
        {listening ? (
          <>
            <motion.span
              animate={{ scale: [1, 1.3, 1] }}
              transition={{ duration: 1, repeat: Infinity }}
              className="inline-flex"
            >
              <Square size={32} />
            </motion.span>
            Слушаю… нажмите, чтобы остановить
          </>
        ) : (
          <>
            <Mic size={32} />
            Спросить голосом
          </>
        )}
      </Button>
      {hint && !heard && (
        <p className="px-2 text-center text-lg text-muted">{hint}</p>
      )}
      {heard && (
        <div className="rounded-2xl border border-line bg-paper p-4 shadow-md">
          <p className="text-lg text-muted">Вы сказали:</p>
          <p className="text-xl font-semibold">«{heard}»</p>
          {reply && <p className="mt-3 text-xl text-brand">{reply}</p>}
        </div>
      )}
    </div>
  );
}
