import { isProgressKey, isProgressValue } from "../../shared/progress-keys.mjs";

const COOKIE = "ziye_session";
const SESSION_DAYS = 30;
const PBKDF2_ITERATIONS = 100000;
const encoder = new TextEncoder();

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", ...headers },
  });
}

function b64url(bytes) {
  let text = "";
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  for (const byte of arr) text += String.fromCharCode(byte);
  return btoa(text).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

function b64urlJson(value) {
  return b64url(encoder.encode(JSON.stringify(value)));
}

function fromB64url(text) {
  const padded = text.replaceAll("-", "+").replaceAll("_", "/") + "===".slice((text.length + 3) % 4);
  const raw = atob(padded);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

function timingSafeEqualBytes(left, right) {
  const a = left instanceof Uint8Array ? left : new Uint8Array(left);
  const b = right instanceof Uint8Array ? right : new Uint8Array(right);
  if (a.byteLength !== b.byteLength) return false;
  if (typeof crypto.subtle.timingSafeEqual === "function") {
    return crypto.subtle.timingSafeEqual(a, b);
  }
  let diff = 0;
  for (let i = 0; i < a.byteLength; i += 1) diff |= a[i] ^ b[i];
  return diff === 0;
}

async function secretsEqual(provided, expected) {
  const [left, right] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(String(provided))),
    crypto.subtle.digest("SHA-256", encoder.encode(String(expected))),
  ]);
  return timingSafeEqualBytes(left, right);
}

async function hmac(secret, data) {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(data));
  return b64url(sig);
}

async function signSession(secret, payload) {
  const body = b64urlJson(payload);
  const sig = await hmac(secret, body);
  return `${body}.${sig}`;
}

async function readSession(secret, token) {
  if (!token || !token.includes(".")) return null;
  const [body, sig] = token.split(".");
  const expected = await hmac(secret, body);
  if (!(await secretsEqual(sig, expected))) return null;
  try {
    const payload = JSON.parse(new TextDecoder().decode(fromB64url(body)));
    if (!payload?.sub || !payload.exp || payload.exp < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

function cookieHeader(token, secure) {
  const parts = [
    `${COOKIE}=${token}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${SESSION_DAYS * 86400}`,
  ];
  if (secure) parts.push("Secure");
  return parts.join("; ");
}

function clearCookie(secure) {
  const parts = [`${COOKIE}=`, "Path=/", "HttpOnly", "SameSite=Lax", "Max-Age=0"];
  if (secure) parts.push("Secure");
  return parts.join("; ");
}

function readCookie(request, name) {
  const header = request.headers.get("cookie") || "";
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return rest.join("=");
  }
  return "";
}

function normalizeEmail(value) {
  return String(value || "").trim().toLowerCase();
}

function allowedEmails(env) {
  return String(env.ALLOWED_EMAILS || "")
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
}

function emailInvited(env, email) {
  const allow = allowedEmails(env);
  return allow.length > 0 && allow.includes(email);
}

function devBypass(env) {
  return String(env.DEV_AUTH_BYPASS || "") === "true";
}

function sessionSecret(env) {
  if (env.SESSION_SECRET) return env.SESSION_SECRET;
  if (devBypass(env)) return "ziye-local-dev-session-secret";
  return "";
}

function publicConfig(env) {
  return {
    googleClientId: env.GOOGLE_CLIENT_ID || "",
    passwordAuth: true,
    devAuth: devBypass(env),
    mediaBaseUrl: env.MEDIA_BASE_URL || env.VITE_MEDIA_BASE_URL || "/library",
  };
}

async function hashPassword(password, saltBytes) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: saltBytes, iterations: PBKDF2_ITERATIONS },
    key,
    256,
  );
  return b64url(bits);
}

async function verifyPassword(password, salt, expectedHash) {
  const computed = await hashPassword(password, fromB64url(salt));
  return secretsEqual(computed, expectedHash);
}

const AVATAR_MAX_CHARS = 65536;
const AVATAR_PREFIXES = ["data:image/webp;base64,", "data:image/jpeg;base64,", "data:image/png;base64,"];

