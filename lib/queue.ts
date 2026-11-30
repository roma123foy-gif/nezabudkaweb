/** Очередь действий, сделанных без интернета. Хранится на телефоне и уходит на сервер, когда связь вернётся. */
export interface PendingTake {
  pid: string;
  medId: string;
  date: string; // день приёма (YYYY-MM-DD)
  at: string; // когда нажали «принял»
  text: string;
}

const KEY = "nezabudka-queue";

export function loadQueue(): PendingTake[] {
  try {
    const raw = localStorage.getItem(KEY);
    const a = raw ? JSON.parse(raw) : [];
    return Array.isArray(a) ? a : [];
  } catch {
    return [];
  }
}

function save(q: PendingTake[]) {
  try {
    if (q.length) localStorage.setItem(KEY, JSON.stringify(q));
    else localStorage.removeItem(KEY);
  } catch {
    /* память переполнена или запрещена: просто не сохраняем */
  }
}

export function enqueueTake(t: PendingTake) {
  const q = loadQueue().filter((x) => !(x.medId === t.medId && x.date === t.date));
  save([...q, t]);
}

export function setQueue(q: PendingTake[]) {
  save(q);
}

export function clearQueue() {
  save([]);
}
