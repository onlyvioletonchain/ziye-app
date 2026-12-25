export const LIBRARY_HSK_KEY = "ziye.ui.library.hsk";
export const LIBRARY_QUERY_KEY = "ziye.ui.library.query";
export const REVIEW_HSK_KEY = "ziye.ui.review.hsk";
export const REVIEW_STORY_KEY = "ziye.ui.review.storyId";

export interface SessionStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function sessionStore(storage?: SessionStore | null): SessionStore | null {
  if (storage) return storage;
  try {
    return globalThis.sessionStorage ?? null;
  } catch {
    return null;
  }
}

export function readSessionValue(key: string, fallback = "", storage?: SessionStore | null): string {
  try {
    const value = sessionStore(storage)?.getItem(key);
    return value == null ? fallback : value;
  } catch {
    return fallback;
  }
}

export function writeSessionValue(key: string, value: string, storage?: SessionStore | null): void {
  try {
    sessionStore(storage)?.setItem(key, value);
  } catch {
    // Ignore quota or private-mode failures; UI still works in memory.
  }
}

export function resolveHskFilter(saved: string, levels: string[]): string {
  if (!saved || saved === "all") return "all";
  if (!levels.length) return saved;
  return levels.includes(saved) ? saved : "all";
}

export function resolveStoryId(saved: string, storyIds: string[]): string {
  if (saved && storyIds.includes(saved)) return saved;
  return storyIds[0] || "";
}
