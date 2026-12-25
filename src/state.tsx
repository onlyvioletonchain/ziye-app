import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { localDateKey } from "../shared/streak.mjs";
import { setMediaBase } from "./lib/media";
import {
  clearVerifiedLogin,
  decideStartupAuth,
  isNetworkFailure,
  readVerifiedLogin,
  revokeOfflineAccess,
  writeVerifiedLogin,
} from "./lib/offlineAuth";
import type { Lang, Theme, User } from "./types";

type SyncState = "idle" | "syncing" | "synced" | "error";

interface Store {
  user: User | null;
  ready: boolean;
  offline: boolean;
  devAuth: boolean;
  googleClientId: string;
  values: Record<string, string>;
  sync: SyncState;
  lang: Lang;
  theme: Theme;
  fontSize: number;
  showPy: boolean;
  showTr: boolean;
  speed: number;
  setValue: (key: string, value: string) => void;
  removeValue: (key: string) => void;
  checkIn: () => void;
  loginPassword: (email: string, password: string) => Promise<void>;
  registerPassword: (input: { email: string; password: string; inviteCode: string; name?: string }) => Promise<void>;
  loginGoogle: (credential: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshSync: () => Promise<void>;
  updateAvatar: (dataUrl: string) => Promise<void>;
}

const Ctx = createContext<Store | null>(null);

function storageKey(userId: string) {
  return `ziye.v1.${userId}`;
}

function readLocal(userId: string) {
  try {
    return JSON.parse(localStorage.getItem(storageKey(userId)) || "{}") as { rev?: number; values?: Record<string, string>; dirty?: string[] };
  } catch {
    return {};
  }
}

async function readJson(response: Response) {
  return response.json().catch(() => ({}));
}

export function ProgressProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [offline, setOffline] = useState(() => typeof navigator !== "undefined" && navigator.onLine === false);
  const [devAuth, setDevAuth] = useState(false);
  const [googleClientId, setGoogleClientId] = useState("");
  const [values, setValues] = useState<Record<string, string>>({});
  const [sync, setSync] = useState<SyncState>("idle");
  const revRef = useRef(0);
  const dirty = useRef(new Set<string>());
  const userRef = useRef<User | null>(null);
  const valuesRef = useRef<Record<string, string>>({});
  const offlineRef = useRef(offline);
  userRef.current = user;
  valuesRef.current = values;
  offlineRef.current = offline;

  const persist = (userId: string, next: Record<string, string>, rev: number) => {
    localStorage.setItem(storageKey(userId), JSON.stringify({ rev, values: next, dirty: [...dirty.current] }));
  };

  const resetProgressMemory = () => {
    dirty.current.clear();
    revRef.current = 0;
    setValues({});
  };

  const restoreLocalProgress = (next: User) => {
    const local = readLocal(next.id);
    dirty.current = new Set(local.dirty || []);
    setValues(local.values || {});
    valuesRef.current = local.values || {};
    revRef.current = local.rev || 0;
  };

  const adoptUser = async (next: User, options: { syncNow?: boolean } = {}) => {
    resetProgressMemory();
    setUser(next);
    restoreLocalProgress(next);
    if (options.syncNow === false) {
      setSync(dirty.current.size ? "error" : "idle");
      return;
    }
    await pullAndPush(next);
  };

  const readAuthError = async (response: Response) => {
    const data = await readJson(response) as { error?: string };
    throw new Error(data.error || "auth failed");
  };

  const applyConfig = (config: { mediaBaseUrl?: string; devAuth?: boolean; googleClientId?: string } | null) => {
    if (config?.mediaBaseUrl) setMediaBase(config.mediaBaseUrl);
    if (config) {
      setDevAuth(Boolean(config.devAuth));
      setGoogleClientId(config.googleClientId || "");
    }
  };

