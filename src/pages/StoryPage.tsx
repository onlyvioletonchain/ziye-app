import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { t } from "../i18n";
import { downloadStoryOffline, loadCatalog, loadStory } from "../lib/library";
import { mediaUrl } from "../lib/media";
import { useStore } from "../state";
import type { CatalogStory, StoryPack } from "../types";

export default function StoryPage() {
  const { storyId = "" } = useParams();
  const store = useStore();
  const copy = t(store.lang);
  const navigate = useNavigate();
  const [meta, setMeta] = useState<CatalogStory | null>(null);
  const [story, setStory] = useState<StoryPack | null>(null);
  const [offline, setOffline] = useState(localStorage.getItem(`ziye.offline.${storyId}`) === "1");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    loadCatalog().then((catalog) => setMeta(catalog.stories.find((item) => item.id === storyId) || null));
    loadStory(storyId).then(setStory);
  }, [storyId]);

  if (!meta || !story) return <main className="page"><p>{copy.loading}</p></main>;

  const done = story.chapters.filter((chapter) => store.values[`done:${chapter.id}`] === "1").length;
  const last = Number(store.values[`last:${storyId}`] || story.chapters[0].id);
  const started = done > 0 || story.chapters.some((chapter) => store.values[`pos:${chapter.id}`]);
  const finished = done === story.chapters.length;
  const action = finished ? copy.reread : started ? copy.continue : copy.read;
  const target = story.chapters.find((chapter) => chapter.id === last) || story.chapters[0];

  return (
    <main className="page story-page">
      <Link to="/" className="back-link">‹ {copy.back}</Link>
      <section className="story-hero">
        <img src={mediaUrl(meta.cover)} alt={store.lang === "en" ? meta.altEn : meta.alt} />
        <div>
          <div className="chips">
            <span className="chip on">{meta.level}</span>
            <span className="chip">{store.lang === "en" ? meta.kindEn : meta.kind}</span>
          </div>
          <h1>{store.lang === "en" ? meta.titleEn : meta.title}</h1>
          <p className="han story-zh">{meta.zh}</p>
          <div className="hero-actions">
            <button className="primary" onClick={() => navigate(`/read/${storyId}/${target.id}`)}>{action}</button>
            <button className="ghost" onClick={() => navigate(`/read/${storyId}/${story.chapters[0].id}?listen=1`)}>{copy.listenStory}</button>
          </div>
          <button
            className="text-btn"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              await downloadStoryOffline(storyId);
              setOffline(true);
              setBusy(false);
            }}
          >
            {busy ? copy.offlineBusy : offline ? copy.offlineReady : copy.offline}
          </button>
        </div>
      </section>
      <div className="chapter-head">
        <h2>{copy.chapterList}</h2>
        <span className="read-meter">
          <span className="progress"><i style={{ width: `${(done / story.chapters.length) * 100}%` }} /></span>
          {done}/{story.chapters.length} {copy.readCount}
        </span>
      </div>
      <ol className="chapter-list">
        {story.chapters.map((chapter, index) => (
          <li key={chapter.id}>
            <Link to={`/read/${storyId}/${chapter.id}`}>
              <b>{String(index + 1).padStart(2, "0")}</b>
              <span className="han">{chapter.title}</span>
              <span>{store.lang === "en" ? chapter.nameEn : chapter.name}</span>
            </Link>
            {store.values[`done:${chapter.id}`] === "1" ? <em>✓</em> : <em />}
            <button aria-label={copy.listenStory} onClick={() => navigate(`/read/${storyId}/${chapter.id}?listen=1`)}>🎧</button>
          </li>
        ))}
      </ol>
    </main>
  );
}
