import type { User } from "../types";

export const VERIFIED_LOGIN_KEY = "ziye.verifiedLogin";
export const OFFLINE_CACHE = "ziye-offline-v1";
export const OFFLINE_FLAG_PREFIX = "ziye.offline.";
export const SESSION_DAYS = 30;
export const SESSION_MS = SESSION_DAYS * 86400000;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  key?(index: number): string | null;
  readonly length?: number;
}

export interface CacheStorageLike {
  delete(name: string): Promise<boolean> | boolean;
}

export interface VerifiedLogin {
  id: string;
  email: string;
  name: string;
  avatar: string;
  verifiedAt: number;
  expiresAt: number;
}

export type MeDecision =
  | { action: "signin"; user: User }
  | { action: "offline"; user: User }
  | { action: "revoke" }
  | { action: "guest" };

function storageOf(storage?: StorageLike | null): StorageLike | null {
  if (storage) return storage;
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function asUser(record: VerifiedLogin): User {
  return {
    id: record.id,
    email: record.email,
    name: record.name,
    avatar: record.avatar,
  };
}

export function makeVerifiedLogin(user: User, now = Date.now()): VerifiedLogin {
  return {
    id: String(user.id || ""),
    email: String(user.email || ""),
    name: String(user.name || ""),
    avatar: String(user.avatar || ""),
    verifiedAt: now,
    expiresAt: now + SESSION_MS,
  };
}

export function parseVerifiedLogin(raw: string | null): VerifiedLogin | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<VerifiedLogin>;
    if (!value || typeof value !== "object") return null;
    if (!value.id || !value.name) return null;
    if (!Number.isFinite(value.verifiedAt) || !Number.isFinite(value.expiresAt)) return null;
    return {
      id: String(value.id),
      email: String(value.email || ""),
      name: String(value.name),
      avatar: String(value.avatar || ""),
      verifiedAt: Number(value.verifiedAt),
      expiresAt: Number(value.expiresAt),
    };
  } catch {
    return null;
  }
}

export function isVerifiedLoginValid(record: VerifiedLogin | null, now = Date.now()): record is VerifiedLogin {
  return Boolean(record && record.expiresAt > now && record.id && record.name);
}

export function readVerifiedLogin(storage?: StorageLike | null, now = Date.now()): VerifiedLogin | null {
  const store = storageOf(storage);
  if (!store) return null;
  try {
    const record = parseVerifiedLogin(store.getItem(VERIFIED_LOGIN_KEY));
    return isVerifiedLoginValid(record, now) ? record : null;
  } catch {
    return null;
  }
}

export function writeVerifiedLogin(user: User, storage?: StorageLike | null, now = Date.now()): VerifiedLogin | null {
  const store = storageOf(storage);
  if (!store || !user?.id) return null;
  const record = makeVerifiedLogin(user, now);
  try {
    store.setItem(VERIFIED_LOGIN_KEY, JSON.stringify(record));
    return record;
  } catch {
    return null;
  }
}

export function clearVerifiedLogin(storage?: StorageLike | null): void {
  try {
    storageOf(storage)?.removeItem(VERIFIED_LOGIN_KEY);
  } catch {
    // Ignore storage failures.
  }
}

export function listOfflineFlagKeys(storage?: StorageLike | null): string[] {
  const store = storageOf(storage);
  if (!store) return [];
  const keys: string[] = [];
  try {
    if (typeof store.length === "number" && typeof store.key === "function") {
      for (let i = 0; i < store.length; i += 1) {
        const key = store.key(i);
        if (key?.startsWith(OFFLINE_FLAG_PREFIX)) keys.push(key);
      }
      return keys;
    }
    const data = (store as StorageLike & { data?: Record<string, string> }).data;
    if (data) return Object.keys(data).filter((key) => key.startsWith(OFFLINE_FLAG_PREFIX));
  } catch {
    return [];
  }
  return keys;
}

export function clearOfflineFlags(storage?: StorageLike | null): void {
  const store = storageOf(storage);
  if (!store) return;
  for (const key of listOfflineFlagKeys(store)) {
    try {
      store.removeItem(key);
    } catch {
      // Ignore storage failures.
    }
  }
}

export function isStorySavedOffline(storyId: string, storage?: StorageLike | null): boolean {
  try {
    return storageOf(storage)?.getItem(`${OFFLINE_FLAG_PREFIX}${storyId}`) === "1";
  } catch {
    return false;
  }
}

export function markStorySavedOffline(storyId: string, storage?: StorageLike | null): void {
  try {
    storageOf(storage)?.setItem(`${OFFLINE_FLAG_PREFIX}${storyId}`, "1");
  } catch {
    // Ignore storage failures.
  }
}

export async function clearOfflineCache(cacheStorage?: CacheStorageLike | null): Promise<void> {
  const cachesApi = cacheStorage ?? (typeof caches !== "undefined" ? caches : null);
  if (!cachesApi) return;
  try {
    await cachesApi.delete(OFFLINE_CACHE);
  } catch {
    // Ignore cache failures.
  }
}

export async function revokeOfflineAccess(options: {
  storage?: StorageLike | null;
  cacheStorage?: CacheStorageLike | null;
} = {}): Promise<void> {
  clearVerifiedLogin(options.storage);
  clearOfflineFlags(options.storage);
  await clearOfflineCache(options.cacheStorage);
}

export function isNetworkFailure(error: unknown, online = typeof navigator === "undefined" ? true : navigator.onLine): boolean {
  if (online === false) return true;
  if (!error) return false;
  return true;
}

export function serverRevokedSession(status: number, user: User | null | undefined): boolean {
  if (status === 401 || status === 403) return true;
  if (status >= 200 && status < 300 && !user) return true;
  return false;
}

export function decideStartupAuth(input: {
  networkError: boolean;
  status?: number;
  user?: User | null;
  record?: VerifiedLogin | null;
  now?: number;
}): MeDecision {
  if (input.networkError) {
    const record = input.record ?? null;
    if (isVerifiedLoginValid(record, input.now ?? Date.now())) {
      return { action: "offline", user: asUser(record) };
    }
    return { action: "guest" };
  }
  if (input.user) return { action: "signin", user: input.user };
  if (serverRevokedSession(input.status ?? 200, input.user)) return { action: "revoke" };
  return { action: "guest" };
}

export function verifiedUser(record: VerifiedLogin | null): User | null {
  return record ? asUser(record) : null;
}
