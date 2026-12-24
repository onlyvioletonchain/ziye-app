import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { computeStreak, localDateKey, monthCells } from "../../shared/streak.mjs";
import { ChevronLeftIcon, ChevronRightIcon, CloseIcon, CloudIcon, PawPrintIcon } from "./Icons";
import { t } from "../i18n";
import { AvatarImageError, prepareAvatar } from "../lib/avatar";
import { loadCatalog } from "../lib/library";
import { knownWords, savedWords, useStore } from "../state";
import type { Catalog } from "../types";

export default function ProfileModal({ onClose }: { onClose: () => void }) {
  const store = useStore();
  const copy = t(store.lang);
  const today = localDateKey(new Date());
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [cursor, setCursor] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() + 1 };
  });
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarError, setAvatarError] = useState("");
  useEffect(() => {
    loadCatalog().then(setCatalog);
  }, []);

  const checkins = Object.keys(store.values)
    .filter((key) => key.startsWith("checkin:") && store.values[key] === "1")
    .map((key) => key.slice(8));
  const streak = computeStreak(checkins, today);
  const studied = new Set(checkins);
  const cells = monthCells(cursor.year, cursor.month);
  const now = new Date();
  const viewingCurrentMonth = cursor.year === now.getFullYear() && cursor.month === now.getMonth() + 1;
  const initial = store.user?.name.slice(0, 1).toUpperCase() || "";
  const avatar = store.user?.avatar || "";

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

  const saveAvatar = async (dataUrl: string) => {
    setAvatarError("");
    setAvatarBusy(true);
    try {
      await store.updateAvatar(dataUrl);
    } catch {
      setAvatarError(copy.avatarFailed);
    } finally {
      setAvatarBusy(false);
    }
  };

  const onPickPhoto = async (file?: File) => {
    if (!file) return;
    setAvatarError("");
    setAvatarBusy(true);
    try {
      const dataUrl = await prepareAvatar(file);
      await store.updateAvatar(dataUrl);
    } catch (error) {
      setAvatarError(error instanceof AvatarImageError ? copy.avatarInvalid : copy.avatarFailed);
    } finally {
      setAvatarBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <section className="profile-modal dialog-card" onClick={(event) => event.stopPropagation()}>
        <button className="panel-close icon-btn" onClick={onClose} aria-label="Close"><CloseIcon size={18} /></button>
        <div className="profile-head">
          <span className="avatar large profile-avatar">
            {avatar ? <img src={avatar} alt="" /> : initial}
          </span>
          <div className="profile-meta">
            <strong>{store.user?.name}</strong>
            <div className="avatar-actions">
              <button className="ghost" type="button" disabled={avatarBusy} onClick={() => fileRef.current?.click()}>
                {avatarBusy ? copy.savingPhoto : copy.changePhoto}
              </button>
              {avatar ? (
                <button className="text-btn" type="button" disabled={avatarBusy} onClick={() => void saveAvatar("")}>
                  {copy.removePhoto}
                </button>
              ) : null}
            </div>
            {avatarError ? <p className="error" role="alert">{avatarError}</p> : null}
          </div>
        </div>
        <input
          ref={fileRef}
          className="avatar-file"
          type="file"
          accept="image/*"
          hidden
          onChange={(event) => void onPickPhoto(event.target.files?.[0])}
        />
        <div className="stat-row runs">
          <div><b>{streak.current}</b><span>{copy.currentStreak}</span></div>
          <div><b>{streak.best}</b><span>{copy.bestStreak}</span></div>
          <div><b>{streak.studied}</b><span>{copy.daysStudied}</span></div>
        </div>
        <div className="calendar">
          <div className="cal-nav month">
            <button className="icon-btn" onClick={() => shift(-1)} aria-label="Previous month"><ChevronLeftIcon /></button>
            <strong>{copy.monthNames[cursor.month - 1]} {cursor.year}</strong>
            <button className="icon-btn" onClick={() => shift(1)} aria-label="Next month" disabled={viewingCurrentMonth}><ChevronRightIcon /></button>
          </div>
          <div className="cal-grid week">{copy.weekdays.map((day) => <span key={day}>{day}</span>)}</div>
          <div className="cal-grid dates">
            {cells.map((day, index) => (
              <span key={index} className={`${day === today ? "today" : ""} ${day && studied.has(day) ? "studied" : ""}`}>
                {day && studied.has(day) ? <span className="stamp paw" aria-label={`${day} ${store.lang === "en" ? "studied" : "đã học"}`}><PawPrintIcon size={19} /></span> : day ? Number(day.slice(-2)) : ""}
              </span>
            ))}
          </div>
          <p className="muted">{copy.checkinNote}</p>
        </div>
        <div className="totals">
          <span><b>{stats.storiesDone}</b> {copy.storiesDone}</span>
          <span><b>{stats.chaptersRead}</b> {copy.chaptersRead}</span>
          <span><b>{stats.saved}</b> {copy.wordsSaved}</span>
          <span><b>{stats.known}</b> {copy.wordsKnown}</span>
        </div>
        <Link to="/results" className="results-link" onClick={onClose}>
          <span>{copy.quizResults}</span>
          <b>{stats.accuracy}%</b>
        </Link>
        <button className="sync-btn" onClick={() => store.refreshSync()}>
          <CloudIcon size={18} />
          {store.sync === "synced" ? copy.synced : store.sync === "syncing" ? copy.syncing : copy.syncError}
        </button>
        <button className="text-btn" onClick={() => { onClose(); void store.logout(); }}>{copy.logout}</button>
      </section>
    </div>
  );
}
