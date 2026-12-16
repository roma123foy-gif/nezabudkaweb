/** Очередь действий, сделанных без интернета. Хранится на телефоне и уходит на сервер, когда связь вернётся. */
export interface PendingTake {
  /** у старых записей поля нет — считаем «приём» */
  kind?: "take";
  pid: string;
  medId: string;
  date: string; // день приёма (YYYY-MM-DD)
  at: string; // когда нажали «принял»
  text: string;
  /** сколько раз отправка падала не из-за сети */
  tries?: number;
}

export interface PendingMeasure {
  kind: "measure";
  pid: string;
  type: "pressure" | "pulse" | "sugar";
  sys?: number;
  dia?: number;
  value?: number;
  ts: string; // когда измерили
  text: string;
  tries?: number;
}

export type PendingItem = PendingTake | PendingMeasure;

const KEY = "nezabudka-queue";

export function loadQueue(): PendingItem[] {
  try {
    const raw = localStorage.getItem(KEY);
    const a = raw ? JSON.parse(raw) : [];
    return Array.isArray(a) ? a : [];
  } catch {
    return [];
  }
}

function save(q: PendingItem[]) {
  try {
    if (q.length) localStorage.setItem(KEY, JSON.stringify(q));
    else localStorage.removeItem(KEY);
  } catch {
    /* память переполнена или запрещена: просто не сохраняем */
  }
}

/** Ключ записи: по нему отличаем уже отправленное от добавленного во время отправки */
export function queueKey(x: PendingItem): string {
  return x.kind === "measure"
    ? `m:${x.pid}:${x.type}:${x.ts}`
    : `t:${x.pid}:${x.medId}:${x.date}`;
}

export function enqueueTake(t: PendingTake) {
  const q = loadQueue().filter(
    (x) => !(x.kind !== "measure" && x.medId === t.medId && x.date === t.date),
  );
  save([...q, t]);
}

export function enqueueMeasure(m: PendingMeasure) {
  save([...loadQueue(), m]);
}

export function setQueue(q: PendingItem[]) {
  save(q);
}

export function clearQueue() {
  save([]);
}
