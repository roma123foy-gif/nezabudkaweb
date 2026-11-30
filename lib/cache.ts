/** Копия последних данных на устройстве: чтобы без интернета можно было смотреть записи */
const KEY = "nezabudka-cache";

export function saveCache(snapshot: Record<string, unknown>): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...snapshot, savedAt: Date.now() }));
  } catch {
    /* хранилище недоступно или переполнено — работаем без копии */
  }
}

export function loadCache<T>(): (T & { savedAt: number }) | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as T & { savedAt: number }) : null;
  } catch {
    return null;
  }
}

export function clearCache(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ничего */
  }
}
