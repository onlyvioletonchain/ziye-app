import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import CheerCard from "../components/CheerCard";
import OfflineStoryGate, { storyBlockedOffline } from "../components/OfflineStoryGate";
import WordPanel from "../components/WordPanel";
import { ChevronLeftIcon } from "../components/Icons";
import { t } from "../i18n";
import { loadLex, loadStory } from "../lib/library";
import { nextChapterAfter, quizFinishPath } from "../lib/nextChapter";
import { clearQuizProgress, loadQuizProgress, saveQuizProgress } from "../lib/quizProgress";
import { mediaUrl } from "../lib/media";
import { playUrl, playWordAudio, unlockAudio } from "../lib/speech";
import { isHan } from "../lib/text";
import { useStore } from "../state";
import type { Chapter, LexEntry, Question } from "../types";

function tokensFor(question: Question, lex: Record<string, LexEntry>) {
  if (question.tokens?.length) return question.tokens;
  const keys = Object.keys(lex).sort((a, b) => b.length - a.length);
  const text = question.zh;
  const words: string[] = [];
  let i = 0;
  while (i < text.length) {
    const hit = keys.find((key) => text.startsWith(key, i));
    if (hit) {
      words.push(hit);
      i += hit.length;
    } else {
      words.push(text[i]);
      i += 1;
    }
  }
  return words;
}

