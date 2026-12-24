import { useEffect, useState } from "react";
import { BookmarkIcon, CloseIcon, VolumeIcon } from "./Icons";
import { t } from "../i18n";
import { loadCatalog, loadLex, loadVocab } from "../lib/library";
import { mediaUrl } from "../lib/media";
import { playUrl, playWordAudio, unlockAudio } from "../lib/speech";
import { useStore } from "../state";
import type { LexEntry } from "../types";

export default function WordPanel({
  word,
  storyId,
  chapterId,
  onClose,
}: {
  word: string;
  storyId?: string;
  chapterId?: number;
  onClose: () => void;
}) {
  const store = useStore();
  const copy = t(store.lang);
  const [entry, setEntry] = useState<LexEntry | null>(null);
  const [example, setExample] = useState<{ zh: string; vi: string; en: string; audio: string | null } | null>(null);
  const [cover, setCover] = useState("");

  useEffect(() => {
    let live = true;
    Promise.all([loadLex(), loadVocab(), storyId ? loadCatalog() : Promise.resolve(null)]).then(([lex, vocab, catalog]) => {
      if (!live) return;
      setEntry(lex[word] || { py: "", vi: "", en: "", clip: null });
      setExample(vocab.examples[word] || null);
      const meta = catalog?.stories.find((item) => item.id === storyId);
      setCover(meta?.cover || "");
    });
    return () => {
      live = false;
    };
  }, [word, storyId]);

  const saved = store.values[`save:${word}`] && store.values[`save:${word}`] !== "0";
  const meaning = store.lang === "en" ? entry?.en || entry?.vi : entry?.vi;

  const hearWord = () => {
    playWordAudio(word, entry);
  };

  const hearExample = () => {
    if (example?.audio) {
      unlockAudio();
      playUrl(mediaUrl(example.audio), store.speed).catch(() => undefined);
    }
  };

  const toggleSave = () => {
    if (saved) {
      store.setValue(`save:${word}`, "0");
      store.setValue(`origin:${word}`, "0");
      return;
    }
    store.setValue(`save:${word}`, "1");
    store.setValue(`origin:${word}`, chapterId == null ? "0" : String(chapterId + 1));
    store.setValue(`know:${word}`, "0");
  };

  return (
    <aside className="word-panel">
      <button className="panel-close icon-btn" onClick={onClose} aria-label="Close"><CloseIcon size={18} /></button>
      {cover ? <img className="cover-thumb" src={mediaUrl(cover)} alt="" /> : null}
      <div className="word-hero han notranslate" translate="no">{word}</div>
      <div className="word-meta meaning">
        <b className="py notranslate" translate="no">{entry?.py}</b>
        <button className="icon-btn" onClick={hearWord} aria-label={copy.hearWord}><VolumeIcon size={18} /></button>
      </div>
      <p className="meaning">{meaning}</p>
      {example ? (
        <div className="example">
          <p className="han notranslate" translate="no">{example.zh}</p>
          <p>{store.lang === "en" ? example.en : example.vi}</p>
          {example.audio ? (
            <button className="icon-btn" onClick={hearExample} aria-label={copy.hearWord}><VolumeIcon size={18} /></button>
          ) : null}
        </div>
      ) : null}
      <button className="primary wide" onClick={toggleSave}>
        <BookmarkIcon size={18} filled={Boolean(saved)} />
        {saved ? copy.saved : copy.saveWord}
      </button>
      {saved ? (
        <button
          className="ghost wide"
          onClick={() => store.setValue(`know:${word}`, store.values[`know:${word}`] === "1" ? "0" : "1")}
        >
          {store.values[`know:${word}`] === "1" ? copy.markAgain : copy.markKnown}
        </button>
      ) : null}
    </aside>
  );
}
