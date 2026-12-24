import test from "node:test";
import assert from "node:assert/strict";
import { computeStreak, localDateKey, monthCells } from "../shared/streak.mjs";

test("local date key uses the requested timezone", () => {
  const date = new Date("2026-12-24T01:30:00Z");
  assert.equal(localDateKey(date, "UTC"), "2026-12-24");
  assert.equal(localDateKey(date, "America/Los_Angeles"), "2026-12-23");
});

test("streak counts consecutive studied days and ignores gaps", () => {
  const today = "2026-12-24";
  const streak = computeStreak(["2026-12-20", "2026-12-22", "2026-12-23", "2026-12-24"], today);
  assert.equal(streak.current, 3);
  assert.equal(streak.best, 3);
  assert.equal(streak.studied, 4);
});

test("streak stays alive through yesterday and resets after a missed day", () => {
  assert.equal(computeStreak(["2026-12-22", "2026-12-23"], "2026-12-24").current, 2);
  assert.equal(computeStreak(["2026-12-21", "2026-12-22"], "2026-12-24").current, 0);
});

test("month calendar is Monday-first", () => {
  const cells = monthCells(2026, 12);
  assert.equal(cells[0], null); // 1 Dec 2026 is Tuesday, so Monday is empty
  assert.equal(cells[1], "2026-12-01");
  assert.equal(cells.filter(Boolean).length, 31);
});
