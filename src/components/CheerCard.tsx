import { useState } from "react";
import { t } from "../i18n";
import { cheerTier, pickCheer, type CheerTier } from "../lib/cheers";
import { mediaUrl } from "../lib/media";
import type { Lang } from "../types";

const SPARKS = [
  { dx: "-34px", dy: "-28px", delay: "0s" },
  { dx: "32px", dy: "-30px", delay: ".06s" },
  { dx: "-40px", dy: "8px", delay: ".1s" },
  { dx: "38px", dy: "10px", delay: ".14s" },
  { dx: "-18px", dy: "-40px", delay: ".04s" },
  { dx: "16px", dy: "-42px", delay: ".08s" },
  { dx: "-28px", dy: "26px", delay: ".12s" },
  { dx: "26px", dy: "28px", delay: ".16s" },
];

function pillFor(tier: CheerTier, copy: ReturnType<typeof t>) {
  if (tier === "perfect") return copy.cheerPerfect;
  if (tier === "good") return copy.cheerGood;
  return copy.cheerLow;
}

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
  const tier = cheerTier(correct, total);
  const [cheer, setCheer] = useState(() => pickCheer(tier));
  const [artFailed, setArtFailed] = useState(false);
  const main = lang === "en" ? cheer.en : cheer.vi;
  const sub = lang === "en" ? cheer.vi : cheer.en;
  const pct = total > 0 ? Math.round((correct / total) * 100) : 0;
  const artSrc = mediaUrl(`cheers/${tier}.webp`);

  return (
    <div className={compact ? "cheer-card compact" : "cheer-card"} data-tier={tier} role="status">
      <button
        type="button"
        className="cheer-shuffle"
        aria-label={copy.cheerShuffle}
        onClick={() => setCheer(pickCheer(tier))}
      >
        🔄
      </button>
      <span className="cheer-pill">{pillFor(tier, copy)}</span>
      <span className={artFailed ? "cheer-badge" : "cheer-art-wrap"}>
        {tier === "perfect" ? (
          <span className="cheer-sparks" aria-hidden="true">
            {SPARKS.map((spark, index) => (
              <i key={index} style={{ ["--dx" as string]: spark.dx, ["--dy" as string]: spark.dy, animationDelay: spark.delay }} />
            ))}
          </span>
        ) : null}
        {artFailed ? (
          <span className="cheer-emoji" aria-hidden="true">{cheer.emoji}</span>
        ) : (
          <img
            className="cheer-art"
            src={artSrc}
            alt=""
            onError={() => setArtFailed(true)}
          />
        )}
      </span>
      <span className="cheer-score">{correct}/{total || 0} · {pct}%</span>
      <span className="cheer-meter" aria-hidden="true"><i style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} /></span>
      <p className="cheer-main">{main}</p>
      <p className="cheer-sub">{sub}</p>
    </div>
  );
}
