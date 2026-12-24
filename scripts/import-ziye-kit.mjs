#!/usr/bin/env node
/**
 * Import Ziye v17 Instant JSON and flat-kit zips into public/library/.
 *
 *   node scripts/import-ziye-kit.mjs --bootstrap
 *   node scripts/import-ziye-kit.mjs content/incoming/batch1.zip
 *   node scripts/import-ziye-kit.mjs path/to/story.json
 *
 * Chapter IDs are stable. Existing chapters are never renumbered.
 * Batch 2 uses the planned IDs 82–104.
 */
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { segment, pyOf, linePinyin } from "./lib/text.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const library = path.join(root, "public/library");
const instantPath = path.join(root, "content/incoming/Ziye-v17-Instant.json");
const recoveredPath = path.join(root, "content/base-recovered.json");

const BASE_ORDER = [
  "outside", "cat", "apples", "tomorrow", "rich", "tea",
  "race", "wear", "shore", "time", "suitcase", "gallery",
];

/** Planned IDs from the v17 kits. Empty story.ids in a kit must not renumber these. */
const PLANNED_IDS = {
  "everyday-cat": range(61, 65),
  "book-letter": range(66, 72),
  "midnight-bus": range(73, 81),
  "rainy-umbrella": range(82, 87),
  "seventh-floor-piano": range(88, 95),
  "missing-recipe": range(96, 104),
  "snowy-sunday": range(105, 110),
  "new-classmate-from-abroad": range(111, 117),
  "winter-panda": range(118, 125),
  "wrong-address-parcel": range(126, 134),
  "stars-on-the-roof": range(135, 143),
};

const KIT_ORDER = [
  "everyday-cat", "book-letter", "midnight-bus",
  "rainy-umbrella", "seventh-floor-piano", "missing-recipe",
  "snowy-sunday", "new-classmate-from-abroad", "winter-panda",
  "wrong-address-parcel", "stars-on-the-roof",
];

function range(from, to) {
  return Array.from({ length: to - from + 1 }, (_, i) => from + i);
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function writeJson(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data));
}

function ensureLibrary() {
  for (const dir of ["covers/thumbs", "stories", "audio"]) {
    fs.mkdirSync(path.join(library, dir), { recursive: true });
  }
}

function loadCatalog() {
  const file = path.join(library, "catalog.json");
  if (!fs.existsSync(file)) return { version: 1, stories: [] };
  return readJson(file);
}

function hskNumber(level) {
  const match = String(level || "").match(/(\d+)/);
  return match ? Number(match[1]) : 99;
}

function cleanPrompt(zh) {
  return String(zh || "").replaceAll("/", "");
}

function splitOptions(value) {
  if (Array.isArray(value)) return value.map(String);
  return String(value || "").split("|").map((part) => part.trim()).filter(Boolean);
}

function lexFromInstant(instant) {
  const lex = {};
  for (const [word, entry] of Object.entries(instant.lex || {})) {
    lex[word] = { py: entry.py, vi: entry.vi, en: entry.en || "", clip: null };
  }
  for (const [word, entry] of Object.entries(instant.quizDictionary || {})) {
    if (lex[word]) continue;
    const [py, vi, en] = Array.isArray(entry) ? entry : [entry.py, entry.vi, entry.en];
    lex[word] = { py, vi, en: en || "", clip: null };
  }
  return lex;
}

function mergeLex(lex, dict = {}, wordsEN = {}, quizExtra = {}) {
  for (const [word, entry] of Object.entries(dict || {})) {
    const prev = lex[word] || {};
    lex[word] = {
      py: prev.py || entry.py,
      vi: prev.vi || entry.vi,
      en: prev.en || wordsEN[word] || entry.en || "",
      clip: prev.clip || null,
    };
  }
  for (const [word, en] of Object.entries(wordsEN || {})) {
    if (!lex[word]) lex[word] = { py: "", vi: "", en, clip: null };
    else if (!lex[word].en) lex[word].en = en;
  }
  for (const [word, entry] of Object.entries(quizExtra || {})) {
    if (lex[word]) {
      if (!lex[word].en && Array.isArray(entry)) lex[word].en = entry[2] || "";
      continue;
    }
    if (Array.isArray(entry)) lex[word] = { py: entry[0], vi: entry[1], en: entry[2] || "", clip: null };
    else lex[word] = { py: entry.py, vi: entry.vi, en: entry.en || "", clip: null };
  }
}

