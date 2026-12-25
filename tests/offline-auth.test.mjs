import test from "node:test";
import assert from "node:assert/strict";
import {
  OFFLINE_CACHE,
  SESSION_DAYS,
  SESSION_MS,
  VERIFIED_LOGIN_KEY,
  decideStartupAuth,
  isStorySavedOffline,
  isVerifiedLoginValid,
  makeVerifiedLogin,
  markStorySavedOffline,
  readVerifiedLogin,
  revokeOfflineAccess,
  writeVerifiedLogin,
} from "../src/lib/offlineAuth.ts";

function memoryStorage(initial = {}) {
  const data = { ...initial };
  return {
    data,
    get length() {
      return Object.keys(data).length;
    },
    key(index) {
      return Object.keys(data)[index] ?? null;
    },
    getItem(key) {
      return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null;
    },
    setItem(key, value) {
      data[key] = String(value);
    },
    removeItem(key) {
      delete data[key];
    },
  };
}

function memoryCaches(initial = [OFFLINE_CACHE, "ziye-shell-v14"]) {
  const stores = new Set(initial);
  return {
    stores,
    async delete(name) {
      return stores.delete(name);
    },
  };
}

const user = { id: "mai@example.com", email: "mai@example.com", name: "Mai", avatar: "" };

test("verified login lasts 30 days and stores no secrets", () => {
  const now = 1_700_000_000_000;
  const record = makeVerifiedLogin(user, now);
  assert.equal(SESSION_DAYS, 30);
  assert.equal(record.expiresAt, now + SESSION_MS);
  assert.equal(record.verifiedAt, now);
  assert.deepEqual(Object.keys(record).sort(), ["avatar", "email", "expiresAt", "id", "name", "verifiedAt"]);
  assert.equal("token" in record, false);
  assert.equal("password" in record, false);
});

test("readVerifiedLogin accepts a fresh record and rejects an expired one", () => {
  const storage = memoryStorage();
  const now = 1_700_000_000_000;
  writeVerifiedLogin(user, storage, now);
  const fresh = readVerifiedLogin(storage, now + SESSION_MS - 1);
  assert.equal(fresh?.id, user.id);
  assert.equal(isVerifiedLoginValid(fresh, now + SESSION_MS - 1), true);

  const expired = readVerifiedLogin(storage, now + SESSION_MS);
  assert.equal(expired, null);
  assert.equal(storage.getItem(VERIFIED_LOGIN_KEY) !== null, true);
});

test("network failure with a valid record signs in offline; expired record does not", () => {
  const now = 1_700_000_000_000;
  const record = makeVerifiedLogin(user, now);
  const offline = decideStartupAuth({ networkError: true, record, now: now + 1000 });
  assert.equal(offline.action, "offline");
  assert.equal(offline.user.id, user.id);

  const expired = decideStartupAuth({ networkError: true, record, now: now + SESSION_MS });
  assert.equal(expired.action, "guest");
});

test("server revoke clears verified login, offline flags, and ziye-offline-v1", async () => {
  const storage = memoryStorage();
  const cacheStorage = memoryCaches();
  writeVerifiedLogin(user, storage, Date.now());
  markStorySavedOffline("cat", storage);
  storage.setItem("ziye.v1.mai@example.com", "{\"rev\":1}");
  assert.equal(isStorySavedOffline("cat", storage), true);

  const decision = decideStartupAuth({ networkError: false, status: 200, user: null });
  assert.equal(decision.action, "revoke");
  await revokeOfflineAccess({ storage, cacheStorage });

  assert.equal(storage.getItem(VERIFIED_LOGIN_KEY), null);
  assert.equal(isStorySavedOffline("cat", storage), false);
  assert.equal(cacheStorage.stores.has(OFFLINE_CACHE), false);
  assert.equal(cacheStorage.stores.has("ziye-shell-v14"), true);
  assert.equal(storage.getItem("ziye.v1.mai@example.com"), "{\"rev\":1}");
});

test("401 and 403 from /api/me are treated as a server revoke", () => {
  assert.equal(decideStartupAuth({ networkError: false, status: 401, user: null }).action, "revoke");
  assert.equal(decideStartupAuth({ networkError: false, status: 403, user: null }).action, "revoke");
  assert.equal(decideStartupAuth({ networkError: false, status: 200, user }).action, "signin");
});
