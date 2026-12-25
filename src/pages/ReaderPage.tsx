import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import OfflineStoryGate, { storyBlockedOffline } from "../components/OfflineStoryGate";
import WordPanel from "../components/WordPanel";
import {
  BookOpenIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  EyeIcon,
  HeadphonesIcon,
  MicIcon,
  PauseIcon,
  PlayIcon,
  RepeatIcon,
  SkipBackIcon,
  SkipForwardIcon,
  SunIcon,
} from "../components/Icons";
import { t } from "../i18n";
import { loadCatalog, loadLex, loadStory } from "../lib/library";
import type { LexEntry } from "../types";
import { mediaUrl } from "../lib/media";
import { playUrl, playWordAudio, stopAudio, unlockAudio } from "../lib/speech";
import { pinyin } from "pinyin-pro";
import { displayPinyin, groupWordUnits, isHan } from "../lib/text";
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
  const [switcher, setSwitcher] = useState(false);
  const [blind, setBlind] = useState(store.values.blind === "1");
  const [recording, setRecording] = useState(false);
  const [clip, setClip] = useState<string | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const playToken = useRef(0);
  const lineRefs = useRef<(HTMLElement | null)[]>([]);
  const playingRef = useRef(false);
  const loopRef = useRef(false);
  const speedRef = useRef(store.speed);
  playingRef.current = playing;
  loopRef.current = loop;
  speedRef.current = store.speed;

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
      if (current.audio) {
        await playUrl(mediaUrl(current.audio), speedRef.current);
      }
    } catch {
      // Keep Lin MP3 as the only sentence voice. Ignore a failed clip instead of using robot TTS.
    }
    if (playToken.current !== token) return;
    if (loopRef.current) {
      playLine(lineIndex, token);
      return;
    }
    if (playingRef.current && lineIndex < chapter.lines.length - 1) playLine(lineIndex + 1, token);
    else {
      const finishedChapter = playingRef.current && lineIndex === chapter.lines.length - 1;
      setPlaying(false);
      playingRef.current = false;
      if (finishedChapter) {
        store.checkIn();
      }
    }
  };

  const startFrom = (lineIndex: number, continuous: boolean) => {
    unlockAudio();
    const token = ++playToken.current;
    playingRef.current = continuous;
    setPlaying(continuous);
    setIndex(lineIndex);
    playLine(lineIndex, token);
  };

  const pausePlayback = () => {
    playToken.current += 1;
    playingRef.current = false;
    setPlaying(false);
    stopAudio();
  };

  useEffect(() => {
    if (!playing || !chapter) return;
    if (params.get("listen") !== "1") return;
    const token = ++playToken.current;
    playLine(index, token);
    return () => {
      playToken.current += 1;
      stopAudio();
    };
    // Auto-start listen mode after navigation. Manual play starts inside the tap handler.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chapter?.id]);

  const chapterOptions = useMemo(() => story?.chapters || [], [story]);
  const chapterNumber = chapterOptions.findIndex((item) => item.id === chapter?.id) + 1;

  if (storyBlockedOffline(storyId, store.offline)) return <OfflineStoryGate storyId={storyId} />;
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
        <Link to="/" className="back-link back"><ChevronLeftIcon /> {copy.library}</Link>
        <strong>{store.lang === "en" ? meta.titleEn : meta.title}</strong>
        <div className="reader-toggles">
          <button className={store.showPy ? "chip on" : "chip"} aria-pressed={store.showPy} onClick={() => store.setValue("py", store.showPy ? "0" : "1")}>{copy.pinyin}</button>
          <button className={store.showTr ? "chip on" : "chip"} aria-pressed={store.showTr} onClick={() => store.setValue("tr", store.showTr ? "0" : "1")}>{copy.translate}</button>
          <button className="aa" onClick={() => setSettings((open) => !open)}>{copy.settings}</button>
        </div>
      </header>
      {settings ? (
        <div className="settings-pop dialog-card">
          <button className="panel-close icon-btn" onClick={() => setSettings(false)} aria-label="Close"><CloseIcon size={18} /></button>
          <h2>{copy.howToRead}</h2>
          <div className="setting-row">
            <span>{copy.language}</span>
            <button className="chip" onClick={() => store.setValue("lang", store.lang === "vi" ? "en" : "vi")}>{store.lang === "vi" ? "English" : "Tiếng Việt"}</button>
          </div>
          <div className="setting-row">
            <span>{copy.fontSize}</span>
            <div className="chips">
              {[25, 32, 40].map((size) => (
                <button key={size} className={store.fontSize === size ? "chip on" : "chip"} onClick={() => store.setValue("fontSize", String(size))}>{size}</button>
              ))}
            </div>
          </div>
          <div className="setting-row">
            <span>{copy.darkMode}</span>
            <button className="icon-btn" onClick={() => store.setValue("theme", store.theme === "dark" ? "light" : "dark")} aria-label={copy.theme}>
              <SunIcon />
            </button>
          </div>
          <div className="setting-row">
            <span>{copy.listenHide}</span>
            <button className="text-btn" onClick={() => { setBlind((value) => !value); store.setValue("blind", blind ? "0" : "1"); }}>{copy.blind}</button>
          </div>
          <p className="muted">{copy.listenHint}</p>
        </div>
      ) : null}
      <div className="readtitle">
        <button onClick={() => setSwitcher(true)}>
          <b>{store.lang === "en" ? `Chapter ${String(chapterNumber).padStart(2, "0")}` : `Chương ${String(chapterNumber).padStart(2, "0")}`}</b>
          <span className="han notranslate" translate="no">{chapter.title}</span>
          <ChevronDownIcon />
        </button>
        <button className={`icon-btn ${blind ? "on" : ""}`} onClick={() => setBlind((value) => !value)} aria-label={copy.blindOn}>
          <EyeIcon />
        </button>
      </div>
      {blind ? <p className="blind-banner">{copy.blindOn}</p> : null}
      {switcher ? (
        <div className="modal-backdrop" onClick={() => setSwitcher(false)}>
          <section className="dialog-card chapter-dialog" onClick={(event) => event.stopPropagation()}>
            <button className="panel-close icon-btn" onClick={() => setSwitcher(false)} aria-label="Close"><CloseIcon size={18} /></button>
            <h2>{store.lang === "en" ? meta.titleEn : meta.title}</h2>
            {chapterOptions.map((item, itemIndex) => (
              <button
                key={item.id}
                className="row"
                onClick={() => {
                  setSwitcher(false);
                  navigate(`/read/${storyId}/${item.id}`);
                }}
              >
                <span className="num">{String(itemIndex + 1).padStart(2, "0")}</span>
                <span>{store.lang === "en" ? item.nameEn : item.name}</span>
                <ChevronRightIcon size={18} />
              </button>
            ))}
            <div className="note-card">
              <b>{copy.patterns} · {store.lang === "en" ? `Chapter ${String(chapterNumber).padStart(2, "0")}` : `Chương ${String(chapterNumber).padStart(2, "0")}`}</b>
              <p className="han notranslate" translate="no">{chapter.pattern}</p>
              <p>{store.lang === "en" ? chapter.tipEn || chapter.tip : chapter.tip}</p>
              <p className="han notranslate" translate="no">{chapter.example}</p>
            </div>
            <button className="primary wide" onClick={() => {
              const next = chapter.focus?.[0] || chapter.newWords?.[0] || null;
              setSwitcher(false);
              if (next) {
                playWordAudio(next, lex[next]);
                setWord(next);
              }
            }}>{copy.newWords}</button>
          </section>
        </div>
      ) : null}
      <div className={`reader-body ${word ? "with-panel" : ""}`}>
        <div className="lines">
          {chapter.lines.map((item, lineIndex) => (
            <article
              key={lineIndex}
              ref={(node) => { lineRefs.current[lineIndex] = node; }}
              className={`line ${lineIndex === index ? "active" : ""} ${item.br && lineIndex > 0 ? "para" : ""}`}
            >
              <button
                className="play-mini cue"
                onClick={() => {
                  pausePlayback();
                  startFrom(lineIndex, false);
                }}
              >
                {lineIndex === index && playing ? <PauseIcon size={14} /> : <PlayIcon size={14} />}
              </button>
              <div>
                {!blind ? (
                  <p className="han sentence notranslate" translate="no" style={{ fontSize: store.fontSize }}>
                    {groupWordUnits(item.words, lex).map((group, groupIndex) => (
                      <span className="unit" key={groupIndex}>
                        {group.map((tokenIndex) => {
                          const token = item.words[tokenIndex];
                          const clickable = Boolean(lex[token]);
                          const hanToken = isHan(token);
                          const reading = displayPinyin(token, tokenIndex, item.words, lex) || lex[token]?.py || (hanToken ? pinyin(token, { toneType: "symbol" }) : "");
                          const openWord = () => {
                            playWordAudio(token, lex[token]);
                            setIndex(lineIndex);
                            setWord(token);
                          };
                          if (!clickable && !hanToken) {
                            return <span className="cn punctuation" key={tokenIndex}>{token}</span>;
                          }
                          if (!clickable && hanToken) {
                            return (
                              <span className="ruby notranslate" translate="no" key={tokenIndex}>
                                {store.showPy && reading ? <small className="notranslate" translate="no">{reading}</small> : null}
                                <span className="cn notranslate" translate="no">{token}</span>
                              </span>
                            );
                          }
                          return (
                            <span className="ruby notranslate" translate="no" key={tokenIndex}>
                              {store.showPy ? <small className="notranslate" translate="no">{reading}</small> : null}
                              <button className={`token ${word === token ? "highlight" : ""}`} onClick={openWord}>{token}</button>
                            </span>
                          );
                        })}
                      </span>
                    ))}
                  </p>
                ) : <p className="hidden-line">••••••</p>}
                {store.showTr && !blind ? <p className="translation">{store.lang === "en" ? item.en : item.vi}</p> : null}
              </div>
            </article>
          ))}
          <div className="chapter-end">
            <button className="primary" onClick={() => { store.checkIn(); navigate(`/quiz/${storyId}/${chapter.id}`); }}>
              <BookOpenIcon size={18} /> {copy.quiz}
            </button>
          </div>
        </div>
        {word ? <WordPanel word={word} storyId={storyId} chapterId={chapter.id} onClose={() => setWord(null)} /> : null}
      </div>
      <footer className="player">
        <button
          className="whole listen-all"
          onClick={() => startFrom(0, true)}
        >
          <HeadphonesIcon size={18} /> {copy.listenAll}
        </button>
        <div className="controls">
          <label className="slider seek">
            <span>{index + 1} / {chapter.lines.length}</span>
            <input type="range" min={0} max={chapter.lines.length - 1} value={index} onChange={(event) => { pausePlayback(); setIndex(Number(event.target.value)); }} />
          </label>
          <button className="icon-btn skip-prev" onClick={() => { pausePlayback(); setIndex((value) => Math.max(0, value - 1)); }} aria-label="Previous"><SkipBackIcon size={18} /></button>
          <button
            className="play-main play"
            onClick={() => {
              if (playing) pausePlayback();
              else startFrom(index, true);
            }}
          >
            {playing ? <PauseIcon size={22} /> : <PlayIcon size={22} />}
          </button>
          <button className="icon-btn skip-next" onClick={() => { pausePlayback(); setIndex((value) => Math.min(chapter.lines.length - 1, value + 1)); }} aria-label="Next"><SkipForwardIcon size={18} /></button>
        </div>
        <div className="opts">
          <button className={loop ? "chip on" : "chip"} onClick={() => setLoop((value) => !value)} aria-label={copy.repeat} title={copy.repeat}>
            <RepeatIcon size={18} />
          </button>
          <button
            className="icon-btn"
            aria-label={recording ? copy.stopRecord : copy.practice}
            onClick={() => {
              if (recording) {
                recorder.current?.stop();
                setRecording(false);
              } else startRecord().catch(() => undefined);
            }}
          >
            <MicIcon size={18} />
          </button>
          {clip ? <button className="chip" onClick={() => { unlockAudio(); new Audio(clip).play(); }}>{copy.playMine}</button> : null}
          <label className="speed">
            {store.speed}×
            <select value={store.speed} onChange={(event) => store.setValue("speed", event.target.value)} aria-label="Speed">
              {SPEEDS.map((speed) => <option key={speed} value={speed}>{speed}×</option>)}
            </select>
          </label>
        </div>
      </footer>
    </main>
  );
}
