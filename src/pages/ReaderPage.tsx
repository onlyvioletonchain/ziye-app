import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import WordPanel from "../components/WordPanel";
import { t } from "../i18n";
import { loadCatalog, loadLex, loadStory } from "../lib/library";
import type { LexEntry } from "../types";
import { mediaUrl } from "../lib/media";
import { playUrl, speakChinese, stopAudio } from "../lib/speech";
import { pinyin } from "pinyin-pro";
import { isHan } from "../lib/text";
import { useStore } from "../state";
import type { CatalogStory, Chapter, StoryPack } from "../types";

const SPEEDS = [0.65, 0.75, 0.85, 0.9, 1, 1.1, 1.25];

export default function ReaderPage() {
  const { storyId = "", chapterId = "" } = useParams();
  const [params] = useSearchParams();
  const store = useStore();
  const copy = t(store.lang);
  const navigate = useNavigate();
  const [meta, setMeta] = useState<CatalogStory | null>(null);
  const [story, setStory] = useState<StoryPack | null>(null);
  const [lex, setLex] = useState<Record<string, LexEntry>>({});
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [loop, setLoop] = useState(false);
  const [word, setWord] = useState<string | null>(null);
  const [settings, setSettings] = useState(false);
  const [panel, setPanel] = useState<"patterns" | "words" | null>(null);
  const [blind, setBlind] = useState(store.values.blind === "1");
  const [recording, setRecording] = useState(false);
  const [clip, setClip] = useState<string | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const playToken = useRef(0);
  const lineRefs = useRef<(HTMLElement | null)[]>([]);

  const chapter: Chapter | undefined = story?.chapters.find((item) => String(item.id) === chapterId);

  useEffect(() => {
    loadCatalog().then((catalog) => setMeta(catalog.stories.find((item) => item.id === storyId) || null));
    loadStory(storyId).then(setStory);
    loadLex().then(setLex);
  }, [storyId]);

  useEffect(() => {
    if (!chapter) return;
    const saved = Number(store.values[`pos:${chapter.id}`] || 0);
    setIndex(Number.isFinite(saved) ? Math.min(saved, chapter.lines.length - 1) : 0);
    store.setValue(`last:${storyId}`, String(chapter.id));
    store.setValue(`read:${chapter.id}`, "1");
    if (params.get("listen") === "1") setPlaying(true);
    return () => stopAudio();
    // Restore position when the chapter changes. Language changes must not reset it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chapter?.id]);

  useEffect(() => {
    if (!chapter) return;
    store.setValue(`pos:${chapter.id}`, String(index));
    lineRefs.current[index]?.scrollIntoView({ block: "center", behavior: "smooth" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, chapter?.id]);

  const line = chapter?.lines[index];

  const playLine = async (lineIndex: number, token: number) => {
    if (!chapter) return;
    const current = chapter.lines[lineIndex];
    setIndex(lineIndex);
    try {
      if (current.audio) await playUrl(mediaUrl(current.audio), store.speed);
      else {
        speakChinese(current.zh, store.speed);
        await new Promise((resolve) => setTimeout(resolve, Math.max(900, current.zh.length * 180) / store.speed));
      }
    } catch {
      speakChinese(current.zh, store.speed);
    }
    if (playToken.current !== token) return;
    if (loop) {
      playLine(lineIndex, token);
      return;
    }
    if (playing && lineIndex < chapter.lines.length - 1) playLine(lineIndex + 1, token);
    else {
      setPlaying(false);
      if (lineIndex === chapter.lines.length - 1) {
        store.setValue(`done:${chapter.id}`, "1");
        store.checkIn();
      }
    }
  };

  useEffect(() => {
    if (!playing || !chapter) return;
    const token = ++playToken.current;
    playLine(index, token);
    return () => {
      playToken.current += 1;
      stopAudio();
    };
    // Start or restart the playlist when play is toggled.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing]);

  const chapterOptions = useMemo(() => story?.chapters || [], [story]);

  if (!meta || !story || !chapter || !line) return <main className="page"><p>{copy.loading}</p></main>;

  const startRecord = async () => {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const media = new MediaRecorder(stream);
    chunks.current = [];
    media.ondataavailable = (event) => chunks.current.push(event.data);
    media.onstop = () => {
      const blob = new Blob(chunks.current, { type: media.mimeType });
      setClip(URL.createObjectURL(blob));
      stream.getTracks().forEach((track) => track.stop());
    };
    recorder.current = media;
    media.start();
    setRecording(true);
  };

  return (
    <main className="reader">
      <header className="reader-bar">
        <Link to="/">‹ {copy.library}</Link>
        <strong>{store.lang === "en" ? meta.titleEn : meta.title}</strong>
        <div className="reader-toggles">
          <button className={store.showPy ? "chip on" : "chip"} onClick={() => store.setValue("py", store.showPy ? "0" : "1")}>{copy.pinyin}</button>
          <button className={store.showTr ? "chip on" : "chip"} onClick={() => store.setValue("tr", store.showTr ? "0" : "1")}>{copy.translate}</button>
          <button className="chip" onClick={() => setSettings((open) => !open)}>{copy.settings}</button>
        </div>
      </header>
      {settings ? (
        <div className="settings-pop">
          <button onClick={() => store.setValue("lang", store.lang === "vi" ? "en" : "vi")}>{store.lang === "vi" ? "English" : "Tiếng Việt"}</button>
          <label>{copy.fontSize}
            <select value={store.fontSize} onChange={(event) => store.setValue("fontSize", event.target.value)}>
              <option value={25}>25</option>
              <option value={32}>32</option>
              <option value={40}>40</option>
            </select>
          </label>
          <button onClick={() => store.setValue("theme", store.theme === "dark" ? "light" : "dark")}>{store.theme === "dark" ? copy.light : copy.dark}</button>
          <button onClick={() => { setBlind((value) => !value); store.setValue("blind", blind ? "0" : "1"); }}>{copy.blind}</button>
        </div>
      ) : null}
      <div className="reader-tools">
        <select value={chapter.id} onChange={(event) => navigate(`/read/${storyId}/${event.target.value}`)}>
          {chapterOptions.map((item, itemIndex) => (
            <option key={item.id} value={item.id}>{store.lang === "en" ? `Chapter ${itemIndex + 1}` : `Chương ${String(itemIndex + 1).padStart(2, "0")}`} · {item.title}</option>
          ))}
        </select>
        <button onClick={() => setPanel(panel === "patterns" ? null : "patterns")}>{copy.patterns}</button>
        <button onClick={() => setPanel(panel === "words" ? null : "words")}>{copy.newWords}</button>
        <button className={blind ? "chip on" : "icon-btn"} onClick={() => setBlind((value) => !value)} aria-label={copy.blindOn}>◉</button>
      </div>
      {!meta.hasAudio ? <p className="muted voice-note">{copy.machineVoice}</p> : null}
      {blind ? <p className="blind-banner">{copy.blindOn}</p> : null}
      {panel === "patterns" ? (
        <section className="note-card">
          <b className="han">{chapter.pattern}</b>
          <p>{store.lang === "en" ? chapter.tipEn || chapter.tip : chapter.tip}</p>
          <p className="han">{chapter.example}</p>
          <p>{store.lang === "en" ? chapter.exampleEn : chapter.exampleVi}</p>
        </section>
      ) : null}
      {panel === "words" ? (
        <section className="note-card word-chips">
          {(chapter.newWords || []).map((item) => (
            <button key={item} className="han" onClick={() => setWord(item)}>{item}</button>
          ))}
        </section>
      ) : null}
      <div className={`reader-body ${word ? "with-panel" : ""}`}>
        <div className="lines">
          {chapter.lines.map((item, lineIndex) => (
            <article
              key={lineIndex}
              ref={(node) => { lineRefs.current[lineIndex] = node; }}
              className={`line ${lineIndex === index ? "active" : ""}`}
            >
              <button className="play-mini" onClick={() => { setPlaying(false); setIndex(lineIndex); playLine(lineIndex, ++playToken.current); }}>▶</button>
              <div>
                {!blind ? (
                  <p className="han sentence" style={{ fontSize: store.fontSize }}>
                    {store.showPy ? (
                      <span className="ruby-line">
                        {item.words.map((token, tokenIndex) => (
                          isHan(token) ? (
                            <span className="ruby" key={tokenIndex}>
                              <small>{lex[token]?.py || pinyin(token, { toneType: "symbol" })}</small>
                              <button className="token" onClick={() => { setWord(token); speakChinese(token); }}>{token}</button>
                            </span>
                          ) : <span key={tokenIndex}>{token}</span>
                        ))}
                      </span>
                    ) : item.words.map((token, tokenIndex) => (
                      isHan(token) ? (
                        <button key={tokenIndex} className="token" onClick={() => { setWord(token); speakChinese(token); }}>{token}</button>
                      ) : <span key={tokenIndex}>{token}</span>
                    ))}
                  </p>
                ) : <p className="hidden-line">••••••</p>}
                {store.showTr && !blind ? <p className="translation">{store.lang === "en" ? item.en : item.vi}</p> : null}
              </div>
            </article>
          ))}
          <div className="chapter-end">
            <button className="primary" onClick={() => { store.setValue(`done:${chapter.id}`, "1"); store.checkIn(); navigate(`/quiz/${storyId}/${chapter.id}`); }}>{copy.quiz}</button>
          </div>
        </div>
        {word ? <WordPanel word={word} storyId={storyId} onClose={() => setWord(null)} /> : null}
      </div>
      <footer className="player">
        <button onClick={() => { setPlaying(true); setIndex(0); }}>{copy.listenAll}</button>
        <label className="slider">
          <span>{index + 1} / {chapter.lines.length}</span>
          <input type="range" min={0} max={chapter.lines.length - 1} value={index} onChange={(event) => { setPlaying(false); setIndex(Number(event.target.value)); }} />
        </label>
        <button onClick={() => setIndex((value) => Math.max(0, value - 1))}>⏮</button>
        <button className="play-main" onClick={() => setPlaying((value) => !value)}>{playing ? "❚❚" : "▶"}</button>
        <button onClick={() => setIndex((value) => Math.min(chapter.lines.length - 1, value + 1))}>⏭</button>
        <button className={loop ? "chip on" : "chip"} onClick={() => setLoop((value) => !value)}>{copy.repeat}</button>
        <button
          className="chip"
          onClick={() => {
            if (recording) {
              recorder.current?.stop();
              setRecording(false);
            } else startRecord().catch(() => undefined);
          }}
        >
          {recording ? copy.stopRecord : copy.practice}
        </button>
        {clip ? <button className="chip" onClick={() => new Audio(clip).play()}>{copy.playMine}</button> : null}
        <select value={store.speed} onChange={(event) => store.setValue("speed", event.target.value)}>
          {SPEEDS.map((speed) => <option key={speed} value={speed}>{speed}×</option>)}
        </select>
      </footer>
    </main>
  );
}
