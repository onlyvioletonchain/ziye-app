import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import WordPanel from "../components/WordPanel";
import { BookmarkIcon, LayersIcon, SearchIcon, VolumeIcon } from "../components/Icons";
import { t } from "../i18n";
import { loadCatalog, loadLex, loadVocab } from "../lib/library";
import { mediaUrl } from "../lib/media";
import { playWordAudio } from "../lib/speech";
import { fold, hskNumber } from "../lib/text";
import { knownWords, savedWords, useStore } from "../state";
import type { CatalogStory, LexEntry, VocabIndex } from "../types";

export default function VocabPage() {
  const store = useStore();
  const copy = t(store.lang);
  const [tab, setTab] = useState<"mine" | "story">("mine");
  const [filter, setFilter] = useState<"saved" | "review" | "known" | "all">("saved");
  const [query, setQuery] = useState("");
  const [lex, setLex] = useState<Record<string, LexEntry>>({});
  const [vocab, setVocab] = useState<VocabIndex | null>(null);
  const [stories, setStories] = useState<CatalogStory[]>([]);
  const [hsk, setHsk] = useState("all");
  const [storyId, setStoryId] = useState("");
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    loadLex().then(setLex);
    loadVocab().then(setVocab);
    loadCatalog().then((catalog) => {
      setStories(catalog.stories);
      setStoryId(catalog.stories[0]?.id || "");
    });
  }, []);

  const saved = savedWords(store.values);
  const known = knownWords(store.values);
  const due = saved.filter((word) => !known.has(word));
  const levels = [...new Set(stories.map((story) => story.level))].sort((a, b) => hskNumber(a) - hskNumber(b));
  const storyChoices = stories.filter((story) => hsk === "all" || story.level === hsk);

  const words = useMemo(() => {
    let list: string[] = [];
    if (tab === "mine") {
      if (filter === "saved") list = saved;
      else if (filter === "review") list = due;
      else list = saved.filter((word) => known.has(word));
    } else if (vocab && storyId) {
      const introduced = vocab.storyNew[storyId] || [];
      const story = stories.find((item) => item.id === storyId);
      const chapterIds = new Set(story?.chapterIds || []);
      const storySaved = saved.filter((word) => {
        const origin = Number(store.values[`origin:${word}`] || 0);
        if (origin > 0) return chapterIds.has(origin - 1);
        return store.values[`save:${word}`] === storyId;
      });
      if (filter === "all") list = introduced;
      else if (filter === "review") list = storySaved.filter((word) => !known.has(word));
      else if (filter === "known") list = storySaved.filter((word) => known.has(word));
      else list = storySaved;
    }
    const needle = fold(query);
    if (!needle) return list;
    return list.filter((word) => {
      const entry = lex[word];
      return fold(`${word} ${entry?.py || ""} ${entry?.vi || ""} ${entry?.en || ""}`).includes(needle);
    });
  }, [tab, filter, saved, due, known, vocab, storyId, query, lex, store.values, stories]);

  const selectedStory = stories.find((item) => item.id === storyId);

  return (
    <main className="page vocab-page">
      <div className="page-head">
        <h1>{copy.vocab}</h1>
        <Link className="primary" to="/review"><LayersIcon size={18} /> {copy.reviewN} {due.length} {store.lang === "en" ? (due.length === 1 ? "word" : "words") : "từ"}</Link>
      </div>
      <div className="segment wordModes">
        <button className={tab === "mine" ? "on" : ""} onClick={() => { setTab("mine"); setFilter("saved"); }}><BookmarkIcon size={16} /> {copy.myWords}</button>
        <button className={tab === "story" ? "on" : ""} onClick={() => { setTab("story"); setFilter("all"); }}><LayersIcon size={16} /> {copy.byStory}</button>
      </div>
      {tab === "story" ? (
        <>
          <div className="chips">
            <button className={hsk === "all" ? "chip on" : "chip"} onClick={() => setHsk("all")}>{copy.all}</button>
            {levels.map((level) => <button key={level} className={hsk === level ? "chip on" : "chip"} onClick={() => setHsk(level)}>{level}</button>)}
          </div>
          <div className="story-picker">
            {storyChoices.map((story) => (
              <button key={story.id} className={storyId === story.id ? "pick on" : "pick"} onClick={() => setStoryId(story.id)}>
                <img src={mediaUrl(story.thumb)} alt="" />
                <span className="pick-copy">
                  <strong>{store.lang === "en" ? story.titleEn : story.title}</strong>
                  <small>{story.level}</small>
                </span>
              </button>
            ))}
          </div>
        </>
      ) : null}
      <label className="search findbox">
        <SearchIcon size={18} />
        <input value={query} placeholder={copy.searchWords} onChange={(event) => setQuery(event.target.value)} />
      </label>
      <div className="chips">
        {(tab === "story" ? [["all", copy.allWords], ["review", copy.reviewTab], ["known", copy.knownTab], ["saved", copy.savedTab]] : [["saved", `${copy.savedTab} (${saved.length})`], ["review", `${copy.reviewTab} (${due.length})`], ["known", `${copy.knownTab} (${saved.filter((word) => known.has(word)).length})`]]).map(([id, label]) => (
          <button key={id} className={filter === id ? "chip on" : "chip"} onClick={() => setFilter(id as typeof filter)}>{label}</button>
        ))}
      </div>
      <ul className="word-list">
        {words.map((word) => (
          <li key={word}>
            <button className="word-row" onClick={() => { playWordAudio(word, lex[word]); setOpen(word); }}>
              <b className="han notranslate" translate="no">{word}</b>
              <span className="py notranslate" translate="no">{lex[word]?.py}</span>
              <span>{store.lang === "en" ? lex[word]?.en : lex[word]?.vi}</span>
            </button>
            <button className="icon-btn" onClick={() => playWordAudio(word, lex[word])} aria-label={copy.hearWord}><VolumeIcon size={18} /></button>
            <button
              className={`save-mark ${saved.includes(word) ? "on" : ""}`}
              aria-label={copy.saveWord}
              onClick={() => {
                if (saved.includes(word)) {
                  store.setValue(`save:${word}`, "0");
                  store.setValue(`origin:${word}`, "0");
                  return;
                }
                store.setValue(`save:${word}`, "1");
                store.setValue(`origin:${word}`, selectedStory ? String(selectedStory.chapterIds[0] + 1) : "0");
                store.setValue(`know:${word}`, "0");
              }}
            >
              <BookmarkIcon size={18} filled={saved.includes(word)} />
            </button>
          </li>
        ))}
      </ul>
      {!words.length ? <p className="muted">{copy.noWords}</p> : null}
      {open ? (
        <div className="modal-backdrop" onClick={() => setOpen(null)}>
          <div onClick={(event) => event.stopPropagation()}>
            <WordPanel
              word={open}
              storyId={tab === "story" ? storyId : undefined}
              chapterId={tab === "story" ? selectedStory?.chapterIds[0] : undefined}
              onClose={() => setOpen(null)}
            />
          </div>
        </div>
      ) : null}
    </main>
  );
}