function wordsForLine(line, lex) {
  if (Array.isArray(line.words) && line.words.length) {
    return line.words.filter((word) => String(word).trim());
  }
  return segment(line.zh, Object.keys(lex));
}

function normalizeQuestion(raw, en, lex) {
  const zh = cleanPrompt(Array.isArray(raw) ? raw[1] : raw.zh);
  const options = splitOptions(Array.isArray(raw) ? raw[2] : raw.options);
  const optionsVi = splitOptions(Array.isArray(raw) ? raw[6] : raw.optionsVi);
  const optionsEn = splitOptions(en?.options || raw.optionsEn);
  const hints = Array.isArray(raw?.hints) ? raw.hints : [];
  return {
    vi: Array.isArray(raw) ? raw[0] : raw.vi,
    zh,
    en: en?.prompt || raw.en || "",
    options,
    optionsVi: optionsVi.length === options.length ? optionsVi : options.map(() => ""),
    optionsEn: optionsEn.length === options.length ? optionsEn : options.map(() => ""),
    answer: Number(Array.isArray(raw) ? raw[3] : raw.answer),
    evidence: Number(Array.isArray(raw) ? raw[4] : raw.evidence),
    whyVi: Array.isArray(raw) ? raw[5] : raw.whyVi || "",
    whyEn: en?.why || raw.whyEn || "",
    py: hints[0] || linePinyin(segment(zh, Object.keys(lex)), lex),
    optionPy: hints.slice(1),
  };
}

function normalizeChapter(chapter, chapterId, en, lex, audioFor) {
  const lines = (chapter.lines || []).map((line, index) => {
    const words = wordsForLine(line, lex);
    return {
      zh: line.zh,
      vi: line.vi,
      en: line.en || en?.lines?.[index] || "",
      words,
      py: line.py || linePinyin(words, lex),
      audio: audioFor ? audioFor(index) : null,
    };
  });
  const questions = (chapter.questions || []).map((question, index) => {
    const normalized = normalizeQuestion(question, en?.questions?.[index], lex);
    if (Array.isArray(chapter.hints?.[index])) {
      normalized.py = chapter.hints[index][0] || normalized.py;
      normalized.optionPy = chapter.hints[index].slice(1);
    }
    return normalized;
  });
  return {
    id: chapterId,
    title: chapter.title,
    name: chapter.name,
    nameEn: chapter.enName || en?.name || chapter.name,
    theme: chapter.theme || "",
    themeEn: chapter.enTheme || en?.theme || "",
    py: chapter.py || "",
    pattern: chapter.pattern || chapter.note?.[0] || en?.pattern || "",
    tip: chapter.tip || chapter.note?.[1] || "",
    tipEn: chapter.tipEn || en?.tip || "",
    example: chapter.example || chapter.note?.[2] || "",
    exampleVi: chapter.exampleVi || chapter.note?.[3] || "",
    exampleEn: chapter.exampleEn || en?.example || "",
    focus: chapter.focus || [],
    lines,
    questions,
  };
}

function storyRecord(meta, chapters, order) {
  return {
    id: meta.id,
    title: meta.title,
    zh: meta.zh,
    titleEn: meta.en?.title || meta.titleEn || meta.title,
    level: meta.level,
    kind: meta.kind,
    kindEn: meta.en?.kind || meta.kindEn || meta.kind,
    alt: meta.alt || "",
    altEn: meta.en?.alt || meta.altEn || "",
    cover: `covers/${meta.id}.webp`,
    thumb: `covers/thumbs/${meta.id}.webp`,
    chapterIds: chapters.map((chapter) => chapter.id),
    chapterCount: chapters.length,
    order,
    hasAudio: chapters.some((chapter) => chapter.lines.some((line) => line.audio)),
    fallbackCover: Boolean(meta.fallbackCover),
    coverSource: meta.coverSource || "fallback",
  };
}

