import axios from "axios";

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const DEFAULT_TTL_MS = 60_000;
const store = new Map<string, CacheEntry<unknown>>();

export function getCachedValue<T>(key: string): T | null {
  const hit = store.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    store.delete(key);
    return null;
  }
  return hit.value as T;
}

export function setCachedValue<T>(
  key: string,
  value: T,
  ttlMs: number = DEFAULT_TTL_MS
): void {
  store.set(key, { value, expiresAt: Date.now() + ttlMs });
}

export function invalidateAcademicCache(): void {
  for (const key of Array.from(store.keys())) {
    if (key.startsWith("academic:") || key.startsWith("attendance_meta:")) {
      store.delete(key);
    }
  }
}

export function clearAcademicCache(): void {
  store.clear();
}

export function isRequestCanceled(err: unknown): boolean {
  if (axios.isCancel(err)) return true;
  if (err instanceof DOMException && err.name === "AbortError") return true;
  if (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: string }).code === "ERR_CANCELED"
  ) {
    return true;
  }
  return false;
}
