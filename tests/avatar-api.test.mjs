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
const WEBP = "data:image/webp;base64,UklGRiQAAABXRUJQVlA4WAoAAAAQAAAAAAAAAAAA";
const JPEG = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=";
const SVG = "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciPjwvc3ZnPg==";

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

test("register, login, and /api/me include an empty avatar by default", async () => {
  const env = makeEnv();
  const created = await register(env, "violet@example.com", { name: "Violet" });
  assert.equal(created.status, 200);
  assert.equal(created.data.user.avatar, "");

  const me = await call(env, "/api/me", { cookie: created.cookie });
  assert.equal(me.status, 200);
  assert.equal(me.data.user.avatar, "");

  const login = await call(env, "/api/auth/login", {
    method: "POST",
    body: { email: "violet@example.com", password: PASSWORD },
  });
  assert.equal(login.status, 200);
  assert.equal(login.data.user.avatar, "");
});

test("POST /api/profile/avatar requires a session", async () => {
  const env = makeEnv();
  const denied = await call(env, "/api/profile/avatar", {
    method: "POST",
    body: { avatar: WEBP },
  });
  assert.equal(denied.status, 401);
});

test("valid webp and jpeg avatars save and appear in /api/me", async () => {
  const env = makeEnv();
  const created = await register(env, "violet@example.com", { name: "Violet" });
  assert.equal(created.status, 200);

  const webp = await call(env, "/api/profile/avatar", {
    method: "POST",
    cookie: created.cookie,
    body: { avatar: WEBP },
  });
  assert.equal(webp.status, 200);
  assert.equal(webp.data.ok, true);
  assert.equal(webp.data.user.avatar, WEBP);
  assert.equal(webp.data.user.email, "violet@example.com");
  assert.equal(webp.data.user.name, "Violet");

  const meWebp = await call(env, "/api/me", { cookie: created.cookie });
  assert.equal(meWebp.data.user.avatar, WEBP);

  const jpeg = await call(env, "/api/profile/avatar", {
    method: "POST",
    cookie: created.cookie,
    body: { avatar: JPEG },
  });
  assert.equal(jpeg.status, 200);
  assert.equal(jpeg.data.user.avatar, JPEG);

  const meJpeg = await call(env, "/api/me", { cookie: created.cookie });
  assert.equal(meJpeg.data.user.avatar, JPEG);

  const login = await call(env, "/api/auth/login", {
    method: "POST",
    body: { email: "violet@example.com", password: PASSWORD },
  });
  assert.equal(login.data.user.avatar, JPEG);
});

test("svg and oversized avatars are rejected", async () => {
  const env = makeEnv();
  const created = await register(env, "violet@example.com", { name: "Violet" });

  const svg = await call(env, "/api/profile/avatar", {
    method: "POST",
    cookie: created.cookie,
    body: { avatar: SVG },
  });
  assert.equal(svg.status, 400);

  const html = await call(env, "/api/profile/avatar", {
    method: "POST",
    cookie: created.cookie,
    body: { avatar: "data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==" },
  });
  assert.equal(html.status, 400);

  const oversized = `data:image/webp;base64,${"A".repeat(65536)}`;
  assert.ok(oversized.length > 65536);
  const tooBig = await call(env, "/api/profile/avatar", {
    method: "POST",
    cookie: created.cookie,
    body: { avatar: oversized },
  });
  assert.equal(tooBig.status, 400);

  const me = await call(env, "/api/me", { cookie: created.cookie });
  assert.equal(me.data.user.avatar, "");
});

test("empty avatar string clears the stored photo", async () => {
  const env = makeEnv();
  const created = await register(env, "violet@example.com", { name: "Violet" });
  const saved = await call(env, "/api/profile/avatar", {
    method: "POST",
    cookie: created.cookie,
    body: { avatar: WEBP },
  });
  assert.equal(saved.status, 200);

  const cleared = await call(env, "/api/profile/avatar", {
    method: "POST",
    cookie: created.cookie,
    body: { avatar: "" },
  });
  assert.equal(cleared.status, 200);
  assert.equal(cleared.data.ok, true);
  assert.equal(cleared.data.user.avatar, "");

  const me = await call(env, "/api/me", { cookie: created.cookie });
  assert.equal(me.data.user.avatar, "");
});

test("ensureSchema upgrades a users table that is missing avatar", async () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "ziye-")), "legacy.sqlite");
  const env = {
    DB: openSqliteD1(file, `
      CREATE TABLE IF NOT EXISTS users (
        email TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        salt TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
    `),
    DEV_AUTH_BYPASS: "false",
    SESSION_SECRET: "test-secret",
    INVITE_CODE: INVITE,
    ALLOWED_EMAILS: "violet@example.com",
    MEDIA_BASE_URL: "/library",
    GOOGLE_CLIENT_ID: "",
  };
  const created = await register(env, "violet@example.com", { name: "Violet" });
  assert.equal(created.status, 200);
  assert.equal(created.data.user.avatar, "");
  const saved = await call(env, "/api/profile/avatar", {
    method: "POST",
    cookie: created.cookie,
    body: { avatar: WEBP },
  });
  assert.equal(saved.status, 200);
  const me = await call(env, "/api/me", { cookie: created.cookie });
  assert.equal(me.data.user.avatar, WEBP);
});