function assignIds(storyId, chapterCount, catalog, explicitIds) {
  const existing = catalog.stories.find((story) => story.id === storyId);
  if (existing?.chapterIds?.length === chapterCount) return existing.chapterIds;
  if (Array.isArray(explicitIds) && explicitIds.length === chapterCount) return explicitIds;
  if (PLANNED_IDS[storyId]?.length === chapterCount) return PLANNED_IDS[storyId];
  const used = new Set(catalog.stories.flatMap((story) => story.chapterIds));
  // Future kits start after the planned v17 range so existing IDs stay put.
  let next = Math.max(143, ...used, 0) + 1;
  const ids = [];
  while (ids.length < chapterCount) {
    if (!used.has(next)) ids.push(next);
    next += 1;
  }
  return ids;
}

function upsertStory(catalog, record) {
  const index = catalog.stories.findIndex((story) => story.id === record.id);
  if (index >= 0) catalog.stories[index] = { ...catalog.stories[index], ...record };
  else catalog.stories.push(record);
}

function copyFile(from, to) {
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
}

function findKitRoot(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  if (entries.some((entry) => entry.isFile() && entry.name.endsWith(".json") && !entry.name.includes("Instant"))) {
    const storyJson = entries.find((entry) => {
      if (!entry.isFile() || !entry.name.endsWith(".json")) return false;
      try {
        const data = readJson(path.join(dir, entry.name));
        return data && data.story && data.book;
      } catch {
        return false;
      }
    });
    if (storyJson) return dir;
  }
  for (const entry of entries) {
    if (entry.isDirectory()) {
      const found = findKitRoot(path.join(dir, entry.name));
      if (found) return found;
    }
  }
  return null;
}

function unzip(zipPath) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ziye-kit-"));
  execFileSync("unzip", ["-q", zipPath, "-d", dir]);
  return dir;
}

function importStoryPack(pack, catalog, lex, sourceDir, orderHint) {
  const meta = pack.story;
  mergeLex(lex, pack.dict, pack.wordsEN, pack.quizExtra);
  const ids = assignIds(meta.id, pack.book.length, catalog, meta.ids);
  const chapters = pack.book.map((chapter, index) => {
    const chapterNo = String(index + 1).padStart(2, "0");
    return normalizeChapter(chapter, ids[index], pack.chaptersEN?.[index], lex, (lineIndex) => {
      const file = `${meta.id}-c${chapterNo}-s${String(lineIndex + 1).padStart(2, "0")}.mp3`;
      const candidates = sourceDir
        ? [path.join(sourceDir, "audio", file), path.join(sourceDir, "audio", meta.id, file)]
        : [];
      const from = candidates.find((candidate) => fs.existsSync(candidate));
      if (from) {
        copyFile(from, path.join(library, "audio", meta.id, file));
        return `audio/${meta.id}/${file}`;
      }
      const existing = path.join(library, "audio", meta.id, file);
      return fs.existsSync(existing) ? `audio/${meta.id}/${file}` : null;
    });
  });
  const coverFrom = sourceDir ? path.join(sourceDir, "covers", `${meta.id}.webp`) : "";
  let coverSource = "fallback";
  if (coverFrom && fs.existsSync(coverFrom)) {
    copyFile(coverFrom, path.join(library, "covers", `${meta.id}.webp`));
    coverSource = "kit";
  }
  const order = orderHint ?? catalog.stories.length;
  const record = storyRecord({ ...meta, coverSource, fallbackCover: coverSource !== "kit" }, chapters, order);
  writeJson(path.join(library, "stories", `${meta.id}.json`), { id: meta.id, chapters });
  upsertStory(catalog, record);
  console.log(`imported ${meta.id} chapters ${ids[0]}–${ids[ids.length - 1]} audio=${record.hasAudio}`);
}

