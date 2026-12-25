import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import CheerCard from "../components/CheerCard";
import { BookOpenIcon, ChevronLeftIcon, LayersIcon, VolumeIcon } from "../components/Icons";
import { t } from "../i18n";
import { playWordAudio } from "../lib/speech";
import { loadCatalog, loadLex, loadStory } from "../lib/library";
import { mediaUrl } from "../lib/media";
import {
  REVIEW_HSK_KEY,
  REVIEW_STORY_KEY,
  readSessionValue,
  resolveHskFilter,
  resolveStoryId,
  writeSessionValue,
} from "../lib/sessionUi";
import { hskNumber } from "../lib/text";
import { knownWords, savedWords, scoreOf, useStore } from "../state";
import type { CatalogStory, LexEntry, StoryPack } from "../types";

export default function ReviewPage() {
  const store = useStore();
  const copy = t(store.lang);
  const [stories, setStories] = useState<CatalogStory[]>([]);
  const [hsk, setHsk] = useState(() => readSessionValue(REVIEW_HSK_KEY, "all") || "all");
  const [storyId, setStoryId] = useState(() => readSessionValue(REVIEW_STORY_KEY));
  const [pack, setPack] = useState<StoryPack | null>(null);
  const [lex, setLex] = useState<Record<string, LexEntry>>({});
  const [session, setSession] = useState<string[] | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [cursor, setCursor] = useState(0);

  useEffect(() => {
    loadCatalog().then((catalog) => {
      setStories(catalog.stories);
      setStoryId((current) => resolveStoryId(current || readSessionValue(REVIEW_STORY_KEY), catalog.stories.map((story) => story.id)));
    });
    loadLex().then(setLex);
  }, []);

  useEffect(() => {
    writeSessionValue(REVIEW_HSK_KEY, hsk);
  }, [hsk]);

  useEffect(() => {
    if (storyId) writeSessionValue(REVIEW_STORY_KEY, storyId);
  }, [storyId]);

  useEffect(() => {
    if (storyId) loadStory(storyId).then(setPack);
  }, [storyId]);

  const due = savedWords(store.values).filter((word) => !knownWords(store.values).has(word));
  const levels = [...new Set(stories.map((story) => story.level))].sort((a, b) => hskNumber(a) - hskNumber(b));
  const visibleStories = stories.filter((story) => hsk === "all" || story.level === hsk);

  useEffect(() => {
    if (!levels.length) return;
    const next = resolveHskFilter(hsk, levels);
    if (next !== hsk) setHsk(next);
  }, [hsk, levels]);
  const current = session?.[cursor];

  const finishIfLast = (known: boolean) => {
    if (!current || !session) return;
    store.setValue(`know:${current}`, known ? "1" : "0");
    if (cursor + 1 >= session.length) {
      store.checkIn();
      setSession(null);
      setCursor(0);
      setFlipped(false);
    } else {
      setCursor((value) => value + 1);
      setFlipped(false);
    }
  };

  const chapterCards = useMemo(() => pack?.chapters || [], [pack]);

  if (session && current) {
    const entry = lex[current];
    return (
      <main className="page review-page">
        <button className="text-btn" onClick={() => setSession(null)}><ChevronLeftIcon /> {copy.review}</button>
        <p className="muted">{store.lang === "en" ? `Card ${cursor + 1} / ${session.length}` : `Thẻ ${cursor + 1} / ${session.length}`}</p>
        <button className={`flashcard ${flipped ? "flipped" : ""}`} onClick={() => setFlipped(true)}>
          {!flipped ? <span className="han notranslate" translate="no">{current}</span> : (
            <>
              <span className="han notranslate" translate="no">{current}</span>
              <span className="py notranslate" translate="no">{entry?.py}</span>
              <span>{store.lang === "en" ? entry?.en : entry?.vi}</span>
            </>
          )}
          {!flipped ? <small>{copy.flip}</small> : null}
          <span className="icon-btn" onClick={(event) => { event.stopPropagation(); playWordAudio(current, entry); }}><VolumeIcon size={18} /></span>
        </button>
        {flipped ? (
          <div className="hero-actions">
            <button className="ghost" onClick={() => finishIfLast(false)}>{copy.notYet}</button>
            <button className="primary" onClick={() => finishIfLast(true)}>{copy.known}</button>
          </div>
        ) : null}
      </main>
    );
  }

  return (
    <main className="page review-page">
      <h1>{copy.review}</h1>
      <section className="review-hero">
        <div>
          <h2>{copy.myCards}</h2>
          <p>{due.length} {copy.due} · {savedWords(store.values).filter((word) => knownWords(store.values).has(word)).length} {copy.knownTab} ›</p>
          <div className="hero-actions">
            <button className="primary" disabled={!due.length} onClick={() => { setSession(due); setCursor(0); setFlipped(false); }}>
              {copy.reviewN} {due.length} {store.lang === "en" ? (due.length === 1 ? "word" : "words") : "từ"}
            </button>
            <Link className="ghost" to="/review/tones">{copy.tones}</Link>
          </div>
        </div>
        <span className="layers"><LayersIcon size={28} /></span>
      </section>
      <div className="chips">
        <button className={hsk === "all" ? "chip on" : "chip"} onClick={() => setHsk("all")}>{copy.all}</button>
        {levels.map((level) => <button key={level} className={hsk === level ? "chip on" : "chip"} onClick={() => setHsk(level)}>{level}</button>)}
      </div>
      <div className="story-picker">
        {visibleStories.map((story) => (
          <button key={story.id} className={storyId === story.id ? "pick on" : "pick"} onClick={() => setStoryId(story.id)}>
            <img src={mediaUrl(story.thumb)} alt="" />
            <span className="pick-copy">
              <strong>{store.lang === "en" ? story.titleEn : story.title}</strong>
              <small>{story.level} · {story.chapterCount} {copy.chapters}</small>
            </span>
          </button>
        ))}
      </div>
      <div className="review-chapters">
        {chapterCards.map((chapter, index) => {
          const score = scoreOf(store.values, chapter.id);
          return (
            <article key={chapter.id}>
              <div>
                <small>{store.lang === "en" ? `Chapter ${index + 1}` : `Chương ${String(index + 1).padStart(2, "0")}`}</small>
                <h3>{store.lang === "en" ? chapter.nameEn : chapter.name}</h3>
                <p>{store.lang === "en" ? chapter.themeEn || chapter.theme : chapter.theme}</p>
              </div>
              <span className="chip"><LayersIcon size={16} /> {(chapter.focus || chapter.newWords || []).length} {store.lang === "en" ? "new words" : "từ mới"}</span>
              <Link className="primary" to={`/quiz/${storyId}/${chapter.id}`}>
                <BookOpenIcon size={16} /> {score ? `${copy.quiz} ${Math.min(score.score, chapter.questions.length)}/${chapter.questions.length}` : copy.quiz}
              </Link>
              {score ? <CheerCard correct={score.score} total={score.total} lang={store.lang} compact /> : null}
            </article>
          );
        })}
      </div>
    </main>
  );
}
