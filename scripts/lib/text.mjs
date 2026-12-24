import { pinyin } from "pinyin-pro";

const PUNCT = new Set("，。！？、；：,.!?;:…—～·“”‘’\"'（）()《》〈〉【】[]「」『』 ");

export function isHan(ch) {
  return ch >= "\u4e00" && ch <= "\u9fff";
}

export function segment(zh, dict) {
  const keys = [...dict].sort((a, b) => b.length - a.length);
  const words = [];
  let i = 0;
  while (i < zh.length) {
    const ch = zh[i];
    if (PUNCT.has(ch) || !isHan(ch)) {
      words.push(ch);
      i += 1;
      continue;
    }
    let hit = "";
    for (const key of keys) {
      if (key && zh.startsWith(key, i)) {
        hit = key;
        break;
      }
    }
    if (!hit) hit = ch;
    words.push(hit);
    i += hit.length;
  }
  return words.filter((w) => w.trim() !== "");
}

export function pyOf(word, lex) {
  if (!word || ![...word].some(isHan)) return "";
  const entry = lex[word];
  if (entry?.py) return entry.py;
  return pinyin(word, { toneType: "symbol", type: "array" }).join(" ");
}

export function linePinyin(words, lex) {
  return words.map((w) => pyOf(w, lex)).filter(Boolean).join(" ");
}

export function fold(input) {
  return String(input || "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .toLowerCase()
    .replace(/ü/g, "v")
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, " ")
    .trim();
}
