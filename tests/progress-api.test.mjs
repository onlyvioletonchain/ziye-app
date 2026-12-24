import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { handleApi } from "../functions/_lib/api.js";
import { openSqliteD1 } from "../server/sqlite-d1.mjs";

function makeEnv() {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "ziye-")), "test.sqlite");
  const migration = fs.readFileSync(new URL("../migrations/0001_init.sql", import.meta.url), "utf8");
  return {
    DB: openSqliteD1(file, migration),
    DEV_AUTH_BYPASS: "true",
    SESSION_SECRET: "test-secret",
    MEDIA_BASE_URL: "/library",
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

test("progress sync is isolated per local profile and increments revision", async () => {
  const env = makeEnv();
  const violet = await call(env, "/api/auth/dev", { method: "POST", body: { name: "violet" } });
  const friend = await call(env, "/api/auth/dev", { method: "POST", body: { name: "mai" } });
  assert.equal(violet.status, 200);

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

  const other = await call(env, "/api/progress?after=0", { cookie: friend.cookie });
  assert.equal(other.data.entries.length, 0);

  const denied = await call(env, "/api/progress", {
    method: "POST",
    cookie: violet.cookie,
    body: { entries: [{ key: "hack", value: "1" }] },
  });
  assert.equal(denied.status, 400);
});

test("unsigned progress requests are rejected", async () => {
  const env = makeEnv();
  const response = await call(env, "/api/progress?after=0");
  assert.equal(response.status, 401);
});
