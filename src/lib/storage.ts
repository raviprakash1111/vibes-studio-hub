/**
 * Typed localStorage helpers.
 * Replaces repeated try-catch JSON.parse blocks throughout the app.
 */

/** Read a JSON value from localStorage, returning `fallback` on any error. */
export function getLocal<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

/** Write a JSON-serializable value to localStorage, silently ignoring errors. */
export function setLocal<T>(key: string, value: T): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // quota exceeded or private browsing — silently ignore
  }
}

/** Read a plain string from localStorage (no JSON parsing), returning `fallback` if absent. */
export function getLocalString(key: string, fallback: string): string {
  if (typeof window === "undefined") return fallback;
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}

/** Write a plain string to localStorage. */
export function setLocalString(key: string, value: string): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(key, value);
  } catch {}
}
