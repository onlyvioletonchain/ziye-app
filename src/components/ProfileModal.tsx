import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { computeStreak, localDateKey, monthCells } from "../../shared/streak.mjs";
import { t } from "../i18n";
import { loadCatalog } from "../lib/library";
import { knownWords, savedWords, useStore } from "../state";
import { useEffect } from "react";
import type { Catalog } from "../types";

export default function ProfileModal({ onClose }: { onClose: () => void }) {
  const store = useStore();
  const copy = t(store.lang);
  const today = localDateKey(new Date());
  const [cursor, setCursor] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() + 1 };
  });
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  useEffect(() => {
    loadCatalog().then(setCatalog);
  }, []);

  const checkins = Object.keys(store.values)
    .filter((key) => key.startsWith("checkin:") && store.values[key] === "1")
    .map((key) => key.slice(8));
  const streak = computeStreak(checkins, today);
  const studied = new Set(checkins);
  const cells = monthCells(cursor.year, cursor.month);

  const stats = useMemo(() => {
    const chaptersRead = Object.keys(store.values).filter((key) => key.startsWith("done:") && store.values[key] === "1").length;
    const storiesDone = catalog
      ? catalog.stories.filter((story) => story.chapterIds.every((id) => store.values[`done:${id}`] === "1")).length
      : 0;
    const bests = Object.keys(store.values).filter((key) => key.startsWith("best:"));
    let score = 0;
    let total = 0;
    for (const key of bests) {
      const [got, all] = String(store.values[key]).split("/").map(Number);
      if (all) {
        score += got;
        total += all;
      }
    }
    return {
      chaptersRead,
      storiesDone,
      saved: savedWords(store.values).length,
      known: knownWords(store.values).size,
      accuracy: total ? Math.round((score / total) * 100) : 0,
    };
  }, [store.values, catalog]);

  const shift = (delta: number) => {
    const date = new Date(cursor.year, cursor.month - 1 + delta, 1);
    setCursor({ year: date.getFullYear(), month: date.getMonth() + 1 });
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <section className="profile-modal" onClick={(event) => event.stopPropagation()}>
        <button className="panel-close" onClick={onClose}>×</button>
        <div className="profile-head">
          <span className="avatar large">{store.user?.name.slice(0, 1).toUpperCase()}</span>
          <strong>{store.user?.name}</strong>
        </div>
        <div className="stat-row">
          <div><b>{streak.current}</b><span>{copy.currentStreak}</span></div>
          <div><b>{streak.best}</b><span>{copy.bestStreak}</span></div>
          <div><b>{streak.studied}</b><span>{copy.daysStudied}</span></div>
        </div>
        <div className="calendar">
          <div className="cal-nav">
            <button onClick={() => shift(-1)}>‹</button>
            <strong>{copy.monthNames[cursor.month - 1]} {cursor.year}</strong>
            <button onClick={() => shift(1)}>›</button>
          </div>
          <div className="cal-grid week">{copy.weekdays.map((day) => <span key={day}>{day}</span>)}</div>
          <div className="cal-grid">
            {cells.map((day, index) => (
              <span key={index} className={`${day === today ? "today" : ""} ${day && studied.has(day) ? "studied" : ""}`}>
                {day ? Number(day.slice(-2)) : ""}
                {day && studied.has(day) ? <i>🐾</i> : null}
              </span>
            ))}
          </div>
          <p className="muted">{copy.checkinNote}</p>
        </div>
        <ul className="totals">
          <li>{stats.storiesDone} {copy.storiesDone}</li>
          <li>{stats.chaptersRead} {copy.chaptersRead}</li>
          <li>{stats.saved} {copy.wordsSaved}</li>
          <li>{stats.known} {copy.wordsKnown}</li>
        </ul>
        <Link to="/results" className="results-link" onClick={onClose}>
          <span>{copy.quizResults}</span>
          <b>{stats.accuracy}%</b>
        </Link>
        <button className="sync-btn" onClick={() => store.refreshSync()}>
          {store.sync === "synced" ? copy.synced : store.sync === "syncing" ? copy.syncing : copy.syncError}
        </button>
        <button className="text-btn" onClick={() => store.logout()}>{copy.logout}</button>
      </section>
    </div>
  );
}
