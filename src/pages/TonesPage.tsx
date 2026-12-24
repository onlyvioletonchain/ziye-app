import { Link } from "react-router-dom";
import { t } from "../i18n";
import { speakChinese } from "../lib/speech";
import { useStore } from "../state";

const TONES = [
  { han: "妈", py: "mā", vi: "mẹ", en: "mother", path: "M8 28 H92" },
  { han: "麻", py: "má", vi: "cây gai", en: "hemp", path: "M8 48 L92 16" },
  { han: "马", py: "mǎ", vi: "ngựa", en: "horse", path: "M8 24 L40 52 L92 18" },
  { han: "骂", py: "mà", vi: "mắng", en: "to scold", path: "M8 16 L92 50" },
  { han: "吗", py: "ma", vi: "trợ từ hỏi", en: "question particle", path: "M8 36 H92" },
];

export default function TonesPage() {
  const store = useStore();
  const copy = t(store.lang);
  return (
    <main className="page tones-page">
      <Link to="/review">‹ {copy.review}</Link>
      <h1>{copy.tones}</h1>
      <button className="primary" onClick={async () => {
        for (const tone of TONES) {
          speakChinese(tone.han);
          await new Promise((resolve) => setTimeout(resolve, 900));
        }
      }}>{copy.listenFive}</button>
      <div className="tone-grid">
        {TONES.map((tone) => (
          <button key={tone.py} className="tone-card" onClick={() => speakChinese(tone.han)}>
            <b className="han">{tone.han}</b>
            <span className="py">{tone.py}</span>
            <span>{store.lang === "en" ? tone.en : tone.vi}</span>
            <svg viewBox="0 0 100 64" aria-hidden="true"><path d={tone.path} /></svg>
          </button>
        ))}
      </div>
      <section className="note-card">
        <b className="han">你好</b>
        <p className="py">nǐ hǎo → ní hǎo</p>
        <p>{copy.toneNote}</p>
        <button className="ghost" onClick={() => speakChinese("你好")}>♪ 你好</button>
      </section>
    </main>
  );
}
