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

test("every tier has 8 bilingual lines with emoji", () => {
  for (const tier of ["perfect", "good", "low"]) {
    const lines = CHEERS[tier];
    assert.equal(lines.length, 8, `${tier} line count`);
    for (const [index, line] of lines.entries()) {
      assert.equal(Boolean(String(line.vi || "").trim()), true, `${tier}[${index}] vi`);
      assert.equal(Boolean(String(line.en || "").trim()), true, `${tier}[${index}] en`);
      assert.equal(Boolean(String(line.emoji || "").trim()), true, `${tier}[${index}] emoji`);
    }
  }
});

test("pickCheer returns a line from the requested tier", () => {
  for (const tier of ["perfect", "good", "low"]) {
    const line = pickCheer(tier, 0);
    assert.equal(CHEERS[tier].some((item) => item.vi === line.vi && item.en === line.en && item.emoji === line.emoji), true);
  }
});
