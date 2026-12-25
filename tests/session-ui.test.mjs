import test from "node:test";
import assert from "node:assert/strict";
import {
  LIBRARY_HSK_KEY,
  LIBRARY_QUERY_KEY,
  REVIEW_HSK_KEY,
  REVIEW_STORY_KEY,
  readSessionValue,
  resolveHskFilter,
  resolveStoryId,
  writeSessionValue,
} from "../src/lib/sessionUi.ts";

function memoryStorage(initial = {}) {
  const data = { ...initial };
  return {
    data,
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

test("session UI keys stay separate for Library and Review", () => {
  assert.equal(LIBRARY_HSK_KEY, "ziye.ui.library.hsk");
  assert.equal(LIBRARY_QUERY_KEY, "ziye.ui.library.query");
  assert.equal(REVIEW_HSK_KEY, "ziye.ui.review.hsk");
  assert.equal(REVIEW_STORY_KEY, "ziye.ui.review.storyId");
});

test("readSessionValue falls back when a key is missing", () => {
  const storage = memoryStorage();
  assert.equal(readSessionValue(LIBRARY_HSK_KEY, "all", storage), "all");
  assert.equal(readSessionValue(LIBRARY_QUERY_KEY, "", storage), "");
});

test("writeSessionValue persists Library and Review filters independently", () => {
  const storage = memoryStorage();
  writeSessionValue(LIBRARY_HSK_KEY, "HSK 1", storage);
  writeSessionValue(LIBRARY_QUERY_KEY, "mèo", storage);
  writeSessionValue(REVIEW_HSK_KEY, "HSK 2", storage);
  writeSessionValue(REVIEW_STORY_KEY, "cat", storage);

  assert.equal(readSessionValue(LIBRARY_HSK_KEY, "all", storage), "HSK 1");
  assert.equal(readSessionValue(LIBRARY_QUERY_KEY, "", storage), "mèo");
  assert.equal(readSessionValue(REVIEW_HSK_KEY, "all", storage), "HSK 2");
  assert.equal(readSessionValue(REVIEW_STORY_KEY, "", storage), "cat");
});

test("resolveHskFilter keeps a catalog level and falls back to all otherwise", () => {
  const levels = ["HSK 1", "HSK 2", "HSK 3"];
  assert.equal(resolveHskFilter("HSK 1", levels), "HSK 1");
  assert.equal(resolveHskFilter("all", levels), "all");
  assert.equal(resolveHskFilter("", levels), "all");
  assert.equal(resolveHskFilter("HSK 9", levels), "all");
  assert.equal(resolveHskFilter("HSK 1", []), "HSK 1");
});

test("resolveStoryId keeps a catalog story and falls back to the first story", () => {
  assert.equal(resolveStoryId("cat", ["outside", "cat"]), "cat");
  assert.equal(resolveStoryId("missing", ["outside", "cat"]), "outside");
  assert.equal(resolveStoryId("", ["outside", "cat"]), "outside");
  assert.equal(resolveStoryId("cat", []), "");
});
