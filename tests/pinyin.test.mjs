import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { displayPinyin } from "../src/lib/text.ts";

const root = new URL("../public/library/", import.meta.url);
const lex = JSON.parse(fs.readFileSync(new URL("lex.json", root)));
const catalog = JSON.parse(fs.readFileSync(new URL("catalog.json", root)));
const HAN = /\p{Script=Han}/u;
const HANZI_IN_PY = /[\u4e00-\u9fff]/;

function loadStory(id) {
  return JSON.parse(fs.readFileSync(new URL(`stories/${id}.json`, root)));
}

function allChapters() {
  return catalog.stories.flatMap((story) => loadStory(story.id).chapters.map((chapter) => ({ storyId: story.id, chapter })));
}

function findLine(storyId, chapterId, snippet) {
  const chapter = loadStory(storyId).chapters.find((item) => item.id === chapterId);
  const line = chapter.lines.find((item) => item.zh.includes(snippet));
  assert.ok(line, `${storyId} ch${chapterId} missing ${snippet}`);
  return line;
}

function readingAt(line, token, occurrence = 0) {
  let seen = 0;
  for (let i = 0; i < line.words.length; i += 1) {
    if (line.words[i] !== token) continue;
    if (seen === occurrence) return displayPinyin(token, i, line.words, lex);
    seen += 1;
  }
  assert.fail(`token ${token} #${occurrence} not in ${line.zh}`);
}

test("displayPinyin keeps the old words/index/lex call signature", () => {
  const line = findLine("book-letter", 67, "去一次");
  const index = line.words.indexOf("一");
  assert.equal(displayPinyin(line.words, index, lex), "yí");
});

test("一 and 不 sandhi match representative live sentences", () => {
  assert.equal(readingAt(findLine("book-letter", 67, "去一次"), "一"), "yí");
  assert.equal(readingAt(findLine("new-classmate-from-abroad", 111, "第一天"), "一"), "yī");
  assert.equal(readingAt(findLine("seventh-floor-piano", 92, "来到一楼"), "一"), "yī");
  assert.equal(readingAt(findLine("missing-recipe", 96, "不太好"), "不"), "bú");
  assert.equal(readingAt(findLine("everyday-cat", 63, "不会来"), "不"), "bú");
  assert.equal(readingAt(findLine("gallery", 55, "不要让老板"), "不"), "bú");
  assert.equal(readingAt(findLine("new-classmate-from-abroad", 115, "不贵"), "不"), "bú");
  assert.equal(readingAt(findLine("cat", 0, "一只小猫坐"), "一"), "yì");
  assert.equal(readingAt(findLine("book-letter", 67, "说不出来"), "不"), "bù");
});

test("polyphone rules match real library sentences", () => {
  assert.equal(readingAt(findLine("cat", 0, "一只小猫坐"), "只"), "zhī");
  assert.equal(readingAt(findLine("book-letter", 69, "他只知道"), "只"), "zhǐ");
  assert.equal(readingAt(findLine("outside", 6, "四只脚"), "只"), "zhī");

  assert.equal(readingAt(findLine("book-letter", 66, "去过的书店"), "过"), "guo");
  assert.equal(readingAt(findLine("book-letter", 70, "过了一会儿"), "过"), "guò");
  assert.equal(readingAt(findLine("suitcase", 47, "过了桥"), "过"), "guò");
  assert.equal(readingAt(findLine("midnight-bus", 80, "过生日"), "过"), "guò");

  assert.equal(readingAt(findLine("book-letter", 67, "笑得很开心"), "得"), "de");
  assert.equal(readingAt(findLine("midnight-bus", 79, "你得在午夜"), "得"), "děi");
  assert.equal(readingAt(findLine("stars-on-the-roof", 143, "得先做好准备"), "得"), "děi");
  assert.equal(readingAt(findLine("gallery", 59, "重新得到"), "得"), "dé");

  assert.equal(readingAt(findLine("book-letter", 68, "倒了一杯茶"), "倒"), "dào");
  assert.equal(readingAt(findLine("shore", 37, "小树倒了"), "倒"), "dǎo");

  assert.equal(readingAt(findLine("book-letter", 66, "这封信还在书里"), "还"), "hái");
  assert.equal(readingAt(findLine("rainy-umbrella", 83, "还给她"), "还"), "huán");

  assert.equal(readingAt(findLine("gallery", 52, "空画框"), "空"), "kōng");
  assert.equal(readingAt(findLine("wrong-address-parcel", 129, "才有空"), "空"), "kòng");

  assert.equal(readingAt(findLine("book-letter", 67, "一种说不出来"), "种"), "zhǒng");
  assert.equal(readingAt(findLine("wrong-address-parcel", 131, "种着两棵树"), "种"), "zhòng");

  assert.equal(readingAt(findLine("midnight-bus", 78, "一行字"), "行"), "háng");
  assert.equal(displayPinyin("行", 1, ["不", "行"], lex), "xíng");
  assert.equal(displayPinyin("行", 1, ["银", "行"], { 行: { py: "háng" }, 银: { py: "yín" } }), "háng");

  assert.equal(readingAt(findLine("rainy-umbrella", 84, "很长时间"), "长"), "cháng");
  assert.equal(displayPinyin("长", 0, ["长", "大"], { 长: { py: "cháng" }, 大: { py: "dà" } }), "zhǎng");
});

test("no py field in any of the 144 chapters contains Hanzi", () => {
  const chapters = allChapters();
  assert.equal(chapters.length, 144);
  for (const { storyId, chapter } of chapters) {
    assert.equal(HANZI_IN_PY.test(chapter.py || ""), false, `${storyId} ch${chapter.id} title py`);
    for (const line of chapter.lines) {
      assert.equal(HANZI_IN_PY.test(line.py || ""), false, `${storyId} ch${chapter.id} line py ${line.py}`);
    }
    for (const question of chapter.questions) {
      assert.equal(HANZI_IN_PY.test(question.py || ""), false, `${storyId} ch${chapter.id} question py`);
      for (const py of question.optionPy || []) {
        assert.equal(HANZI_IN_PY.test(py || ""), false, `${storyId} ch${chapter.id} option py ${py}`);
      }
    }
  }
});

test("every CJK token in all 144 chapters exists in lex.json", () => {
  const missing = [];
  for (const { storyId, chapter } of allChapters()) {
    for (const line of chapter.lines) {
      for (const token of line.words) {
        if (HAN.test(token) && !lex[token]) missing.push(`${storyId} ch${chapter.id} ${token} in ${line.zh}`);
      }
    }
  }
  assert.deepEqual(missing, []);
  assert.equal(lex["然"]?.py, "rán");
});

test("every quiz question in all 144 chapters has complete optionsVi", () => {
  let questions = 0;
  for (const { storyId, chapter } of allChapters()) {
    for (const question of chapter.questions) {
      questions += 1;
      assert.equal(Array.isArray(question.optionsVi), true, `${storyId} ch${chapter.id} missing optionsVi`);
      assert.equal(question.optionsVi.length, question.options.length, `${storyId} ch${chapter.id} optionsVi length`);
      for (const [index, text] of question.optionsVi.entries()) {
        assert.equal(Boolean(String(text || "").trim()), true, `${storyId} ch${chapter.id} empty optionsVi[${index}]`);
      }
    }
  }
  assert.equal(questions, 720);
});

test("gallery chapter 55 pinyin is fully romanized", () => {
  const chapter = loadStory("gallery").chapters.find((item) => item.id === 55);
  assert.equal(chapter.title, "不愿说的名字");
  assert.equal(chapter.py, "bù yuàn shuō de míngzi");
});