function importBase(catalog, lex) {
  const instant = readJson(instantPath);
  Object.assign(lex, lexFromInstant(instant));
  const recovered = readJson(recoveredPath).stories;
  const examples = new Map((instant.examples || []).map((example) => [example.story.id, example]));
  BASE_ORDER.forEach((id, order) => {
    const meta = instant.stories.find((story) => story.id === id);
    if (!meta) throw new Error(`Instant JSON missing story ${id}`);
    const example = examples.get(id);
    const sourceChapters = example ? example.book : recovered[id]?.chapters;
    if (!sourceChapters) throw new Error(`No chapter text for ${id}`);
    if (example) mergeLex(lex, example.dict, example.wordsEN, example.quizExtra);
    const ids = meta.ids;
    if (ids.length !== sourceChapters.length) {
      throw new Error(`${id} id count ${ids.length} != chapters ${sourceChapters.length}`);
    }
    const chapters = sourceChapters.map((chapter, index) =>
      normalizeChapter(chapter, ids[index], example?.chaptersEN?.[index], lex, null),
    );
    const recoveredCover = path.join(root, "content/covers", `${id}.webp`);
    const hasRecoveredCover = fs.existsSync(recoveredCover);
    if (hasRecoveredCover) copyFile(recoveredCover, path.join(library, "covers", `${id}.webp`));
    const record = storyRecord(
      { ...meta, fallbackCover: !hasRecoveredCover, coverSource: hasRecoveredCover ? "screenshot" : "fallback" },
      chapters,
      order,
    );
    writeJson(path.join(library, "stories", `${id}.json`), { id, chapters });
    upsertStory(catalog, record);
    console.log(`base ${id} chapters ${ids[0]}–${ids[ids.length - 1]}`);
  });
}

function importPath(target, catalog, lex) {
  const resolved = path.resolve(target);
  if (!fs.existsSync(resolved)) throw new Error(`Not found: ${target}`);
  if (resolved.endsWith(".zip")) {
    const dir = unzip(resolved);
    const kitRoot = findKitRoot(dir);
    if (!kitRoot) throw new Error(`No story JSON found in ${target}`);
    importKitDir(kitRoot, catalog, lex);
    return;
  }
  const data = readJson(resolved);
  if (data.stories && data.lex) {
    importBase(catalog, lex);
    return;
  }
  if (data.story && data.book) {
    importStoryPack(data, catalog, lex, path.dirname(resolved), catalog.stories.length);
    return;
  }
  throw new Error(`Unrecognized import file: ${target}`);
}

function importKitDir(kitRoot, catalog, lex) {
  const manifestFile = path.join(kitRoot, "manifest.json");
  const manifest = fs.existsSync(manifestFile) ? readJson(manifestFile) : null;
  const order = manifest?.integration_order || [];
  const allowed = new Set(order);
  const files = fs.readdirSync(kitRoot).filter((name) => name.endsWith(".json") && !name.startsWith("_"));
  const packs = [];
  for (const name of files) {
    try {
      const data = readJson(path.join(kitRoot, name));
      if (!data?.story || !data?.book) continue;
      if (allowed.size && !allowed.has(data.story.id)) continue;
      if (BASE_ORDER.includes(data.story.id)) continue;
      packs.push(data);
    } catch {
      // Skip non-story JSON such as sentence lists and audits.
    }
  }
  packs.sort((a, b) => {
    const ai = order.indexOf(a.story.id);
    const bi = order.indexOf(b.story.id);
    return (ai < 0 ? 999 : ai) - (bi < 0 ? 999 : bi);
  });
  for (const pack of packs) {
    const orderHint = BASE_ORDER.length + Math.max(0, KIT_ORDER.indexOf(pack.story.id));
    importStoryPack(pack, catalog, lex, kitRoot, orderHint);
  }
}

const STOP_WORDS = new Set("的了是我你他她在有不也很和吗呢吧着过就都这那一".split(""));

function chapterCandidates(chapter, storyHasFocus, lex) {
  if (storyHasFocus) return (chapter.focus || []).filter((word) => word && !STOP_WORDS.has(word));
  const words = [];
  for (const line of chapter.lines) {
    for (const word of line.words) {
      if (!lex[word] || STOP_WORDS.has(word) || words.includes(word)) continue;
      words.push(word);
    }
  }
  return words;
}

function applyCatalogOrder(catalog) {
  const rank = new Map([...BASE_ORDER, ...KIT_ORDER].map((id, index) => [id, index]));
  for (const story of catalog.stories) {
    if (rank.has(story.id)) story.order = rank.get(story.id);
  }
}

