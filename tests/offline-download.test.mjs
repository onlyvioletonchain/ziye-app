import test from "node:test";
import assert from "node:assert/strict";
import { wordClipUrl } from "../src/lib/speech.ts";
import {
  collectRuntimeShellUrls,
  collectStoryOfflineUrls,
  collectWordClipUrls,
  parseAssetUrlsFromHtml,
  parseFontUrlsFromCss,
  requiredDownloadSucceeded,
} from "../src/lib/offlineDownload.ts";

const story = {
  id: "cat",
  chapters: [
    {
      id: 0,
      title: "你好",
      name: "Chào",
      nameEn: "Hello",
      theme: "",
      themeEn: "",
      py: "",
      pattern: "",
      tip: "",
      tipEn: "",
      example: "",
      exampleVi: "",
      exampleEn: "",
      focus: ["你"],
      newWords: ["你"],
      lines: [
        { zh: "你好！", vi: "", en: "", words: ["你", "好", "！"], py: "", audio: "audio/v17/ch0-s1.mp3" },
        { zh: "我叫小月。", vi: "", en: "", words: ["我", "叫", "小月"], py: "", audio: "audio/v17/ch0-s2.mp3" },
      ],
      questions: [
        {
          vi: "",
          zh: "她叫什么名字？",
          en: "",
          options: ["小月"],
          optionsVi: [],
          optionsEn: [],
          answer: 0,
          evidence: 0,
          whyVi: "",
          whyEn: "",
          py: "",
          optionPy: [],
          tokens: ["她", "叫"],
        },
      ],
      quizVocab: {
        她: { py: "tā", vi: "", en: "", clip: "/words-lin/22905_74c481.mp3", version: "039a610704552afb" },
      },
    },
  ],
};

const lex = {
  你: { py: "nǐ", vi: "", en: "", clip: "/words-lin/20320_6ec790.mp3", version: "646c3e5e72f9b1a2" },
  好: { py: "hǎo", vi: "", en: "", clip: "/words-lin/22909_68c78e6f.mp3", version: "9ea3d477c8572b92" },
  我: { py: "wǒ", vi: "", en: "", clip: "/words-lin/25105_77c792.mp3", version: "80292154e8b4d01e" },
  叫: { py: "jiào", vi: "", en: "", clip: "/words-lin/21483_6a69c3a06f.mp3", version: "08f55dee9ad287ea" },
  小月: { py: "Xiǎoyuè", vi: "", en: "", clip: "/words-lin/23567-26376_7869c78e6f7975c3a8.mp3", version: "a701107ae430a709" },
};

const catalog = {
  version: 1,
  stories: [
    {
      id: "cat",
      title: "Mèo",
      zh: "猫",
      titleEn: "Cat",
      level: "HSK 1",
      kind: "",
      kindEn: "",
      alt: "",
      altEn: "",
      cover: "covers/cat.webp",
      thumb: "thumbs/cat.webp",
      chapterIds: [0],
      chapterCount: 1,
      order: 1,
      hasAudio: true,
      fallbackCover: false,
    },
  ],
};

test("word clip URLs use the same helper as the reader", () => {
  assert.equal(wordClipUrl(lex.你), "/words-lin/20320_6ec790.mp3?v=646c3e5e72f9b1a2");
  const urls = collectWordClipUrls(story, lex);
  assert.equal(urls.includes("/words-lin/20320_6ec790.mp3?v=646c3e5e72f9b1a2"), true);
  assert.equal(urls.includes("/words-lin/22905_74c481.mp3?v=039a610704552afb"), true);
  assert.equal(urls.some((url) => url.includes("missing")), false);
});

test("download URL plan includes story JSON, sentence audio, Lin clips, shell, fonts, and tones", () => {
  const plan = collectStoryOfflineUrls({ storyId: "cat", story, catalog, lex });
  assert.equal(plan.storyJson, "/library/stories/cat.json");
  assert.deepEqual(plan.sentenceAudio, ["/library/audio/v17/ch0-s1.mp3", "/library/audio/v17/ch0-s2.mp3"]);
  assert.equal(plan.extras.includes("/library/catalog.json"), true);
  assert.equal(plan.extras.includes("/library/covers/cat.webp"), true);
  assert.equal(plan.shell.includes("/"), true);
  assert.equal(plan.shell.includes("/manifest.webmanifest"), true);
  assert.equal(plan.shell.includes("/fonts/ziye-sc.woff"), true);
  assert.equal(plan.shell.includes("/tones/0.mp3"), true);
  assert.equal(plan.shell.includes("/tones/4.mp3"), true);
});

test("story is ready only when JSON and every sentence clip succeeded", () => {
  const plan = collectStoryOfflineUrls({ storyId: "cat", story, catalog, lex });
  const partial = new Set([plan.storyJson, plan.sentenceAudio[0]]);
  assert.equal(requiredDownloadSucceeded(plan, partial), false);
  const complete = new Set([plan.storyJson, ...plan.sentenceAudio]);
  assert.equal(requiredDownloadSucceeded(plan, complete), true);
});

test("index.html and CSS parsers collect hashed assets and font files", () => {
  const html = `
    <link rel="stylesheet" href="/assets/index-abc.css">
    <script type="module" src="/assets/index-xyz.js"></script>
    <link rel="manifest" href="/manifest.webmanifest">
  `;
  assert.deepEqual(parseAssetUrlsFromHtml(html), ["/assets/index-xyz.js", "/assets/index-abc.css"]);
  const css = `@font-face{src:url("/fonts/ziye-sc.woff")} @font-face{src:url(/assets/noto.woff2)}`;
  assert.deepEqual(parseFontUrlsFromCss(css, "/assets/index-abc.css"), ["/fonts/ziye-sc.woff", "/assets/noto.woff2"]);
});

test("runtime shell collection reads built assets from index.html", async () => {
  const fetchImpl = async (url) => {
    if (url === "/") {
      return { ok: true, text: async () => `<script src="/assets/app.js"></script><link href="/assets/app.css" rel="stylesheet">` };
    }
    if (url === "/assets/app.css") {
      return { ok: true, text: async () => `src:url("/assets/han.woff2")` };
    }
    return { ok: false, text: async () => "" };
  };
  const urls = await collectRuntimeShellUrls(fetchImpl);
  assert.equal(urls.includes("/assets/app.js"), true);
  assert.equal(urls.includes("/assets/app.css"), true);
  assert.equal(urls.includes("/assets/han.woff2"), true);
});
