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

export function isHan(text: string) {
  return /[\u4e00-\u9fff]/.test(text);
}

export function groupWordUnits(words: string[], dict: Record<string, unknown>) {
  const groups: number[][] = [];
  words.forEach((tok, i) => {
    if (!groups.length || ((dict[tok] || tok === "“") && words[i - 1] !== "“")) groups.push([]);
    groups[groups.length - 1].push(i);
  });
  return groups;
}

export function displayPinyin(words: string[], index: number, dict: Record<string, { py?: string } | undefined>) {
  const token = words[index];
  const next = words[index + 1];
  if (token === "一") return ["个", "看", "件", "座", "句", "唱"].includes(next) ? "yí" : "yì";
  if (token === "不" && ["是", "在", "下雨"].includes(next)) return "bú";
  if (token === "看" && words[index - 1] === "了" && words[index - 2] === "看") return "kan";
  return dict[token]?.py || "";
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
