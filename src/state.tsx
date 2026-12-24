import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { localDateKey } from "../shared/streak.mjs";
import { setMediaBase } from "./lib/media";
import type { Lang, Theme, User } from "./types";

type SyncState = "idle" | "syncing" | "synced" | "error";

interface Store {
  user: User | null;
  ready: boolean;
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
    return JSON.parse(localStorage.getItem(storageKey(userId)) || "{}") as { rev?: number; values?: Record<string, string> };
  } catch {
    return {};
  }
}

export function ProgressProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [devAuth, setDevAuth] = useState(false);
  const [googleClientId, setGoogleClientId] = useState("");
  const [values, setValues] = useState<Record<string, string>>({});
  const [sync, setSync] = useState<SyncState>("idle");
  const revRef = useRef(0);
  const dirty = useRef(new Set<string>());
  const userRef = useRef<User | null>(null);
  userRef.current = user;

  const persist = (userId: string, next: Record<string, string>, rev: number) => {
    localStorage.setItem(storageKey(userId), JSON.stringify({ rev, values: next }));
  };

  const resetProgressMemory = () => {
    dirty.current.clear();
    revRef.current = 0;
    setValues({});
  };

  const adoptUser = async (next: User) => {
    resetProgressMemory();
    setUser(next);
    const local = readLocal(next.id);
    setValues(local.values || {});
    revRef.current = local.rev || 0;
    await pullAndPush(next);
  };

  const readAuthError = async (response: Response) => {
    const data = await response.json().catch(() => ({})) as { error?: string };
    throw new Error(data.error || "auth failed");
  };

  const pullAndPush = async (active: User) => {
    setSync("syncing");
    try {
      const local = readLocal(active.id);
      const after = local.rev || 0;
      const response = await fetch(`/api/progress?after=${after}`, { credentials: "include" });
      if (!response.ok) throw new Error("sync");
      const data = await response.json() as { rev: number; entries: { key: string; value: string; rev: number }[] };
      const merged = { ...(local.values || {}) };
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
      persist(active.id, merged, revRef.current);
      setSync("synced");
    } catch {
      setSync("error");
    }
  };

  useEffect(() => {
    (async () => {
      const config = await fetch("/api/config").then((res) => res.json()).catch(() => null);
      if (config?.mediaBaseUrl) setMediaBase(config.mediaBaseUrl);
      if (config) {
        setDevAuth(Boolean(config.devAuth));
        setGoogleClientId(config.googleClientId || "");
      }
      const me = await fetch("/api/me", { credentials: "include" }).then((res) => res.json()).catch(() => ({ user: null }));
      if (me.user) {
        await adoptUser(me.user);
      }
      setReady(true);
    })();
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
      persist(active.id, next, revRef.current);
      return next;
    });
    dirty.current.add(key);
    setSync("syncing");
    fetch("/api/progress", {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ entries: [{ key, value }] }),
    })
      .then(async (response) => {
        if (!response.ok) throw new Error("push");
        const saved = await response.json() as { rev: number };
        revRef.current = saved.rev;
        dirty.current.delete(key);
        persist(active.id, { ...readLocal(active.id).values, [key]: value }, saved.rev);
        setSync(dirty.current.size ? "syncing" : "synced");
      })
      .catch(() => setSync("error"));
  };

  const store = useMemo<Store>(() => ({
    user,
    ready,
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
      await adoptUser(data.user);
    },
    logout: async () => {
      await fetch("/api/auth/logout", { method: "POST", credentials: "include" });
      setUser(null);
      resetProgressMemory();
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
        const data = await response.json().catch(() => ({})) as { error?: string };
        throw new Error(data.error || "avatar failed");
      }
      const data = await response.json() as { user: User };
      setUser((prev) => (prev ? { ...prev, ...data.user, avatar: data.user.avatar || "" } : data.user));
    },
  }), [user, ready, devAuth, googleClientId, values, sync]);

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
