import test from "node:test";
import assert from "node:assert/strict";
import {
  clearQuizProgress,
  isValidQuizProgress,
  loadQuizProgress,
  quizProgressKey,
  saveQuizProgress,
} from "../src/lib/quizProgress.ts";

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

const midRound = {
  cursor: 2,
  correct: 2,
  wrong: [],
  queue: [0, 1, 2, 3, 4],
  picked: null,
  questionCount: 5,
};

test("quiz progress keys are local and chapter-specific", () => {
  assert.equal(quizProgressKey(12), "ziye.quizProgress.12");
  assert.equal(quizProgressKey("63"), "ziye.quizProgress.63");
});

test("save and restore resume at the unanswered question with prior answers counted", () => {
  const storage = memoryStorage();
  saveQuizProgress(0, midRound, storage);
  assert.deepEqual(loadQuizProgress(0, 5, storage), midRound);
  assert.equal(loadQuizProgress(1, 5, storage), null);
});

test("restore keeps a picked answer on the question the user left", () => {
  const storage = memoryStorage();
  const saved = {
    cursor: 1,
    correct: 1,
    wrong: [0],
    queue: [0, 1, 2],
    picked: 2,
    questionCount: 3,
  };
  saveQuizProgress(8, saved, storage);
  assert.deepEqual(loadQuizProgress(8, 3, storage), saved);
});

test("restore keeps a randomized question order", () => {
  const storage = memoryStorage();
  const saved = {
    cursor: 2,
    correct: 1,
    wrong: [4],
    queue: [4, 0, 2, 1, 3],
    picked: null,
    questionCount: 5,
  };
  saveQuizProgress(3, saved, storage);
  assert.deepEqual(loadQuizProgress(3, 5, storage)?.queue, [4, 0, 2, 1, 3]);
});

test("count mismatch discards saved progress and starts fresh", () => {
  const storage = memoryStorage();
  saveQuizProgress(0, midRound, storage);
  assert.equal(loadQuizProgress(0, 6, storage), null);
  assert.equal(storage.getItem(quizProgressKey(0)), null);
});

test("invalid saved progress is discarded", () => {
  const storage = memoryStorage({
    [quizProgressKey(0)]: "{not json",
  });
  assert.equal(loadQuizProgress(0, 5, storage), null);
  assert.equal(isValidQuizProgress({ ...midRound, cursor: 9 }, 5), false);
  assert.equal(isValidQuizProgress({ ...midRound, queue: [0, 1, 2] }, 5), false);
});

test("clearQuizProgress removes the chapter key after a finished round", () => {
  const storage = memoryStorage();
  saveQuizProgress(0, midRound, storage);
  clearQuizProgress(0, storage);
  assert.equal(loadQuizProgress(0, 5, storage), null);
});
