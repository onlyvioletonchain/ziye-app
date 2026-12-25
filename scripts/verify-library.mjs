#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const library = path.join(root, "public/library");
const catalog = JSON.parse(fs.readFileSync(path.join(library, "catalog.json"), "utf8"));

const problems = [];
let sentences = 0;
let withAudio = 0;
const covers = [];

if (catalog.stories.length !== 28) problems.push(`expected 28 stories, got ${catalog.stories.length}`);

for (const story of catalog.stories) {
  const cover = path.join(library, story.cover);
  const thumb = path.join(library, story.thumb);
  if (!fs.existsSync(cover) || fs.statSync(cover).size === 0) problems.push(`missing cover ${story.cover}`);
  if (!fs.existsSync(thumb) || fs.statSync(thumb).size === 0) problems.push(`missing thumb ${story.thumb}`);
  covers.push(story.id);

  const pack = JSON.parse(fs.readFileSync(path.join(library, "stories", `${story.id}.json`), "utf8"));
  for (const chapter of pack.chapters) {
    for (const [index, line] of chapter.lines.entries()) {
      sentences += 1;
      if (!line.audio) {
        problems.push(`${story.id} ch${chapter.id} line ${index + 1} missing audio`);
        continue;
      }
      const file = path.join(library, line.audio);
      if (!fs.existsSync(file) || fs.statSync(file).size === 0) {
        problems.push(`${story.id} ch${chapter.id} line ${index + 1} missing file ${line.audio}`);
        continue;
      }
      withAudio += 1;
    }
  }
}

const v17 = fs.readdirSync(path.join(library, "audio/v17")).filter((name) => name.endsWith(".mp3"));
if (v17.length !== 509) problems.push(`expected 509 v17 mp3s, got ${v17.length}`);

const report = {
  stories: catalog.stories.length,
  covers: covers.length,
  sentences,
  withAudio,
  coverage: sentences ? `${((withAudio / sentences) * 100).toFixed(2)}%` : "0%",
  v17mp3: v17.length,
  problems,
};
console.log(JSON.stringify(report, null, 2));
if (problems.length) process.exit(1);