function rebuildIndexes(catalog, lex) {
  applyCatalogOrder(catalog);
  catalog.stories.sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
  const vocabOrder = [...catalog.stories].sort(
    (a, b) => hskNumber(a.level) - hskNumber(b.level) || a.order - b.order,
  );
  const introduced = new Set();
  const seenExample = new Set();
  const firstStory = {};
  const firstChapter = {};
  const storyNew = {};
  const chapterNew = {};
  const examples = {};
  const search = [];

  for (const meta of vocabOrder) {
    const story = readJson(path.join(library, "stories", `${meta.id}.json`));
    const storyHasFocus = story.chapters.some((chapter) => (chapter.focus || []).length);
    storyNew[meta.id] = [];
    const searchBits = [
      meta.title, meta.titleEn, meta.zh, meta.kind, meta.kindEn, meta.level,
      pyOf(meta.zh, lex),
    ];
    for (const chapter of story.chapters) {
      searchBits.push(chapter.title, chapter.name, chapter.nameEn, chapter.py, pyOf(chapter.title, lex));
      for (const line of chapter.lines) {
        for (const word of line.words) {
          if (!lex[word] || seenExample.has(word)) continue;
          seenExample.add(word);
          examples[word] = {
            storyId: meta.id,
            chapterId: chapter.id,
            zh: line.zh,
            vi: line.vi,
            en: line.en,
            audio: line.audio,
          };
        }
      }
      const fresh = [];
      for (const word of chapterCandidates(chapter, storyHasFocus, lex)) {
        if (introduced.has(word)) continue;
        introduced.add(word);
        fresh.push(word);
        storyNew[meta.id].push(word);
        firstStory[word] = meta.id;
        firstChapter[word] = chapter.id;
      }
      chapterNew[String(chapter.id)] = fresh;
      chapter.newWords = fresh;
    }
    writeJson(path.join(library, "stories", `${meta.id}.json`), story);
    search.push({ id: meta.id, text: searchBits.filter(Boolean).join(" ") });
  }

  for (const [word, entry] of Object.entries(lex)) {
    if (!entry.py) entry.py = pyOf(word, lex);
  }

  writeJson(path.join(library, "catalog.json"), catalog);
  writeJson(path.join(library, "lex.json"), lex);
  writeJson(path.join(library, "vocab-index.json"), {
    order: vocabOrder.map((story) => story.id),
    firstStory,
    firstChapter,
    storyNew,
    chapterNew,
    examples,
  });
  writeJson(path.join(library, "search-index.json"), search);
}

function makeThumbsAndFallbacks() {
  execFileSync("python3", [path.join(root, "scripts/make-fallback-covers.py")], { stdio: "inherit" });
}

function bootstrap() {
  ensureLibrary();
  const catalog = { version: 1, stories: [] };
  const lex = {};
  // Keep previously imported kit stories if their files are already in the library
  // and the zip is not available on this machine.
  const previous = loadCatalog();
  importBase(catalog, lex);
  const incoming = path.join(root, "content/incoming");
  const zips = ["batch1.zip", "batch2.zip", "batch3-part1.zip", "batch3-part2.zip"]
    .map((name) => path.join(incoming, name))
    .filter((file) => fs.existsSync(file));
  for (const zip of zips) importPath(zip, catalog, lex);
  for (const story of previous.stories) {
    if (catalog.stories.some((item) => item.id === story.id)) continue;
    const file = path.join(library, "stories", `${story.id}.json`);
    if (!fs.existsSync(file)) continue;
    catalog.stories.push(story);
    console.log(`kept existing ${story.id}`);
  }
  const missingKits = KIT_ORDER.filter((id) => !catalog.stories.some((story) => story.id === id));
  if (missingKits.length) {
    throw new Error(`Missing kit stories: ${missingKits.join(", ")}. Place the zip files in content/incoming or pass them to import-kit.`);
  }
  rebuildIndexes(catalog, lex);
  makeThumbsAndFallbacks();
  // Fallback generation may create covers after catalog write; refresh cover flags only.
  console.log(`library ready: ${catalog.stories.length} stories`);
}

function main() {
  const args = process.argv.slice(2);
  ensureLibrary();
  if (args.includes("--bootstrap") || args.length === 0) {
    bootstrap();
    return;
  }
  const catalog = loadCatalog();
  const lexFile = path.join(library, "lex.json");
  const lex = fs.existsSync(lexFile) ? readJson(lexFile) : {};
  if (!catalog.stories.length) importBase(catalog, lex);
  for (const arg of args) importPath(arg, catalog, lex);
  rebuildIndexes(catalog, lex);
  makeThumbsAndFallbacks();
  console.log(`library ready: ${catalog.stories.length} stories`);
}

main();
