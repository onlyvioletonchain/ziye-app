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