export default function QuizPage() {
  const { storyId = "", chapterId = "" } = useParams();
  const store = useStore();
  const copy = t(store.lang);
  const [chapter, setChapter] = useState<Chapter | null>(null);
  const [lex, setLex] = useState<Record<string, LexEntry>>({});
  const [queue, setQueue] = useState<number[]>([]);
  const [cursor, setCursor] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [showPy, setShowPy] = useState(false);
  const [showTr, setShowTr] = useState(false);
  const [wrong, setWrong] = useState<number[]>([]);
  const [correct, setCorrect] = useState(0);
  const [retryMode, setRetryMode] = useState(false);
  const [done, setDone] = useState(false);
  const [word, setWord] = useState<string | null>(null);
  const [storyTitle, setStoryTitle] = useState("");
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const restoredPick = useRef<{ cursor: number; picked: number | null } | null>(null);
  const progressRef = useRef({
    chapter: null as Chapter | null,
    chapterId,
    retryMode,
    done,
    queue,
    cursor,
    correct,
    wrong,
    picked,
  });
  progressRef.current = { chapter, chapterId, retryMode, done, queue, cursor, correct, wrong, picked };

  useEffect(() => {
    setChapter(null);
    setQueue([]);
    setCursor(0);
    setPicked(null);
    setWrong([]);
    setCorrect(0);
    setRetryMode(false);
    setDone(false);
    setChapters([]);
    loadStory(storyId).then((story) => {
      const found = story.chapters.find((item) => String(item.id) === chapterId) || null;
      setChapters(story.chapters);
      setChapter(found);
      setStoryTitle(found?.name || "");
      const fresh = found ? found.questions.map((_, index) => index) : [];
      const saved = found ? loadQuizProgress(chapterId, found.questions.length) : null;
      if (saved) {
        restoredPick.current = { cursor: saved.cursor, picked: saved.picked };
        setQueue(saved.queue);
        setCursor(saved.cursor);
        setCorrect(saved.correct);
        setWrong(saved.wrong);
        setPicked(saved.picked);
      } else {
        restoredPick.current = null;
        setQueue(fresh);
        setCursor(0);
        setCorrect(0);
        setWrong([]);
        setPicked(null);
      }
    });
    loadLex().then(setLex);
  }, [storyId, chapterId]);

  useEffect(() => {
    setShowPy(false);
    setShowTr(false);
    if (restoredPick.current && restoredPick.current.cursor === cursor && !retryMode) {
      setPicked(restoredPick.current.picked);
      return;
    }
    restoredPick.current = null;
    setPicked(null);
  }, [cursor, retryMode]);

  useEffect(() => {
    if (!chapter || retryMode || done || !queue.length) return;
    const answered = correct + wrong.length;
    if (cursor === 0 && picked === null && answered === 0) {
      clearQuizProgress(chapterId);
      return;
    }
    saveQuizProgress(chapterId, {
      cursor,
      correct,
      wrong,
      queue,
      picked,
      questionCount: chapter.questions.length,
    });
  }, [chapter, chapterId, retryMode, done, queue, cursor, correct, wrong, picked]);

  useEffect(() => {
    const persist = () => {
      const current = progressRef.current;
      if (!current.chapter || current.retryMode || current.done || !current.queue.length) return;
      const answered = current.correct + current.wrong.length;
      if (current.cursor === 0 && current.picked === null && answered === 0) {
        clearQuizProgress(current.chapterId);
        return;
      }
      saveQuizProgress(current.chapterId, {
        cursor: current.cursor,
        correct: current.correct,
        wrong: current.wrong,
        queue: current.queue,
        picked: current.picked,
        questionCount: current.chapter.questions.length,
      });
    };
    window.addEventListener("pagehide", persist);
    return () => {
      window.removeEventListener("pagehide", persist);
      persist();
    };
  }, [storyId, chapterId]);

  if (storyBlockedOffline(storyId, store.offline)) return <OfflineStoryGate storyId={storyId} />;
  if (!chapter) return <main className="page"><p>{copy.loading}</p></main>;
  const questionIndex = queue[cursor];
  const question = chapter.questions[questionIndex];

  const finishRound = (finalCorrect: number, missed: number[]) => {
    if (!retryMode) {
      const label = `${finalCorrect}/${chapter.questions.length}`;
      const previous = store.values[`best:${chapter.id}`];
      const prevScore = previous ? Number(previous.split("/")[0]) : -1;
      if (finalCorrect >= prevScore) store.setValue(`best:${chapter.id}`, label);
      store.setValue(`done:${chapter.id}`, "1");
    } else {
      store.setValue(`retry:${chapter.id}`, `${finalCorrect}/${queue.length}`);
    }
    store.checkIn();
    clearQuizProgress(chapter.id);
    setDone(true);
    setWrong(missed);
  };

  if (done) {
    const shown = retryMode ? store.values[`retry:${chapter.id}`] || `${correct}/${queue.length}` : `${correct}/${chapter.questions.length}`;
    const [got, all] = shown.split("/").map(Number);
    const nextChapter = nextChapterAfter(chapters, chapter.id);
    const finishTo = quizFinishPath(storyId, chapters, chapter.id);
    return (
      <main className="page quiz-page">
        <Link to={`/story/${storyId}`} className="back-link"><ChevronLeftIcon /> {storyTitle}</Link>
        <section className="quiz-card">
          <h1>{retryMode ? copy.retryScore : copy.score}</h1>
          <p className="score-big">{shown}</p>
          <CheerCard correct={got || 0} total={all || 0} lang={store.lang} />
          <div className="quiz-result-actions">
            {wrong.length ? (
              <button
                className="primary"
                onClick={() => {
                  setRetryMode(true);
                  setQueue(wrong);
                  setCursor(0);
                  setCorrect(0);
                  setWrong([]);
                  setDone(false);
                }}
              >
                {copy.retryWrong}
              </button>
            ) : null}
            <Link className="primary" to={finishTo}>
              {nextChapter ? copy.nextChapter : copy.backToStory}
            </Link>
          </div>
        </section>
      </main>
    );
  }

  const choose = (option: number) => {
    if (picked !== null) return;
    setPicked(option);
    const ok = option === question.answer;
    if (ok) setCorrect((value) => value + 1);
    else setWrong((value) => [...value, questionIndex]);
  };

  const advance = () => {
    if (cursor + 1 >= queue.length) {
      finishRound(correct, wrong);
      return;
    }
    setCursor((value) => value + 1);
  };

  const evidence = chapter.lines[question.evidence];

  return (
    <main className="page quiz-page">
      <div className="quiz-top">
        <Link to={`/read/${storyId}/${chapter.id}`} className="back-link"><ChevronLeftIcon /> {store.lang === "en" ? chapter.nameEn : chapter.name}</Link>
        <div>
          <button className={showPy ? "chip on" : "chip"} onClick={() => setShowPy((value) => !value)}>{copy.pinyin}</button>
          <button className={showTr ? "chip on" : "chip"} onClick={() => setShowTr((value) => !value)}>{copy.translate}</button>
        </div>
      </div>
      <section className="quiz-card">
        <div className="quiz-meta">
          <span>{copy.question} {cursor + 1} / {queue.length}</span>
        </div>
        {showPy ? <p className="py notranslate" translate="no">{question.py}</p> : null}
        <h1 className="han notranslate" translate="no">
          {tokensFor(question, lex).map((token, index) => {
            const entry = chapter.quizVocab?.[token] || lex[token];
            return isHan(token) && entry ? (
              <button
                key={index}
                className="token qToken"
                onClick={() => {
                  playWordAudio(token, entry);
                  setWord(token);
                }}
              >
                {token}
              </button>
            ) : <span key={index}>{token}</span>;
          })}
        </h1>
        {showTr ? <p>{store.lang === "en" ? question.en : question.vi}</p> : null}
        <div className="options">
          {question.options.map((option, index) => (
            <div
              key={option}
              role="button"
              tabIndex={0}
              className={`option ${picked === null ? "" : index === question.answer ? "right" : picked === index ? "miss" : ""}`}
              onClick={() => choose(index)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") choose(index);
              }}
            >
              <b>{String.fromCharCode(65 + index)}</b>
              <span className="option-copy">
                <span className="han notranslate" translate="no">{option}</span>
                {showPy && question.optionPy[index] ? <small className="py notranslate" translate="no">{question.optionPy[index]}</small> : null}
                {showTr ? <small>{store.lang === "en" ? question.optionsEn[index] : question.optionsVi[index]}</small> : null}
              </span>
            </div>
          ))}
        </div>
        {picked !== null ? (
          <div className="explain">
            <strong>{picked === question.answer ? copy.correct : copy.wrong}</strong>
            <p>{store.lang === "en" ? question.whyEn : question.whyVi}</p>
            {evidence ? (
              <button className="evidence" onClick={() => { if (evidence.audio) { unlockAudio(); playUrl(mediaUrl(evidence.audio), store.speed).catch(() => undefined); } }}>
                <span>{copy.evidence}</span>
                <span className="han notranslate" translate="no">{evidence.zh}</span>
              </button>
            ) : null}
            <button className="primary" onClick={advance}>{copy.next}</button>
          </div>
        ) : null}
      </section>
      {word ? <WordPanel word={word} storyId={storyId} chapterId={chapter.id} onClose={() => setWord(null)} /> : null}
    </main>
  );
}
