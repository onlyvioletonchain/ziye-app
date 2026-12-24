import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { VolumeIcon } from "../components/Icons";
import { t } from "../i18n";
import { playUrl, stopAudio, unlockAudio } from "../lib/speech";
import { useStore } from "../state";

const TONES = [
  { han: "妈", py: "mā", contourVi: "Ngang", contourEn: "High and level", vi: "mẹ", en: "mom", path: "M5 6H43", stroke: 3 },
  { han: "麻", py: "má", contourVi: "Lên", contourEn: "Rising", vi: "tê", en: "numb", path: "M5 23Q18 27 43 5", stroke: 3 },
  { han: "马", py: "mǎ", contourVi: "Hạ rồi lên", contourEn: "Falling then rising", vi: "ngựa", en: "horse", path: "M5 13Q24 43 43 8", stroke: 3 },
  { han: "骂", py: "mà", contourVi: "Xuống", contourEn: "Falling", vi: "mắng", en: "to scold", path: "M5 5L43 28", stroke: 3 },
  { han: "吗", py: "ma", contourVi: "Nhẹ", contourEn: "Neutral", vi: "trợ từ hỏi", en: "question particle", path: "M21 16h6", stroke: 6 },
];

export default function TonesPage() {
  const store = useStore();
  const copy = t(store.lang);
  const [active, setActive] = useState<number | null>(null);
  const [series, setSeries] = useState(false);
  const playToken = useRef(0);

  const stop = () => {
    playToken.current += 1;
    setSeries(false);
    setActive(null);
    stopAudio();
  };

  const playTone = async (index: number, asSeries = false) => {
    unlockAudio();
    const token = ++playToken.current;
    setSeries(asSeries);
    setActive(index);
    try {
      await playUrl(`/tones/${index}.mp3`, 1);
    } catch {
      if (token === playToken.current) {
        setSeries(false);
        setActive(null);
      }
      return;
    }
    if (token !== playToken.current) return;
    if (asSeries && index < 4) {
      await playTone(index + 1, true);
      return;
    }
    setSeries(false);
    setActive(null);
  };

  return (
    <main className="page tones-page">
      <Link to="/review">‹ {copy.review}</Link>
      <h1>{copy.tonesTitle}</h1>
      <button
        className="primary"
        onClick={() => {
          if (series) stop();
          else playTone(0, true);
        }}
      >
        {series ? copy.stop : copy.listenFive}
      </button>
      <div className="tone-grid">
        {TONES.map((tone, index) => (
          <div key={tone.py} className="tone-line" data-on={active === index ? "true" : "false"}>
            <b className="han notranslate" translate="no">{tone.han}</b>
            <span className="py notranslate" translate="no">{tone.py}</span>
            <svg viewBox="0 0 48 32" aria-hidden="true">
              <path d={tone.path} strokeWidth={tone.stroke} />
            </svg>
            <span>{store.lang === "en" ? `${tone.contourEn} · ${tone.en}` : `${tone.contourVi} · ${tone.vi}`}</span>
            <button
              className="icon-btn"
              aria-label={store.lang === "en" ? `Play ${tone.py}` : `Nghe ${tone.py}`}
              onClick={() => playTone(index, false)}
            >
              <VolumeIcon size={18} />
            </button>
          </div>
        ))}
      </div>
      <section className="note-card">
        <b className="han notranslate" translate="no">你好</b>
        <p className="py notranslate" translate="no">nǐ hǎo → ní hǎo</p>
        <p>{copy.toneNote}</p>
      </section>
    </main>
  );
}
