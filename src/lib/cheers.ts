export type CheerTier = "perfect" | "good" | "low";

export interface CheerLine {
  vi: string;
  en: string;
  emoji: string;
}

export const CHEERS: Record<CheerTier, CheerLine[]> = {
  perfect: [
    { vi: "Đỉnh nóc, kịch trần, bay phấp phới luôn!", en: "You ate and left no crumbs!", emoji: "👑" },
    { vi: "Peak thật sự, không có đối thủ!", en: "Absolute peak. No notes.", emoji: "🔥" },
    { vi: "Keo lỳ quá trời, 100% luôn bà ơi!", en: "100%? You're literally goated.", emoji: "🐐" },
    { vi: "Tuyệt vời ông mặt trời!", en: "Main character energy, fr fr.", emoji: "☀️" },
    { vi: "Bá đạo! Thầy giáo cũng phải gato.", en: "Slay! Even your teacher is jealous.", emoji: "💅" },
    { vi: "Aura +1000, đọc hiểu như người bản xứ!", en: "+1000 aura. Reading like a native.", emoji: "✨" },
    { vi: "Ngầu xỉu, tiếng Trung không làm khó được bạn!", en: "No cap, Chinese is scared of you now.", emoji: "😎" },
    { vi: "Xuất sắc! Lưu ngay vào hồ sơ huyền thoại.", en: "Legendary run. Screenshot this.", emoji: "🏆" },
    { vi: "Cơ địa sinh ra làm thủ khoa tiếng Trung!", en: "Pro. Making 7 figs with Chinese soon.", emoji: "💸" },
  ],
  good: [
    { vi: "Gần chạm đỉnh rồi, cố thêm xíu nữa thôi!", en: "So close to peak, lock in!", emoji: "💪" },
    { vi: "Khá lắm nha, lần sau là 100% liền!", en: "Lowkey cooking. Next round is 100%.", emoji: "🍳" },
    { vi: "Ổn áp đó, ôn lại vài từ là auto đỉnh!", en: "Solid! Review a few words and you're goated.", emoji: "📚" },
    { vi: "Đang lên level đó, đừng dừng lại!", en: "You're leveling up, keep the streak!", emoji: "🚀" },
    { vi: "Không tệ chút nào, mai làm lại cho keo!", en: "Not mid at all. Run it back tomorrow.", emoji: "🔁" },
    { vi: "Có tiến bộ thật sự, aura đang tăng dần!", en: "Real progress, your aura is loading.", emoji: "📈" },
    { vi: "Bình tĩnh, tự tin, lần sau full điểm!", en: "Stay calm, stay locked in, full marks next.", emoji: "🧘" },
    { vi: "Ok ok, đang vào guồng rồi đó!", en: "Okay okay, you're in your bag now!", emoji: "🎒" },
    { vi: "Cố tí nữa là HSK 9 rồi, tôi tin em!", en: "Kinda mid, try harder.", emoji: "💪" },
  ],
  low: [
    { vi: "Ủa alo? Chữ Hán đang cà khịa bạn đó!", en: "The characters said: not today, bestie.", emoji: "💀" },
    { vi: "Hơi khê rồi nha, đọc lại chương này đi!", en: "Kinda cooked. Re-read this chapter, bestie.", emoji: "🫠" },
    { vi: "Cạn lời... nhưng không sao, làm lại liền!", en: "Speechless... but it's fine, run it back.", emoji: "😶" },
    { vi: "Ét o ét! Sổ từ vựng đang gọi tên bạn.", en: "SOS! Your vocab list is calling you.", emoji: "🆘" },
    { vi: "Lần này hơi 'dự án ma' rồi, ôn bài thật đi!", en: "That was giving NPC. Time to actually study.", emoji: "🤖" },
    { vi: "Điểm này hơi mid nha, nhưng chưa phải cuối phim!", en: "Kinda mid, but this isn't the final episode.", emoji: "🎬" },
    { vi: "Ủ tê rồi hả? Thử lại đi, bạn làm được mà!", en: "Feeling numb? Try again, you got this.", emoji: "🙃" },
    { vi: "U là trời, -100 aura! Gỡ lại ngay thôi.", en: "-100 aura. Let's farm it back.", emoji: "😵" },
    { vi: "Học thế này thì xoá app đi, chịu đấy.", en: "Bro got cooked by the characters, gg.", emoji: "🪦" },
  ],
};

const LAST_KEY = "ziye.cheer.last.";

function sessionStore(): Storage | null {
  try {
    return typeof sessionStorage === "undefined" ? null : sessionStorage;
  } catch {
    return null;
  }
}

function readLastIndex(tier: CheerTier): number | null {
  const raw = sessionStore()?.getItem(LAST_KEY + tier);
  if (raw == null || raw === "") return null;
  const index = Number(raw);
  return Number.isInteger(index) ? index : null;
}

function writeLastIndex(tier: CheerTier, index: number) {
  sessionStore()?.setItem(LAST_KEY + tier, String(index));
}

export function cheerTier(correct: number, total: number): CheerTier {
  if (!total || total <= 0) return "low";
  const ratio = correct / total;
  if (ratio === 1) return "perfect";
  if (ratio >= 0.5) return "good";
  return "low";
}

export function pickCheer(tier: CheerTier, seed?: number): CheerLine {
  const lines = CHEERS[tier];
  const last = readLastIndex(tier);
  let index: number;
  if (typeof seed === "number" && Number.isFinite(seed)) {
    index = Math.abs(Math.trunc(seed)) % lines.length;
    if (last !== null && lines.length > 1 && index === last) {
      index = (index + 1) % lines.length;
    }
  } else {
    const choices = lines.map((_, i) => i).filter((i) => last === null || lines.length === 1 || i !== last);
    index = choices[Math.floor(Math.random() * choices.length)] ?? 0;
  }
  writeLastIndex(tier, index);
  return lines[index];
}
