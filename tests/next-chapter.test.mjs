import test from "node:test";
import assert from "node:assert/strict";
import { nextChapterAfter, quizFinishPath } from "../src/lib/nextChapter.ts";

const chapters = [{ id: 0 }, { id: 1 }, { id: 2 }];

test("nextChapterAfter follows the story pack chapters array order", () => {
  assert.deepEqual(nextChapterAfter(chapters, 0), { id: 1 });
  assert.deepEqual(nextChapterAfter(chapters, "1"), { id: 2 });
  assert.equal(nextChapterAfter(chapters, 2), null);
});

test("nextChapterAfter uses array order even when ids are not sequential", () => {
  const packed = [{ id: 82 }, { id: 90 }, { id: 85 }];
  assert.deepEqual(nextChapterAfter(packed, 82), { id: 90 });
  assert.deepEqual(nextChapterAfter(packed, 90), { id: 85 });
  assert.equal(nextChapterAfter(packed, 85), null);
});

test("nextChapterAfter returns null for a missing chapter or empty list", () => {
  assert.equal(nextChapterAfter(chapters, 99), null);
  assert.equal(nextChapterAfter([], 0), null);
});

test("quizFinishPath opens the next reader chapter or the story page on the last chapter", () => {
  assert.equal(quizFinishPath("cat", chapters, 0), "/read/cat/1");
  assert.equal(quizFinishPath("cat", chapters, "1"), "/read/cat/2");
  assert.equal(quizFinishPath("cat", chapters, 2), "/story/cat");
  assert.equal(quizFinishPath("cat", chapters, 99), "/story/cat");
});