function publicUser(user) {
  return {
    id: user.email || user.id || "",
    name: user.name,
    email: user.email || "",
    avatar: user.avatar || "",
  };
}

function validAvatarDataUrl(value) {
  return AVATAR_PREFIXES.some((prefix) => value.startsWith(prefix));
}

async function issueSession(secret, user, secure) {
  const token = await signSession(secret, {
    sub: user.email,
    name: user.name,
    email: user.email,
    exp: Date.now() + SESSION_DAYS * 86400000,
  });
  return json({ user: publicUser(user) }, 200, {
    "set-cookie": cookieHeader(token, secure),
  });
}

async function readUserAvatar(db, email) {
  if (!email) return "";
  const row = await db.prepare("SELECT avatar FROM users WHERE email = ?").bind(email).first();
  return row?.avatar || "";
}

async function verifyGoogleToken(credential, clientId) {
  const parts = String(credential || "").split(".");
  if (parts.length !== 3) throw new Error("bad token");
  const header = JSON.parse(new TextDecoder().decode(fromB64url(parts[0])));
  const payload = JSON.parse(new TextDecoder().decode(fromB64url(parts[1])));
  const jwks = await fetch("https://www.googleapis.com/oauth2/v3/certs").then((res) => res.json());
  const jwk = (jwks.keys || []).find((key) => key.kid === header.kid);
  if (!jwk) throw new Error("unknown key");
  const key = await crypto.subtle.importKey(
    "jwk",
    jwk,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["verify"],
  );
  const ok = await crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5",
    key,
    fromB64url(parts[2]),
    encoder.encode(`${parts[0]}.${parts[1]}`),
  );
  if (!ok) throw new Error("bad signature");
  const issuerOk = payload.iss === "https://accounts.google.com" || payload.iss === "accounts.google.com";
  if (!issuerOk || payload.aud !== clientId || payload.exp * 1000 < Date.now()) throw new Error("bad claims");
  if (!payload.email || payload.email_verified === false) throw new Error("email");
  return payload;
}

async function currentUser(request, env) {
  const secret = sessionSecret(env);
  if (!secret) return null;
  return readSession(secret, readCookie(request, COOKIE));
}

async function ensureSchema(db) {
  await db.prepare(`CREATE TABLE IF NOT EXISTS reading_progress (
    user_id TEXT NOT NULL,
    key TEXT NOT NULL,
    value TEXT NOT NULL,
    rev INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, key)
  )`).run();
  await db.prepare(`CREATE TABLE IF NOT EXISTS sync_meta (
    user_id TEXT PRIMARY KEY,
    rev INTEGER NOT NULL
  )`).run();
  await db.prepare(`CREATE TABLE IF NOT EXISTS users (
    email TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    salt TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    avatar TEXT NOT NULL DEFAULT ''
  )`).run();
  await ensureAvatarColumn(db);
}

async function ensureAvatarColumn(db) {
  try {
    const info = await db.prepare("PRAGMA table_info(users)").all();
    const columns = info.results || [];
    if (columns.some((column) => column.name === "avatar")) return;
  } catch {
    // Fall through to ALTER TABLE for engines that cannot inspect columns first.
  }
  try {
    await db.prepare("ALTER TABLE users ADD COLUMN avatar TEXT NOT NULL DEFAULT ''").run();
  } catch (error) {
    const message = String(error?.message || error || "");
    if (!/duplicate column/i.test(message)) throw error;
  }
}

async function nextRev(db, userId) {
  const row = await db.prepare("SELECT rev FROM sync_meta WHERE user_id = ?").bind(userId).first();
  const rev = (row?.rev || 0) + 1;
  await db.prepare(
    "INSERT INTO sync_meta (user_id, rev) VALUES (?, ?) ON CONFLICT(user_id) DO UPDATE SET rev = excluded.rev",
  ).bind(userId, rev).run();
  return rev;
}

