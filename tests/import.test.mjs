import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = new URL("../public/library/", import.meta.url);
const catalog = JSON.parse(fs.readFileSync(new URL("catalog.json", root)));

test("library ships 28 stories and keeps stable chapter IDs", () => {
  assert.equal(catalog.stories.length, 28);
  const ids = catalog.stories.flatMap((story) => story.chapterIds);
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual([...ids].sort((a, b) => a - b), Array.from({ length: 185 }, (_, i) => i));
  assert.deepEqual(catalog.stories.find((story) => story.id === "cat").chapterIds, [0, 1, 2]);
  assert.deepEqual(catalog.stories.find((story) => story.id === "everyday-cat").chapterIds, [61, 62, 63, 64, 65]);
  assert.deepEqual(catalog.stories.find((story) => story.id === "rainy-umbrella").chapterIds, [82, 83, 84, 85, 86, 87]);
  assert.deepEqual(catalog.stories.find((story) => story.id === "seventh-floor-piano").chapterIds, [88, 89, 90, 91, 92, 93, 94, 95]);
  assert.deepEqual(catalog.stories.find((story) => story.id === "missing-recipe").chapterIds, [96, 97, 98, 99, 100, 101, 102, 103, 104]);
  assert.equal(catalog.stories.find((story) => story.id === "stars-on-the-roof").chapterIds.at(-1), 143);
  assert.deepEqual(catalog.stories.find((story) => story.id === "little-dog-seaside-trip").chapterIds, [144, 145, 146, 147, 148, 149, 150]);
  assert.equal(catalog.stories.find((story) => story.id === "backpack-at-security").chapterIds.at(-1), 184);
  assert.deepEqual(
    catalog.stories.map((story) => story.id),
    [
      "outside", "cat", "apples", "tomorrow", "rich", "tea", "race", "wear", "shore", "time", "suitcase", "gallery",
      "everyday-cat", "book-letter", "midnight-bus",
      "rainy-umbrella", "seventh-floor-piano", "missing-recipe",
      "snowy-sunday", "new-classmate-from-abroad", "winter-panda", "wrong-address-parcel", "stars-on-the-roof",
      "little-dog-seaside-trip", "high-speed-train-north", "library-study-club", "project-office-internship", "backpack-at-security",
    ],
  );
});

test("every story has a sharp cover and Lin sentence audio for every line", () => {
  for (const story of catalog.stories) {
    assert.equal(story.hasAudio, true, `${story.id} should have Lin audio`);
    const pack = JSON.parse(fs.readFileSync(new URL(`stories/${story.id}.json`, root)));
    for (const chapter of pack.chapters) {
      for (const line of chapter.lines) {
        assert.ok(line.zh && line.vi && line.en, `${story.id} missing translation`);
        assert.ok(line.audio, `${story.id} missing audio`);
        const file = path.join(root.pathname, line.audio);
        assert.ok(fs.existsSync(file), `${story.id} missing file ${line.audio}`);
        assert.ok(fs.statSync(file).size > 0, `${story.id} empty audio ${line.audio}`);
      }
    }
    assert.ok(fs.existsSync(path.join(root.pathname, story.cover)));
    assert.ok(fs.existsSync(path.join(root.pathname, story.thumb)));
  }
  const v17 = fs.readdirSync(path.join(root.pathname, "audio/v17")).filter((name) => name.endsWith(".mp3"));
  assert.equal(v17.length, 509);
});
