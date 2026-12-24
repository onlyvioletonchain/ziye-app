import test from "node:test";
import assert from "node:assert/strict";

function fold(input) {
  return String(input || "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .toLowerCase()
    .replace(/ü/g, "v")
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, " ")
    .trim();
}

function matchesQuery(haystack, query) {
  const hay = fold(haystack);
  const tokens = hay.split(" ").filter(Boolean);
  return fold(query)
    .split(" ")
    .filter(Boolean)
    .every((part) => {
      if (/[\u4e00-\u9fff]/.test(part)) return hay.includes(part);
      return tokens.some((token) => token.startsWith(part));
    });
}

test("accent-insensitive search matches Vietnamese titles without matching substrings inside other words", () => {
  const cat = "Mèo nhà ai? Whose Cat Is This? 这是谁的猫？ Đời thường Everyday life HSK 1";
  const tomorrow = "Bức ảnh ngày mai Tomorrow’s Photo someone";
  assert.equal(matchesQuery(cat, "meo"), true);
  assert.equal(matchesQuery(cat, "Mèo"), true);
  assert.equal(matchesQuery(tomorrow, "meo"), false);
  assert.equal(matchesQuery(cat, "猫"), true);
});
