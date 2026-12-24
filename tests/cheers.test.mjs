import test from "node:test";
import assert from "node:assert/strict";
import { CHEERS, cheerTier, pickCheer } from "../src/lib/cheers.ts";

test("cheerTier maps score boundaries", () => {
  assert.equal(cheerTier(0, 0), "low");
  assert.equal(cheerTier(0, 10), "low");
  assert.equal(cheerTier(4, 10), "low");
  assert.equal(cheerTier(5, 10), "good");
  assert.equal(cheerTier(9, 10), "good");
  assert.equal(cheerTier(10, 10), "perfect");
});

test("every tier has exactly 1 bilingual line with emoji", () => {
  for (const tier of ["perfect", "good", "low"]) {
    const lines = CHEERS[tier];
    assert.equal(lines.length, 1, `${tier} line count`);
    const line = lines[0];
    assert.equal(Boolean(String(line.vi || "").trim()), true, `${tier} vi`);
    assert.equal(Boolean(String(line.en || "").trim()), true, `${tier} en`);
    assert.equal(Boolean(String(line.emoji || "").trim()), true, `${tier} emoji`);
  }
});

test("each tier keeps only Violet's line", () => {
  assert.deepEqual(CHEERS.perfect[0], {
    vi: "Cơ địa sinh ra làm thủ khoa tiếng Trung!",
    en: "Pro, make 7 figs with Chinese soon.",
    emoji: "💸",
  });
  assert.deepEqual(CHEERS.good[0], {
    vi: "Cố tí nữa là HSK 9 rồi, tôi tin em!",
    en: "Kinda mid, try harder.",
    emoji: "💪",
  });
  assert.deepEqual(CHEERS.low[0], {
    vi: "Học thế này thì xoá app đi, chịu đấy.",
    en: "Bro got cooked by the characters, gg.",
    emoji: "🪦",
  });
});

test("pickCheer returns the single line for the requested tier", () => {
  for (const tier of ["perfect", "good", "low"]) {
    assert.deepEqual(pickCheer(tier), CHEERS[tier][0]);
  }
});
