import { useState } from "react";
import { t } from "../i18n";
import { cheerTier, pickCheer } from "../lib/cheers";
import type { Lang } from "../types";

export default function CheerCard({
  correct,
  total,
  lang,
  compact = false,
}: {
  correct: number;
  total: number;
  lang: Lang;
  compact?: boolean;
}) {
  const copy = t(lang);
  const [cheer] = useState(() => pickCheer(cheerTier(correct, total)));
  const main = lang === "en" ? cheer.en : cheer.vi;
  const sub = lang === "en" ? cheer.vi : cheer.en;

  return (
    <div className={compact ? "cheer-card compact" : "cheer-card"} role="status">
      <span className="cheer-label">{copy.vibeCheck}</span>
      <span className="cheer-emoji" aria-hidden="true">{cheer.emoji}</span>
      <p className="cheer-main">{main}</p>
      <p className="cheer-sub">{sub}</p>
    </div>
  );
}