  const pullAndPush = async (active: User) => {
    setSync("syncing");
    try {
      const local = readLocal(active.id);
      for (const key of local.dirty || []) dirty.current.add(key);
      const after = local.rev || 0;
      const response = await fetch(`/api/progress?after=${after}`, { credentials: "include" });
      if (!response.ok) throw new Error("sync");
      const data = await response.json() as { rev: number; entries: { key: string; value: string; rev: number }[] };
      const merged = { ...(local.values || {}), ...valuesRef.current };
      for (const entry of data.entries) {
        if (!dirty.current.has(entry.key)) merged[entry.key] = entry.value;
      }
      const pending = [...dirty.current].map((key) => ({ key, value: merged[key] ?? "" }));
      if (pending.length) {
        const pushed = await fetch("/api/progress", {
          method: "POST",
          credentials: "include",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ entries: pending }),
        });
        if (!pushed.ok) throw new Error("push");
        const saved = await pushed.json() as { rev: number };
        revRef.current = saved.rev;
        dirty.current.clear();
      } else {
        revRef.current = data.rev;
      }
      setValues(merged);
      valuesRef.current = merged;
      persist(active.id, merged, revRef.current);
      setSync("synced");
    } catch {
      persist(active.id, { ...(readLocal(active.id).values || {}), ...valuesRef.current }, revRef.current);
      setSync("error");
    }
  };

  const pushDirty = async (active: User) => {
    const pending = [...dirty.current].map((key) => ({ key, value: valuesRef.current[key] ?? readLocal(active.id).values?.[key] ?? "" }));
    if (!pending.length) {
      setSync("synced");
      return;
    }
    setSync("syncing");
    try {
      const pushed = await fetch("/api/progress", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ entries: pending }),
      });
      if (!pushed.ok) throw new Error("push");
      const saved = await pushed.json() as { rev: number };
      revRef.current = saved.rev;
      dirty.current.clear();
      persist(active.id, { ...(readLocal(active.id).values || {}), ...valuesRef.current }, saved.rev);
      setSync("synced");
    } catch {
      persist(active.id, { ...(readLocal(active.id).values || {}), ...valuesRef.current }, revRef.current);
      setSync("error");
    }
  };

  const signOutLocal = async (revokeDownloads: boolean) => {
    if (revokeDownloads) await revokeOfflineAccess();
    else clearVerifiedLogin();
    setUser(null);
    setOffline(typeof navigator !== "undefined" && navigator.onLine === false);
    resetProgressMemory();
  };

  const applyMe = async (mode: "startup" | "online") => {
    let config: { mediaBaseUrl?: string; googleClientId?: string; devAuth?: boolean } | null = null;
    try {
      const configResponse = await fetch("/api/config");
      if (configResponse.ok) config = await configResponse.json();
    } catch (error) {
      if (!isNetworkFailure(error)) throw error;
    }
    applyConfig(config);

    try {
      const response = await fetch("/api/me", { credentials: "include" });
      const data = await readJson(response) as { user?: User | null; mediaBaseUrl?: string; devAuth?: boolean; googleClientId?: string };
      applyConfig(data);
      const decision = decideStartupAuth({
        networkError: false,
        status: response.status,
        user: data.user || null,
        record: readVerifiedLogin(),
      });
      if (decision.action === "signin") {
        writeVerifiedLogin(decision.user);
        setOffline(false);
        const current = userRef.current;
        if (!current || current.id !== decision.user.id) await adoptUser(decision.user);
        else {
          setUser(decision.user);
          await pullAndPush(decision.user);
        }
        return;
      }
      if (decision.action === "revoke") {
        await signOutLocal(true);
        return;
      }
      if (mode === "startup") await signOutLocal(false);
    } catch (error) {
      if (!isNetworkFailure(error)) throw error;
      const decision = decideStartupAuth({
        networkError: true,
        record: readVerifiedLogin(),
      });
      if (decision.action === "offline") {
        setOffline(true);
        const current = userRef.current;
        if (!current || current.id !== decision.user.id) await adoptUser(decision.user, { syncNow: false });
        else setOffline(true);
        return;
      }
      if (mode === "startup") {
        setUser(null);
        resetProgressMemory();
      }
      setOffline(true);
    }
  };

  useEffect(() => {
    (async () => {
      await applyMe("startup");
      setReady(true);
    })();
  }, []);

  useEffect(() => {
    const onOffline = () => setOffline(true);
    const onOnline = () => {
      applyMe("online").catch(() => undefined);
    };
    window.addEventListener("offline", onOffline);
    window.addEventListener("online", onOnline);
    return () => {
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("online", onOnline);
    };
  }, []);

  useEffect(() => {
    if (!user) return;
    const light = values.theme === "light";
    document.documentElement.classList.toggle("dark", !light);
    document.documentElement.dataset.theme = light ? "light" : "dark";
    document.documentElement.lang = values.lang === "en" ? "en" : "vi";
  }, [user, values.theme, values.lang]);

  const setValue = (key: string, value: string) => {
    const active = userRef.current;
    if (!active) return;
    setValues((prev) => {
      const next = { ...prev, [key]: value };
      valuesRef.current = next;
      dirty.current.add(key);
      persist(active.id, next, revRef.current);
      return next;
    });
    dirty.current.add(key);
    if (offlineRef.current || (typeof navigator !== "undefined" && navigator.onLine === false)) {
      persist(active.id, { ...valuesRef.current, [key]: value }, revRef.current);
      setSync("error");
      return;
    }
    void pushDirty(active);
  };

  const store = useMemo<Store>(() => ({
    user,
    ready,
    offline,
    devAuth,
    googleClientId,
    values,
    sync,
    lang: values.lang === "en" ? "en" : "vi",
    theme: values.theme === "light" ? "light" : "dark",
    fontSize: Number(values.fontSize || 32),
    showPy: values.py !== "0",
    showTr: values.tr !== "0",
    speed: Number(values.speed || 0.9),
    setValue,
    removeValue: (key) => setValue(key, ""),
    checkIn: () => {
      const key = `checkin:${localDateKey(new Date())}`;
      if (values[key] !== "1") setValue(key, "1");
    },
    loginPassword: async (email, password) => {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      if (!response.ok) await readAuthError(response);
      const data = await response.json() as { user: User };
      writeVerifiedLogin(data.user);
      setOffline(false);
      await adoptUser(data.user);
    },
    registerPassword: async ({ email, password, inviteCode, name }) => {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, password, inviteCode, name }),
      });
      if (!response.ok) await readAuthError(response);
      const data = await response.json() as { user: User };
      writeVerifiedLogin(data.user);
      setOffline(false);
      await adoptUser(data.user);
    },
    loginGoogle: async (credential) => {
      const response = await fetch("/api/auth/google", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ credential }),
      });
      if (!response.ok) await readAuthError(response);
      const data = await response.json() as { user: User };
      writeVerifiedLogin(data.user);
      setOffline(false);
      await adoptUser(data.user);
    },
    logout: async () => {
      await fetch("/api/auth/logout", { method: "POST", credentials: "include" }).catch(() => undefined);
      await signOutLocal(false);
    },
    refreshSync: async () => {
      if (userRef.current) await pullAndPush(userRef.current);
    },
    updateAvatar: async (dataUrl: string) => {
      const active = userRef.current;
      if (!active) throw new Error("sign in required");
      const previous = active.avatar || "";
      setUser({ ...active, avatar: dataUrl });
      const response = await fetch("/api/profile/avatar", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ avatar: dataUrl }),
      });
      if (!response.ok) {
        setUser((prev) => (prev ? { ...prev, avatar: previous } : prev));
        const data = await readJson(response) as { error?: string };
        throw new Error(data.error || "avatar failed");
      }
      const data = await response.json() as { user: User };
      setUser((prev) => (prev ? { ...prev, ...data.user, avatar: data.user.avatar || "" } : data.user));
      writeVerifiedLogin({ ...active, ...data.user, avatar: data.user.avatar || "" });
    },
  }), [user, ready, offline, devAuth, googleClientId, values, sync]);

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}

export function useStore() {
  const store = useContext(Ctx);
  if (!store) throw new Error("store");
  return store;
}

export function savedWords(values: Record<string, string>) {
  return Object.keys(values).filter((key) => key.startsWith("save:") && values[key] && values[key] !== "0").map((key) => key.slice(5));
}

export function knownWords(values: Record<string, string>) {
  return new Set(Object.keys(values).filter((key) => key.startsWith("know:") && values[key] === "1").map((key) => key.slice(5)));
}

export function scoreOf(values: Record<string, string>, chapterId: number) {
  const raw = values[`best:${chapterId}`];
  if (!raw) return null;
  const [score, total] = raw.split("/").map(Number);
  if (!total) return null;
  return { score, total };
}
