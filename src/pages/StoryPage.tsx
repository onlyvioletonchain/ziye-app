import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { BookOpenIcon, ChevronLeftIcon, DownloadIcon, HeadphonesIcon } from "../components/Icons";
import { t } from "../i18n";
import OfflineStoryGate, { storyBlockedOffline } from "../components/OfflineStoryGate";
import { downloadStoryOffline, loadCatalog, loadStory } from "../lib/library";
import { isStorySavedOffline } from "../lib/offlineAuth";
import { mediaUrl } from "../lib/media";
import { unlockAudio } from "../lib/speech";
import { scoreOf, useStore } from "../state";
import type { CatalogStory, StoryPack } from "../types";

export default function StoryPage() {
  const { storyId = "" } = useParams();
  const store = useStore();
  const copy = t(store.lang);
  const navigate = useNavigate();
  const [meta, setMeta] = useState<CatalogStory | null>(null);
  const [story, setStory] = useState<StoryPack | null>(null);
  const [offline, setOffline] = useState(isStorySavedOffline(storyId));
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    setOffline(isStorySavedOffline(storyId));
    setMissing(false);
    if (storyBlockedOffline(storyId, store.offline)) {
      setMissing(true);
      return;
    }
    loadCatalog().then((catalog) => setMeta(catalog.stories.find((item) => item.id === storyId) || null)).catch(() => setMissing(true));
    loadStory(storyId).then(setStory).catch(() => setMissing(true));
  }, [storyId, store.offline]);

  if (storyBlockedOffline(storyId, store.offline) || (missing && store.offline)) return <OfflineStoryGate storyId={storyId} />;
  if (!meta || !story) return <main className="page"><p>{copy.loading}</p></main>;

  const done = story.chapters.filter((chapter) => store.values[`done:${chapter.id}`] === "1").length;
  const last = Number(store.values[`last:${storyId}`] || story.chapters[0].id);
  const started = done > 0 || story.chapters.some((chapter) => store.values[`pos:${chapter.id}`]);
  const finished = done === story.chapters.length;
  const action = finished ? copy.reread : started ? copy.continue : copy.read;
  const target = story.chapters.find((chapter) => chapter.id === last) || story.chapters[0];

  return (
    <main className="page story-page">
      <Link to="/" className="back-link back"><ChevronLeftIcon /> {copy.back}</Link>
      <section className="story-hero hero">
        <div className="cover">
          <img src={mediaUrl(meta.cover)} alt={store.lang === "en" ? meta.altEn : meta.alt} />
        </div>
        <div className="summary">
          <div className="meta-row meta">
            <span className="chip on">{meta.level}</span>
            <span>{store.lang === "en" ? meta.kindEn : meta.kind}</span>
          </div>
          <h1>{store.lang === "en" ? meta.titleEn : meta.title}</h1>
          <p className="han story-zh subtitle notranslate" translate="no">{meta.zh}</p>
          <div className="hero-actions actions">
            <button className="primary hot" onClick={() => navigate(`/read/${storyId}/${target.id}`)}>
              <BookOpenIcon size={22} /> {action}
            </button>
            <button
              className="ghost"
              onClick={() => {
                unlockAudio();
                navigate(`/read/${storyId}/${story.chapters[0].id}?listen=1`);
              }}
            >
              <HeadphonesIcon size={22} /> {copy.listenStory}
            </button>
          </div>
          <button
            className="text-btn"
            disabled={busy || store.offline}
            onClick={async () => {
              setBusy(true);
              setProgress("");
              const ready = await downloadStoryOffline(storyId, (done, total) => {
                setProgress(`${done}/${total}`);
              });
              setOffline(ready);
              setBusy(false);
              setProgress("");
            }}
          >
            <DownloadIcon size={16} /> {busy ? `${copy.offlineBusy}${progress ? ` ${progress}` : ""}` : offline ? copy.offlineReady : copy.offline}
          </button>
        </div>
      </section>
      <div className="chapter-head listhead">
        <h2>{copy.chapterList}</h2>
        <span className="read-meter finished">
          <span className="dots">
            {story.chapters.map((chapter) => (
              <i key={chapter.id} className={store.values[`done:${chapter.id}`] === "1" ? "done" : ""} />
            ))}
          </span>
          {done}/{story.chapters.length} {copy.readCount}
        </span>
      </div>
      <ol className="chapter-list">
        {story.chapters.map((chapter, index) => {
          const heard = Number(store.values[`pos:${chapter.id}`] || 0);
          const complete = store.values[`done:${chapter.id}`] === "1";
          const best = complete ? scoreOf(store.values, chapter.id) : null;
          const scoreLabel = best ? `${best.score}/${best.total}` : "";
          const perfect = Boolean(best && best.score === best.total);
          return (
            <li key={chapter.id}>
              <Link to={`/read/${storyId}/${chapter.id}`}>
                <b className="number">{String(index + 1).padStart(2, "0")}</b>
                <span className="han notranslate" translate="no">{chapter.title}</span>
                <span>{store.lang === "en" ? chapter.nameEn : chapter.name}</span>
              </Link>
              {complete ? (
                <em
                  className={perfect ? "quiz-perfect" : undefined}
                  aria-label={best ? copy.quizScoreAria.replace("{score}", scoreLabel) : undefined}
                >
                  {best ? <span className="quiz-best">{scoreLabel}</span> : null}
                  ✓
                </em>
              ) : heard ? <em>{Math.min(heard + 1, chapter.lines.length)}/{chapter.lines.length}</em> : <em />}
              <button
                className="ear"
                aria-label={copy.listenStory}
                onClick={() => {
                  unlockAudio();
                  navigate(`/read/${storyId}/${chapter.id}?listen=1`);
                }}
              >
                <HeadphonesIcon size={18} />
              </button>
            </li>
          );
        })}
      </ol>
    </main>
  );
}
