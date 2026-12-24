import { pinyin } from "pinyin-pro";

export function fold(input: string) {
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

const HAN = /\p{Script=Han}/u;

export function isHan(text: string) {
  return HAN.test(text) || /[\u4e00-\u9fff]/.test(text);
}

export function groupWordUnits(words: string[], dict: Record<string, unknown>) {
  const groups: number[][] = [];
  words.forEach((tok, i) => {
    if (!groups.length || ((dict[tok] || tok === "“") && words[i - 1] !== "“")) groups.push([]);
    groups[groups.length - 1].push(i);
  });
  return groups;
}

type LexLike = Record<string, { py?: string } | undefined>;

const YI_KEEP_NEXT = new Set(["楼", "班", "号", "月", "年", "点"]);
const ZHI_MEASURE_PREV = new Set(["一", "二", "两", "三", "四", "五", "六", "七", "八", "九", "十", "几", "半", "这", "那", "每", "哪"]);
const ZHI_MEASURE_NEXT = ["猫", "狗", "鸟", "脚", "手", "眼", "鞋", "袜", "耳", "小鸟", "小猫", "小狗", "大熊猫"];
const GUO_PREV = new Set(["走", "穿", "经", "通", "度", "跨", "路", "错", "超", "难", "好", "不", "接", "流", "拿", "越", "飞"]);
const GUO_NEXT = ["一条", "马路", "桥", "年", "生日", "周末", "节", "去", "来", "了", "得", "几"];
const DEI_NEXT = ["去", "走", "先", "回", "找", "等", "做", "把", "让", "帮", "买", "看", "吃", "在", "早点", "快点", "做好"];
const DEI_PREV = new Set(["你", "我", "他", "她", "我们", "大家", "今天", "明天", "现在", "还", "总", "真", "就"]);
const DE_COMPLEMENT_PREV = new Set(["笑", "说", "走", "写", "听", "画", "病", "擦", "跑", "飞", "唱", "穿", "吃", "弹", "玩", "累", "高兴", "激动", "过", "长", "学", "做", "看"]);
const DE_COMPLEMENT_NEXT = new Set(["很", "太", "特别", "越", "不", "好", "快", "对", "认真", "干净", "开心", "慢", "重", "高", "少", "多", "高兴", "感动"]);
const DAO_POUR_NEXT = new Set(["一", "杯", "茶", "水", "咖啡", "酒", "奶", "进", "出", "掉", "回", "退"]);
const HUAN_NEXT = new Set(["给", "书", "钱", "回"]);
const KONG_PREV = new Set(["有", "没", "没有", "抽", "腾", "留", "填"]);
const KONG_NEXT = new Set(["儿", "位", "间", "白", "着"]);
const ZHONG_NEXT = ["树", "花", "菜", "草", "果", "苹果", "地", "了"];
const XING_OK = ["不行", "行吗", "就行", "还行", "旅行", "行走", "进行", "步行", "自行", "行李", "行为"];
const HANG_OK = ["银行", "行业", "一行", "排行"];
const ZHANG_NEXT = new Set(["大", "高", "胖", "出", "满", "着"]);
const ZHANG_PREV = new Set(["校", "家", "队", "班", "生"]);

const BUILTIN_PY: Record<string, string> = {
  一: "yī", 不: "bù", 是: "shì", 在: "zài", 会: "huì", 要: "yào", 贵: "guì", 太: "tài", 大: "dà",
  到: "dào", 见: "jiàn", 上: "shàng", 课: "kè", 认: "rèn", 识: "shì", 个: "gè", 次: "cì", 页: "yè",
  位: "wèi", 站: "zhàn", 块: "kuài", 下: "xià", 阵: "zhèn", 列: "liè", 遍: "biàn", 件: "jiàn",
  座: "zuò", 句: "jù", 样: "yàng", 看: "kàn", 唱: "chàng", 楼: "lóu", 班: "bān", 号: "hào",
  月: "yuè", 年: "nián", 点: "diǎn", 天: "tiān", 只: "zhī", 过: "guò", 得: "de", 倒: "dǎo",
  还: "hái", 空: "kōng", 种: "zhǒng", 行: "háng", 长: "cháng", 然: "rán", 好: "hǎo", 想: "xiǎng",
  知: "zhī", 道: "dào", 能: "néng", 有: "yǒu", 去: "qù", 来: "lái", 给: "gěi", 了: "le",
};

function hanNeighborIndex(tokens: string[], index: number, step: number) {
  for (let i = index + step; i >= 0 && i < tokens.length; i += step) {
    if (HAN.test(tokens[i] || "")) return i;
  }
  return -1;
}

function hanNeighbor(tokens: string[], index: number, step: number) {
  const at = hanNeighborIndex(tokens, index, step);
  return at >= 0 ? tokens[at] : "";
}

function atClauseStart(tokens: string[], index: number) {
  for (let i = index - 1; i >= 0; i -= 1) {
    const tok = tokens[i] || "";
    if (HAN.test(tok)) return false;
    if (/[。！？；!?]/.test(tok)) return true;
  }
  return true;
}

function followingHan(tokens: string[], index: number, count: number) {
  const found: string[] = [];
  let at = index;
  while (found.length < count) {
    at = hanNeighborIndex(tokens, at, 1);
    if (at < 0) break;
    found.push(tokens[at]);
  }
  return found;
}

function firstChar(token: string) {
  return [...token][0] || "";
}

function tokenPinyin(token: string, lex: LexLike) {
  if (!token) return "";
  const first = firstChar(token);
  const lexPy = lex[first]?.py || "";
  if (lexPy && toneOf(lexPy)) return lexPy;
  if (BUILTIN_PY[first]) return BUILTIN_PY[first];
  if (lexPy) return lexPy;
  if (lex[token]?.py) return firstSyllable(lex[token]!.py!);
  try {
    return pinyin(first, { toneType: "symbol" }) || "";
  } catch {
    return "";
  }
}

function firstSyllable(py: string) {
  const raw = String(py || "").trim();
  if (!raw) return "";
  const spaced = raw.split(/[\s·/]+/)[0] || raw;
  const match = spaced.match(/[a-züv]+[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]?[a-züv]*/i);
  return (match ? match[0] : spaced).toLowerCase();
}

function toneOf(py: string) {
  const syllable = firstSyllable(py);
  if (/[àèìòùǜ]/.test(syllable)) return 4;
  if (/[áéíóúǘ]/.test(syllable)) return 2;
  if (/[ǎěǐǒǔǚ]/.test(syllable)) return 3;
  if (/[āēīōūǖ]/.test(syllable)) return 1;
  return 0;
}

function startsWithAny(token: string, options: string[]) {
  return options.some((item) => token === item || token.startsWith(item));
}

function resolveDisplayArgs(
  tokenOrWords: string | string[],
  index = 0,
  tokensOrLex?: string[] | LexLike,
  lexArg?: LexLike,
) {
  if (Array.isArray(tokenOrWords)) {
    const tokens = tokenOrWords;
    const lex = (!Array.isArray(tokensOrLex) && tokensOrLex ? tokensOrLex : lexArg) || {};
    return { token: tokens[index] || "", index, tokens, lex };
  }
  const tokens = Array.isArray(tokensOrLex) ? tokensOrLex : [tokenOrWords];
  const lex = lexArg || (!Array.isArray(tokensOrLex) && tokensOrLex ? tokensOrLex : {}) || {};
  return { token: tokenOrWords, index, tokens, lex };
}

function yiPinyin(tokens: string[], index: number, lex: LexLike) {
  const prev = hanNeighbor(tokens, index, -1);
  const next = hanNeighbor(tokens, index, 1);
  if (prev === "第" || prev.endsWith("第") || !next || YI_KEEP_NEXT.has(next) || startsWithAny(next, [...YI_KEEP_NEXT])) {
    return "yī";
  }
  const tone = toneOf(tokenPinyin(next, lex));
  if (tone === 4) return "yí";
  return "yì";
}

function buPinyin(tokens: string[], index: number, lex: LexLike) {
  const next = hanNeighbor(tokens, index, 1);
  if (!next) return "bù";
  return toneOf(tokenPinyin(next, lex)) === 4 ? "bú" : "bù";
}

function polyphonePinyin(token: string, tokens: string[], index: number, lex: LexLike) {
  const prev = hanNeighbor(tokens, index, -1);
  const next = hanNeighbor(tokens, index, 1);
  const ahead = followingHan(tokens, index, 4);
  const next2 = ahead[1] || "";
  const window = `${prev}${token}${next}`;

  if (token === "只") {
    if (ZHI_MEASURE_PREV.has(prev) || startsWithAny(next, ZHI_MEASURE_NEXT) || ZHI_MEASURE_NEXT.includes(next)) return "zhī";
    return "zhǐ";
  }
  if (token === "过") {
    if (atClauseStart(tokens, index) || GUO_PREV.has(prev) || startsWithAny(next, GUO_NEXT) || next === "了" || next2 === "桥") return "guò";
    return "guo";
  }
  if (token === "得") {
    if (next === "到" || startsWithAny(next, ["到", "分", "意"])) return "dé";
    if (DE_COMPLEMENT_PREV.has(prev) || DE_COMPLEMENT_NEXT.has(next)) return "de";
    if (startsWithAny(next, DEI_NEXT) || DEI_PREV.has(prev)) return "děi";
    return lex[token]?.py || "de";
  }
  if (token === "倒") {
    if (DAO_POUR_NEXT.has(next) || (next === "了" && DAO_POUR_NEXT.has(next2)) || (["给", "她", "他", "我"].includes(prev) && (next === "了" || DAO_POUR_NEXT.has(next)))) {
      return "dào";
    }
    return "dǎo";
  }
  if (token === "还") {
    if (HUAN_NEXT.has(next) || startsWithAny(next, ["给", "书", "钱"]) || (next === "了" && next2 && HAN.test(next2))) return "huán";
    return "hái";
  }
  if (token === "空") {
    if (KONG_PREV.has(prev) || KONG_NEXT.has(next)) return "kòng";
    return "kōng";
  }
  if (token === "种") {
    if (next === "了" || startsWithAny(next, ZHONG_NEXT) || ahead.some((item) => startsWithAny(item, ZHONG_NEXT) || ZHONG_NEXT.includes(item))) {
      return "zhòng";
    }
    return "zhǒng";
  }
  if (token === "行") {
    if (XING_OK.some((item) => window.includes(item) || `${token}${next}`.includes(item) || `${prev}${token}`.includes(item))) return "xíng";
    if (HANG_OK.some((item) => window.includes(item) || `${prev}${token}` === item || `${token}${next}` === item) || prev === "一") return "háng";
    return lex[token]?.py || "xíng";
  }
  if (token === "长") {
    if (ZHANG_NEXT.has(next) || ZHANG_PREV.has(prev) || `${prev}${token}` === "生长" || `${token}${next}`.startsWith("大")) return "zhǎng";
    return "cháng";
  }
  return "";
}

export function displayPinyin(tokenOrWords: string | string[], index = 0, tokensOrLex?: string[] | LexLike, lexArg?: LexLike) {
  const { token, index: at, tokens, lex } = resolveDisplayArgs(tokenOrWords, index, tokensOrLex, lexArg);
  if (token === "一") return yiPinyin(tokens, at, lex);
  if (token === "不") return buPinyin(tokens, at, lex);
  const poly = polyphonePinyin(token, tokens, at, lex);
  if (poly) return poly;
  if (token === "看" && tokens[at - 1] === "了" && tokens[at - 2] === "看") return "kan";
  return lex[token]?.py || "";
}

export function hskNumber(level: string) {
  const match = level.match(/(\d+)/);
  return match ? Number(match[1]) : 99;
}

export function matchesQuery(haystack: string, query: string) {
  const hay = fold(haystack);
  const tokens = hay.split(" ").filter(Boolean);
  return fold(query)
    .split(" ")
    .filter(Boolean)
    .every((part) => {
      if (/[\u4e00-\u9fff]/.test(part)) return hay.includes(part);
      return tokens.some((token) => token.startsWith(part));
    });
}
