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

test("every tier has at least 8 bilingual lines with emoji", () => {
  for (const tier of ["perfect", "good", "low"]) {
    const lines = CHEERS[tier];
    assert.equal(lines.length >= 8, true, `${tier} line count`);
    for (const [index, line] of lines.entries()) {
      assert.equal(Boolean(String(line.vi || "").trim()), true, `${tier}[${index}] vi`);
      assert.equal(Boolean(String(line.en || "").trim()), true, `${tier}[${index}] en`);
      assert.equal(Boolean(String(line.emoji || "").trim()), true, `${tier}[${index}] emoji`);
    }
  }
});

test("added cheer lines and the de-duplicated low English are present", () => {
  assert.equal(CHEERS.perfect.some((line) => line.vi === "Cơ địa sinh ra làm thủ khoa tiếng Trung!" && line.en === "Pro. Making 7 figs with Chinese soon." && line.emoji === "💸"), true);
  assert.equal(CHEERS.good.some((line) => line.vi === "Cố tí nữa là HSK 9 rồi, tôi tin em!" && line.en === "Kinda mid, try harder." && line.emoji === "💪"), true);
  assert.equal(CHEERS.low.some((line) => line.vi === "Học thế này thì xoá app đi, chịu đấy." && line.en === "Bro got cooked by the characters, gg." && line.emoji === "🪦"), true);
  assert.equal(CHEERS.low.some((line) => line.vi === "Ủa alo? Chữ Hán đang cà khịa bạn đó!" && line.en === "The characters said: not today, bestie."), true);
  assert.equal(CHEERS.low.some((line) => line.en === "Bro got cooked by the characters."), false);
});

test("pickCheer returns a line from the requested tier", () => {
  for (const tier of ["perfect", "good", "low"]) {
    const line = pickCheer(tier, 0);
    assert.equal(CHEERS[tier].some((item) => item.vi === line.vi && item.en === line.en && item.emoji === line.emoji), true);
  }
});
