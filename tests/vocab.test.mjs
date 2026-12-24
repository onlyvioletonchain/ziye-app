import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const index = JSON.parse(fs.readFileSync(new URL("../public/library/vocab-index.json", import.meta.url)));
const catalog = JSON.parse(fs.readFileSync(new URL("../public/library/catalog.json", import.meta.url)));

test("a new word is introduced only once, in the earliest HSK story", () => {
  const seen = new Set();
  for (const storyId of index.order) {
    for (const word of index.storyNew[storyId]) {
      assert.equal(seen.has(word), false, `${word} repeated in ${storyId}`);
      seen.add(word);
      assert.equal(index.firstStory[word], storyId);
    }
  }
  assert.ok(seen.size > 100);
});

test("vocab order is lower HSK first, then catalog order", () => {
  const byId = Object.fromEntries(catalog.stories.map((story) => [story.id, story]));
  const hsk = (id) => Number(String(byId[id].level).match(/\d+/)[0]);
  for (let i = 1; i < index.order.length; i += 1) {
    const prev = index.order[i - 1];
    const next = index.order[i];
    assert.ok(hsk(prev) < hsk(next) || (hsk(prev) === hsk(next) && byId[prev].order <= byId[next].order));
  }
});

test("cat chapter 1 uses the live focus list", () => {
  assert.deepEqual(index.chapterNew["0"], ["你", "我", "叫", "喜欢", "猫", "名字", "看看", "想", "现在"]);
});

test("original stories keep the live first-appearance word lists", () => {
  assert.equal(index.storyNew.cat.length, 116);
  assert.equal(index.storyNew.outside.length, 56);
  assert.equal(index.storyNew.gallery.length, 137);
});
