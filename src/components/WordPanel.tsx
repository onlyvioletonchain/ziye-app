import { useEffect, useState } from "react";
import { t } from "../i18n";
import { loadLex, loadVocab } from "../lib/library";
import { mediaUrl } from "../lib/media";
import { playUrl, speakChinese } from "../lib/speech";
import { useStore } from "../state";
import type { LexEntry } from "../types";

export default function WordPanel({ word, storyId, onClose }: { word: string; storyId?: string; onClose: () => void }) {
  const store = useStore();
  const copy = t(store.lang);
  const [entry, setEntry] = useState<LexEntry | null>(null);
  const [example, setExample] = useState<{ zh: string; vi: string; en: string; audio: string | null } | null>(null);

  useEffect(() => {
    let live = true;
    Promise.all([loadLex(), loadVocab()]).then(([lex, vocab]) => {
      if (!live) return;
      setEntry(lex[word] || { py: "", vi: "", en: "", clip: null });
      setExample(vocab.examples[word] || null);
    });
    speakChinese(word);
    return () => {
      live = false;
    };
  }, [word]);

  const saved = store.values[`save:${word}`] && store.values[`save:${word}`] !== "0";
  const meaning = store.lang === "en" ? entry?.en || entry?.vi : entry?.vi;

  return (
    <aside className="word-panel">
      <button className="panel-close" onClick={onClose} aria-label="Close">×</button>
      <div className="word-hero han">{word}</div>
      <div className="word-meta">
        <span className="py">{entry?.py}</span>
        <button className="icon-btn" onClick={() => (entry?.clip ? playUrl(mediaUrl(entry.clip), 1) : speakChinese(word))} aria-label={copy.hearWord}>♪</button>
      </div>
      <p className="meaning">{meaning}</p>
      {example ? (
        <div className="example">
          <p className="han">{example.zh}</p>
          <p>{store.lang === "en" ? example.en : example.vi}</p>
          <button className="icon-btn" onClick={() => (example.audio ? playUrl(mediaUrl(example.audio), store.speed) : speakChinese(example.zh))}>♪</button>
        </div>
      ) : null}
      <button
        className="primary wide"
        onClick={() => {
          store.setValue(`save:${word}`, saved ? "0" : storyId || "1");
        }}
      >
        {saved ? copy.saved : copy.saveWord}
      </button>
    </aside>
  );
}
