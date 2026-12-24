export type CheerTier = "perfect" | "good" | "low";

export interface CheerLine {
  vi: string;
  en: string;
  emoji: string;
}

export const CHEERS: Record<CheerTier, CheerLine[]> = {
  perfect: [
    { vi: "Cơ địa sinh ra làm thủ khoa tiếng Trung!", en: "Pro, make 7 figs with Chinese soon.", emoji: "💸" },
  ],
  good: [
    { vi: "Cố tí nữa là HSK 9 rồi, tôi tin em!", en: "Kinda mid, try harder.", emoji: "💪" },
  ],
  low: [
    { vi: "Học thế này thì xoá app đi, chịu đấy.", en: "Bro got cooked by the characters, gg.", emoji: "🪦" },
  ],
};

export function cheerTier(correct: number, total: number): CheerTier {
  if (!total || total <= 0) return "low";
  const ratio = correct / total;
  if (ratio === 1) return "perfect";
  if (ratio >= 0.5) return "good";
  return "low";
}

export function pickCheer(tier: CheerTier): CheerLine {
  return CHEERS[tier][0];
}
