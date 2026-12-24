import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import CheerCard from "../components/CheerCard";
import { t } from "../i18n";
import { loadCatalog } from "../lib/library";
import { fold, hskNumber } from "../lib/text";
import { scoreOf, useStore } from "../state";
import type { CatalogStory } from "../types";

export default function ResultsPage() {
  const store = useStore();
  const copy = t(store.lang);
  const [stories, setStories] = useState<CatalogStory[]>([]);
  const [hsk, setHsk] = useState("all");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    loadCatalog().then((catalog) => setStories(catalog.stories));
  }, []);

  const quizzed = useMemo(() => stories.filter((story) => story.chapterIds.some((id) => scoreOf(store.values, id))), [stories, store.values]);
  const levels = [...new Set(quizzed.map((story) => story.level))].sort((a, b) => hskNumber(a) - hskNumber(b));
  const visible = quizzed.filter((story) => {
    if (hsk !== "all" && story.level !== hsk) return false;
    if (!query.trim()) return true;
    return fold(`${story.title} ${story.titleEn} ${story.zh}`).includes(fold(query));
  });

  return (
    <main className="page results-page">
      <Link to="/">‹ {copy.library}</Link>
      <h1>{copy.quizResults}</h1>
      <input className="search" value={query} placeholder={copy.search} onChange={(event) => setQuery(event.target.value)} />
      <div className="chips">
        <button className={hsk === "all" ? "chip on" : "chip"} onClick={() => setHsk("all")}>{copy.all}</button>
        {levels.map((level) => <button key={level} className={hsk === level ? "chip on" : "chip"} onClick={() => setHsk(level)}>{level}</button>)}
      </div>
      {!visible.length ? <p className="muted">{copy.resultsEmpty}</p> : null}
      {visible.map((story) => {
        const scores = story.chapterIds.map((id) => scoreOf(store.values, id)).filter(Boolean) as { score: number; total: number }[];
        const got = scores.reduce((sum, item) => sum + item.score, 0);
        const total = scores.reduce((sum, item) => sum + item.total, 0);
        return (
          <section key={story.id} className="result-story">
            <button className="result-head" onClick={() => setOpen(open === story.id ? null : story.id)}>
              <strong>{store.lang === "en" ? story.titleEn : story.title}</strong>
              <span>{got}/{total}</span>
            </button>
            <CheerCard correct={got} total={total} lang={store.lang} />
            {open === story.id ? story.chapterIds.map((id, index) => {
              const score = scoreOf(store.values, id);
              if (!score) return null;
              return (
                <div key={id} className="result-chapter">
                  <div className="result-row">
                    <span>{store.lang === "en" ? `Chapter ${index + 1}` : `Chương ${index + 1}`}</span>
                    <b>{score.score}/{score.total}</b>
                    <Link to={`/quiz/${story.id}/${id}`}>{copy.retry}</Link>
                  </div>
                  <CheerCard correct={score.score} total={score.total} lang={store.lang} compact />
                </div>
              );
            }) : null}
          </section>
        );
      })}
    </main>
  );
}
