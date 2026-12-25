import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { HeartIcon, SearchIcon, SlidersIcon } from "../components/Icons";
import { t } from "../i18n";
import { loadCatalog, loadSearch } from "../lib/library";
import { isStorySavedOffline } from "../lib/offlineAuth";
import { mediaUrl } from "../lib/media";
import {
  LIBRARY_HSK_KEY,
  LIBRARY_QUERY_KEY,
  readSessionValue,
  resolveHskFilter,
  writeSessionValue,
} from "../lib/sessionUi";
import { hskNumber, matchesQuery } from "../lib/text";
import { useStore } from "../state";
import type { CatalogStory } from "../types";

type Status = "all" | "unread" | "reading" | "done" | "fav";

function storyStatus(story: CatalogStory, values: Record<string, string>): Status {
  const done = story.chapterIds.filter((id) => values[`done:${id}`] === "1").length;
  if (done === story.chapterIds.length) return "done";
  const started = done > 0 || story.chapterIds.some((id) => values[`pos:${id}`] || values[`read:${id}`]);
  return started ? "reading" : "unread";
}

export default function LibraryPage() {
  const store = useStore();
  const copy = t(store.lang);
  const [stories, setStories] = useState<CatalogStory[]>([]);
  const [searchIndex, setSearchIndex] = useState<Record<string, string>>({});
  const savedQuery = readSessionValue(LIBRARY_QUERY_KEY);
  const [query, setQuery] = useState(savedQuery);
  const [debounced, setDebounced] = useState(savedQuery);
  const [searchOpen, setSearchOpen] = useState(Boolean(savedQuery));
  const [filterOpen, setFilterOpen] = useState(false);
  const [hsk, setHsk] = useState(() => readSessionValue(LIBRARY_HSK_KEY, "all") || "all");
  const [status, setStatus] = useState<Status>("all");
  const [visible, setVisible] = useState(30);
  const [offlineHint, setOfflineHint] = useState("");

  useEffect(() => {
    loadCatalog().then((catalog) => setStories(catalog.stories));
    loadSearch().then((rows) => setSearchIndex(Object.fromEntries(rows.map((row) => [row.id, row.text]))));
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(query), 500);
    return () => window.clearTimeout(timer);
  }, [query]);

  const levels = useMemo(
    () => [...new Set(stories.map((story) => story.level))].sort((a, b) => hskNumber(a) - hskNumber(b)),
    [stories],
  );

  useEffect(() => {
    writeSessionValue(LIBRARY_HSK_KEY, hsk);
  }, [hsk]);

  useEffect(() => {
    writeSessionValue(LIBRARY_QUERY_KEY, query);
  }, [query]);

  useEffect(() => {
    if (!levels.length) return;
    const next = resolveHskFilter(hsk, levels);
    if (next !== hsk) setHsk(next);
  }, [hsk, levels]);

  const filtered = stories.filter((story) => {
    if (hsk !== "all" && story.level !== hsk) return false;
    const current = storyStatus(story, store.values);
    if (status === "fav" && store.values[`fav:${story.id}`] !== "1") return false;
    if (status !== "all" && status !== "fav" && current !== status) return false;
    if (!debounced.trim()) return true;
    return matchesQuery(`${searchIndex[story.id] || ""} ${story.title} ${story.titleEn} ${story.zh} ${story.kind} ${story.kindEn}`, debounced);
  });

  return (
    <main className="page library-page">
      <div className="page-head findbar">
        <h1>{copy.library}</h1>
        <div className="head-tools">
          <button className={`icon-btn ${searchOpen ? "on" : ""}`} onClick={() => setSearchOpen((open) => !open)} aria-label={copy.search} title={copy.search}>
            <SearchIcon />
          </button>
          <button className={`icon-btn ${filterOpen ? "on" : ""}`} onClick={() => setFilterOpen((open) => !open)} aria-label={copy.filter} title={copy.filter}>
            <SlidersIcon />
          </button>
        </div>
      </div>
      {searchOpen ? (
        <label className="search findbox">
          <SearchIcon size={18} />
          <input
            value={query}
            placeholder={copy.search}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") setDebounced(query);
            }}
          />
        </label>
      ) : null}
      <div className="chips pills levels">
        <button className={hsk === "all" ? "chip on" : "chip"} onClick={() => setHsk("all")}>{copy.all}</button>
        {levels.map((level) => (
          <button key={level} className={hsk === level ? "chip on" : "chip"} onClick={() => setHsk(level)}>{level}</button>
        ))}
      </div>
      {offlineHint ? <p className="offline-note" role="status">{offlineHint}</p> : null}
      {filterOpen ? (
        <div className="chips pills statuses">
          {([
            ["all", copy.allStories],
            ["unread", copy.unread],
            ["reading", copy.reading],
            ["done", copy.done],
            ["fav", `♥ ${copy.favorites}`],
          ] as const).map(([id, label]) => (
            <button key={id} className={status === id ? "chip on" : "chip"} onClick={() => setStatus(id)}>{label}</button>
          ))}
        </div>
      ) : null}
      <div className="story-grid covers">
        {filtered.slice(0, visible).map((story) => {
          const done = story.chapterIds.filter((id) => store.values[`done:${id}`] === "1").length;
          const fav = store.values[`fav:${story.id}`] === "1";
          return (
            <article key={story.id} className="story-card">
              <Link
                to={`/story/${story.id}`}
                className="openBook"
                onClick={(event) => {
                  if (store.offline && !isStorySavedOffline(story.id)) {
                    event.preventDefault();
                    setOfflineHint(copy.offlineMissing);
                  }
                }}
              >
                <img src={mediaUrl(story.cover)} alt={store.lang === "en" ? story.altEn : story.alt} loading="lazy" />
                <h2>{store.lang === "en" ? story.titleEn : story.title}</h2>
                <p>{story.level} · {done}/{story.chapterCount} {copy.chapters}</p>
                <span className="progress"><i style={{ width: `${(done / story.chapterCount) * 100}%` }} /></span>
              </Link>
              <button
                className={`heart like ${fav ? "on" : ""}`}
                aria-label={copy.favorites}
                onClick={() => store.setValue(`fav:${story.id}`, fav ? "0" : "1")}
              >
                <HeartIcon filled={fav} size={20} />
              </button>
            </article>
          );
        })}
      </div>
      {!filtered.length ? <p className="muted">{copy.empty}</p> : null}
      {visible < filtered.length ? (
        <button className="more" onClick={() => setVisible((count) => count + 12)}>{copy.more}</button>
      ) : null}
    </main>
  );
}