export async function handleApi(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;
  const secure = url.protocol === "https:";
  if (!env.DB) return json({ error: "D1 binding DB is missing" }, 500);

  if (path === "/api/config" && request.method === "GET") {
    return json(publicConfig(env));
  }

  if (path === "/api/me" && request.method === "GET") {
    const user = await currentUser(request, env);
    if (!user) {
      return json({
        user: null,
        ...publicConfig(env),
      });
    }
    await ensureSchema(env.DB);
    const email = user.email || "";
    return json({
      user: publicUser({
        id: user.sub,
        name: user.name,
        email,
        avatar: await readUserAvatar(env.DB, email),
      }),
      ...publicConfig(env),
    });
  }

  if (path === "/api/auth/logout" && request.method === "POST") {
    return json({ ok: true }, 200, { "set-cookie": clearCookie(secure) });
  }

  if (path === "/api/auth/dev" && request.method === "POST") {
    if (!devBypass(env)) return json({ error: "dev auth disabled" }, 403);
    const body = await request.json().catch(() => ({}));
    const name = String(body.name || "violet").trim().slice(0, 40) || "violet";
    const secret = sessionSecret(env);
    const token = await signSession(secret, {
      sub: `local:${name.toLowerCase()}`,
      name,
      email: "",
      exp: Date.now() + SESSION_DAYS * 86400000,
    });
    return json({ user: publicUser({ id: `local:${name.toLowerCase()}`, name, email: "", avatar: "" }) }, 200, {
      "set-cookie": cookieHeader(token, secure),
    });
  }

  if (path === "/api/auth/register" && request.method === "POST") {
    const secret = sessionSecret(env);
    const invite = String(env.INVITE_CODE || "").trim();
    if (!secret) return json({ error: "SESSION_SECRET is not configured" }, 500);
    if (!invite) return json({ error: "INVITE_CODE is not configured" }, 500);
    await ensureSchema(env.DB);
    const body = await request.json().catch(() => ({}));
    const email = normalizeEmail(body.email);
    const password = String(body.password || "");
    const inviteCode = String(body.inviteCode || "").trim();
    const name = String(body.name || "").trim().slice(0, 40) || email.split("@")[0] || email;
    if (!emailInvited(env, email)) return json({ error: "email not invited" }, 403);
    if (!(await secretsEqual(inviteCode, invite))) return json({ error: "invalid invite code" }, 403);
    if (password.length < 8 || password.length > 128) return json({ error: "password must be 8 to 128 characters" }, 400);
    const existing = await env.DB.prepare("SELECT email FROM users WHERE email = ?").bind(email).first();
    if (existing) return json({ error: "account already exists" }, 409);
    const saltBytes = crypto.getRandomValues(new Uint8Array(16));
    const salt = b64url(saltBytes);
    const passwordHash = await hashPassword(password, saltBytes);
    const now = Date.now();
    try {
      await env.DB.prepare(
        "INSERT INTO users (email, name, password_hash, salt, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
      ).bind(email, name, passwordHash, salt, now, now).run();
    } catch {
      return json({ error: "account already exists" }, 409);
    }
    return issueSession(secret, { email, name, avatar: "" }, secure);
  }

  if (path === "/api/auth/login" && request.method === "POST") {
    const secret = sessionSecret(env);
    if (!secret) return json({ error: "SESSION_SECRET is not configured" }, 500);
    await ensureSchema(env.DB);
    const body = await request.json().catch(() => ({}));
    const email = normalizeEmail(body.email);
    const password = String(body.password || "");
    if (!emailInvited(env, email)) return json({ error: "email not invited" }, 403);
    const row = await env.DB.prepare("SELECT email, name, password_hash, salt, avatar FROM users WHERE email = ?").bind(email).first();
    const dummySalt = "AAAAAAAAAAAAAAAAAAAAAA";
    const ok = row
      ? await verifyPassword(password, row.salt, row.password_hash)
      : await verifyPassword(password, dummySalt, "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA");
    if (!row || !ok) return json({ error: "invalid email or password" }, 401);
    return issueSession(secret, { email: row.email, name: row.name, avatar: row.avatar || "" }, secure);
  }

  if (path === "/api/auth/google" && request.method === "POST") {
    if (!env.GOOGLE_CLIENT_ID) return json({ error: "Google sign-in is not configured" }, 400);
    const secret = sessionSecret(env);
    if (!secret) return json({ error: "SESSION_SECRET is not configured" }, 500);
    const body = await request.json().catch(() => ({}));
    let payload;
    try {
      payload = await verifyGoogleToken(body.credential, env.GOOGLE_CLIENT_ID);
    } catch {
      return json({ error: "Google token was rejected" }, 401);
    }
    const email = String(payload.email).toLowerCase();
    const allow = allowedEmails(env);
    if (allow.length && !allow.includes(email)) return json({ error: "email not invited" }, 403);
    if (!allow.length && !devBypass(env)) return json({ error: "ALLOWED_EMAILS is empty" }, 403);
    const token = await signSession(secret, {
      sub: email,
      name: payload.name || email,
      email,
      exp: Date.now() + SESSION_DAYS * 86400000,
    });
    await ensureSchema(env.DB);
    return json({
      user: publicUser({
        id: email,
        name: payload.name || email,
        email,
        avatar: await readUserAvatar(env.DB, email),
      }),
    }, 200, {
      "set-cookie": cookieHeader(token, secure),
    });
  }

  if (path === "/api/profile/avatar" && request.method === "POST") {
    const user = await currentUser(request, env);
    if (!user) return json({ error: "sign in required" }, 401);
    const email = normalizeEmail(user.email || "");
    if (!email) return json({ error: "sign in required" }, 401);
    await ensureSchema(env.DB);
    const body = await request.json().catch(() => ({}));
    if (typeof body.avatar !== "string") return json({ error: "invalid avatar" }, 400);
    const avatar = body.avatar;
    if (avatar !== "") {
      if (!validAvatarDataUrl(avatar) || avatar.length > AVATAR_MAX_CHARS) {
        return json({ error: "invalid avatar" }, 400);
      }
    }
    const existing = await env.DB.prepare("SELECT email, name FROM users WHERE email = ?").bind(email).first();
    if (!existing) return json({ error: "account not found" }, 404);
    const now = Date.now();
    await env.DB.prepare("UPDATE users SET avatar = ?, updated_at = ? WHERE email = ?").bind(avatar, now, email).run();
    return json({
      ok: true,
      user: publicUser({ id: existing.email, name: existing.name, email: existing.email, avatar }),
    });
  }

  if (path === "/api/progress" && (request.method === "GET" || request.method === "POST")) {
    const user = await currentUser(request, env);
    if (!user) return json({ error: "sign in required" }, 401);
    await ensureSchema(env.DB);
    if (request.method === "GET") {
      const after = Number(url.searchParams.get("after") || 0) || 0;
      const rows = await env.DB.prepare(
        "SELECT key, value, rev, updated_at FROM reading_progress WHERE user_id = ? AND rev > ? ORDER BY rev ASC",
      ).bind(user.sub, after).all();
      const meta = await env.DB.prepare("SELECT rev FROM sync_meta WHERE user_id = ?").bind(user.sub).first();
      return json({ rev: meta?.rev || 0, entries: rows.results || [] });
    }
    const body = await request.json().catch(() => null);
    const entries = Array.isArray(body?.entries) ? body.entries : [];
    if (entries.length > 300) return json({ error: "too many entries" }, 400);
    const saved = [];
    for (const entry of entries) {
      if (!isProgressKey(entry?.key) || !isProgressValue(entry?.value)) {
        return json({ error: "invalid progress entry", key: entry?.key || "" }, 400);
      }
      const rev = await nextRev(env.DB, user.sub);
      const updated = Date.now();
      await env.DB.prepare(
        `INSERT INTO reading_progress (user_id, key, value, rev, updated_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(user_id, key) DO UPDATE SET value = excluded.value, rev = excluded.rev, updated_at = excluded.updated_at`,
      ).bind(user.sub, entry.key, entry.value, rev, updated).run();
      saved.push({ key: entry.key, value: entry.value, rev, updated_at: updated });
    }
    const meta = await env.DB.prepare("SELECT rev FROM sync_meta WHERE user_id = ?").bind(user.sub).first();
    return json({ rev: meta?.rev || 0, entries: saved });
  }

  return json({ error: "not found" }, 404);
}
