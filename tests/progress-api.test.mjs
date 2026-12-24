import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { handleApi } from "../functions/_lib/api.js";
import { openSqliteD1 } from "../server/sqlite-d1.mjs";
import { loadMigrations } from "../server/migrations.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const INVITE = "test-invite-code";
const PASSWORD = "correct-horse";

function makeEnv(overrides = {}) {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "ziye-")), "test.sqlite");
  return {
    DB: openSqliteD1(file, loadMigrations(root)),
    DEV_AUTH_BYPASS: "false",
    SESSION_SECRET: "test-secret",
    INVITE_CODE: INVITE,
    ALLOWED_EMAILS: "violet@example.com,mai@example.com",
    MEDIA_BASE_URL: "/library",
    GOOGLE_CLIENT_ID: "",
    ...overrides,
  };
}

async function call(env, pathname, { method = "GET", body, cookie } = {}) {
  const response = await handleApi(new Request(`http://ziye.test${pathname}`, {
    method,
    headers: {
      "content-type": "application/json",
      ...(cookie ? { cookie } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  }), env);
  const setCookie = response.headers.get("set-cookie") || "";
  return { status: response.status, data: await response.json(), cookie: setCookie.split(";")[0] };
}

async function register(env, email, extra = {}) {
  return call(env, "/api/auth/register", {
    method: "POST",
    body: { email, password: PASSWORD, inviteCode: INVITE, name: extra.name || email.split("@")[0], ...extra },
  });
}

test("devBypass stays false when DEV_AUTH_BYPASS is false even without Google", async () => {
  const env = makeEnv({ DEV_AUTH_BYPASS: "false", GOOGLE_CLIENT_ID: "" });
  const config = await call(env, "/api/config");
  assert.equal(config.status, 200);
  assert.equal(config.data.devAuth, false);
  assert.equal(config.data.passwordAuth, true);
  assert.equal(config.data.googleClientId, "");
  assert.equal("inviteCode" in config.data, false);
  assert.equal("INVITE_CODE" in config.data, false);
  assert.equal("ALLOWED_EMAILS" in config.data, false);
  const denied = await call(env, "/api/auth/dev", { method: "POST", body: { name: "violet" } });
  assert.equal(denied.status, 403);
});

test("register and login enforce the allowlist", async () => {
  const env = makeEnv();
  const stranger = await register(env, "stranger@example.com");
  assert.equal(stranger.status, 403);
  assert.equal(stranger.data.error, "email not invited");

  const created = await register(env, "Violet@Example.com", { name: "Violet" });
  assert.equal(created.status, 200);
  assert.equal(created.data.user.id, "violet@example.com");

  env.ALLOWED_EMAILS = "mai@example.com";
  const removed = await call(env, "/api/auth/login", {
    method: "POST",
    body: { email: "violet@example.com", password: PASSWORD },
  });
  assert.equal(removed.status, 403);
  assert.equal(removed.data.error, "email not invited");
});

test("wrong invite code is rejected", async () => {
  const env = makeEnv();
  const denied = await call(env, "/api/auth/register", {
    method: "POST",
    body: { email: "violet@example.com", password: PASSWORD, inviteCode: "nope" },
  });
  assert.equal(denied.status, 403);
  assert.equal(denied.data.error, "invalid invite code");
});

test("duplicate registration cannot overwrite a password", async () => {
  const env = makeEnv();
  const first = await register(env, "violet@example.com", { name: "Violet" });
  assert.equal(first.status, 200);
  const again = await call(env, "/api/auth/register", {
    method: "POST",
    body: { email: "violet@example.com", password: "another-password", inviteCode: INVITE, name: "Hacker" },
  });
  assert.equal(again.status, 409);
  assert.equal(again.data.error, "account already exists");
  const login = await call(env, "/api/auth/login", {
    method: "POST",
    body: { email: "violet@example.com", password: PASSWORD },
  });
  assert.equal(login.status, 200);
});

test("wrong password is rejected", async () => {
  const env = makeEnv();
  await register(env, "violet@example.com");
  const denied = await call(env, "/api/auth/login", {
    method: "POST",
    body: { email: "violet@example.com", password: "wrong-password" },
  });
  assert.equal(denied.status, 401);
  assert.equal(denied.data.error, "invalid email or password");
});

test("register, login, and progress stay isolated per email", async () => {
  const env = makeEnv();
  const violet = await register(env, "violet@example.com", { name: "Violet" });
  const mai = await register(env, "mai@example.com", { name: "Mai" });
  assert.equal(violet.status, 200);
  assert.equal(mai.status, 200);

  const saved = await call(env, "/api/progress", {
    method: "POST",
    cookie: violet.cookie,
    body: { entries: [{ key: "done:0", value: "1" }, { key: "fav:cat", value: "1" }] },
  });
  assert.equal(saved.status, 200);
  assert.equal(saved.data.rev, 2);

  const pulled = await call(env, "/api/progress?after=0", { cookie: violet.cookie });
  assert.equal(pulled.data.entries.length, 2);
  const later = await call(env, "/api/progress?after=1", { cookie: violet.cookie });
  assert.equal(later.data.entries.length, 1);
  assert.equal(later.data.entries[0].key, "fav:cat");

  const other = await call(env, "/api/progress?after=0", { cookie: mai.cookie });
  assert.equal(other.data.entries.length, 0);

  const login = await call(env, "/api/auth/login", {
    method: "POST",
    body: { email: "violet@example.com", password: PASSWORD },
  });
  assert.equal(login.status, 200);
  const again = await call(env, "/api/progress?after=0", { cookie: login.cookie });
  assert.equal(again.data.entries.length, 2);

  const denied = await call(env, "/api/progress", {
    method: "POST",
    cookie: violet.cookie,
    body: { entries: [{ key: "hack", value: "1" }] },
  });
  assert.equal(denied.status, 400);

  const stored = await env.DB.prepare("SELECT password_hash, salt FROM users WHERE email = ?").bind("violet@example.com").first();
  assert.ok(stored.password_hash);
  assert.ok(stored.salt);
  assert.notEqual(stored.password_hash, PASSWORD);
});

test("unsigned progress requests are rejected", async () => {
  const env = makeEnv();
  const response = await call(env, "/api/progress?after=0");
  assert.equal(response.status, 401);
});

test("short passwords are rejected", async () => {
  const env = makeEnv();
  const denied = await call(env, "/api/auth/register", {
    method: "POST",
    body: { email: "violet@example.com", password: "short", inviteCode: INVITE },
  });
  assert.equal(denied.status, 400);
});
