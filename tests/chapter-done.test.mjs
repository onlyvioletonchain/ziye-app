import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const reader = fs.readFileSync(new URL("../src/pages/ReaderPage.tsx", import.meta.url), "utf8");
const quiz = fs.readFileSync(new URL("../src/pages/QuizPage.tsx", import.meta.url), "utf8");

test("ReaderPage does not mark a chapter done", () => {
  assert.equal(reader.includes("done:"), false);
  assert.match(reader, /store\.checkIn\(\)/);
});

test("QuizPage marks a chapter done only after a full non-retry round", () => {
  assert.match(quiz, /if \(!retryMode\) \{[\s\S]*store\.setValue\(`done:\$\{chapter\.id\}`, "1"\);/);
  assert.equal((quiz.match(/done:/g) || []).length, 1);
});
