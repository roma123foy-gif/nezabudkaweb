/* Голос: speechSynthesis (озвучка) и SpeechRecognition (распознавание), русский язык */

/* eslint-disable @typescript-eslint/no-explicit-any */

export function ttsSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

function getRecognitionCtor(): any {
  if (typeof window === "undefined") return null;
  const w = window as any;
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function recognitionSupported(): boolean {
  return getRecognitionCtor() !== null;
}

export function notificationsSupported(): boolean {
  return typeof window !== "undefined" && "Notification" in window;
}

function pickRussianVoice(): SpeechSynthesisVoice | undefined {
  const voices = window.speechSynthesis.getVoices();
  return (
    voices.find((v) => v.lang === "ru-RU") ||
    voices.find((v) => v.lang.toLowerCase().startsWith("ru"))
  );
}

export function isSpeaking(): boolean {
  return ttsSupported() && window.speechSynthesis.speaking;
}

export function stopSpeaking() {
  if (ttsSupported()) window.speechSynthesis.cancel();
}

/**
 * Озвучить текст медленно (rate = 0.9). Возвращает false, если озвучка недоступна.
 * onEnd вызывается, когда фраза договорена (не вызывается, если её прервала другая).
 */
export function speak(text: string, onEnd?: () => void): boolean {
  if (!ttsSupported()) return false;
  const synth = window.speechSynthesis;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "ru-RU";
  u.rate = 0.9;
  u.pitch = 1;
  const voice = pickRussianVoice();
  if (voice) u.voice = voice;
  u.onend = () => onEnd?.();
  u.onerror = (e) => {
    if (e.error !== "canceled" && e.error !== "interrupted") onEnd?.();
  };
  synth.speak(u);
  return true;
}

/** Браузеры разрешают озвучку только после касания. Вызывать из обработчика касания. */
export function unlockSpeech() {
  if (!ttsSupported()) return;
  const u = new SpeechSynthesisUtterance(" ");
  u.volume = 0;
  window.speechSynthesis.speak(u);
}

// Chrome подгружает голоса асинхронно — «прогреваем» список
if (typeof window !== "undefined" && "speechSynthesis" in window) {
  window.speechSynthesis.getVoices();
}

interface ListenHandlers {
  onStart?: () => void;
  onResult: (text: string) => void;
  onEnd?: () => void;
  onError?: (message: string) => void;
}

const ERRORS: Record<string, string> = {
  "not-allowed":
    "Нет доступа к микрофону. Разрешите его в настройках браузера.",
  "service-not-allowed":
    "Нет доступа к микрофону. Разрешите его в настройках браузера.",
  "no-speech": "Ничего не слышно. Нажмите кнопку и скажите ещё раз.",
  "audio-capture": "Микрофон не найден.",
  network: "Нет связи для распознавания речи. Используйте кнопки.",
};

let currentStop: (() => void) | null = null;

/** Запустить распознавание (одновременно активно только одно). Возвращает функцию остановки. */
export function startListening(h: ListenHandlers): () => void {
  const Ctor = getRecognitionCtor();
  if (!Ctor) {
    h.onError?.("Голосовые функции недоступны, используйте кнопки");
    return () => undefined;
  }
  currentStop?.(); // остановить предыдущее распознавание
  const rec = new Ctor();
  rec.lang = "ru-RU";
  rec.interimResults = false;
  rec.maxAlternatives = 1;
  rec.continuous = false;
  const stop = () => {
    try {
      rec.stop();
    } catch {
      /* уже остановлено */
    }
  };
  rec.onstart = () => h.onStart?.();
  rec.onresult = (e: any) => {
    const text = e.results?.[0]?.[0]?.transcript;
    if (text) h.onResult(String(text));
  };
  rec.onerror = (e: any) => {
    if (e.error === "aborted") return;
    h.onError?.(
      ERRORS[e.error] ?? "Не удалось распознать речь. Попробуйте ещё раз.",
    );
  };
  rec.onend = () => {
    if (currentStop === stop) currentStop = null;
    h.onEnd?.();
  };
  currentStop = stop;
  try {
    rec.start();
  } catch {
    currentStop = null;
    h.onError?.("Не удалось включить микрофон.");
    h.onEnd?.();
  }
  return stop;
}

export function stopListening() {
  currentStop?.();
}
