import { useEffect, useState } from "react";
import { NavLink, Route, Routes, useLocation } from "react-router-dom";
import { BookOpenIcon, MoonIcon, SunIcon } from "./components/Icons";
import { t } from "./i18n";
import { useStore } from "./state";
import LibraryPage from "./pages/LibraryPage";
import StoryPage from "./pages/StoryPage";
import ReaderPage from "./pages/ReaderPage";
import QuizPage from "./pages/QuizPage";
import VocabPage from "./pages/VocabPage";
import ReviewPage from "./pages/ReviewPage";
import TonesPage from "./pages/TonesPage";
import ResultsPage from "./pages/ResultsPage";
import ProfileModal from "./components/ProfileModal";
import LoginGate from "./components/LoginGate";

export default function App() {
  const store = useStore();
  const location = useLocation();
  const copy = t(store.lang);
  const [profile, setProfile] = useState(false);
  const immersive = location.pathname.startsWith("/read/") || location.pathname.startsWith("/quiz/");

  useEffect(() => {
    if (!store.user) setProfile(false);
  }, [store.user]);

  if (!store.ready) return <main className="gate"><p>{copy.loading}</p></main>;
  if (!store.user) return <LoginGate />;

  return (
    <div className="app">
      {!immersive && (
        <header className="topbar">
          <NavLink to="/" className="brand-lockup">
            <BookOpenIcon size={42} />
            <strong>Ziye</strong> <span className="han">紫页</span>
          </NavLink>
          <nav>
            <NavLink to="/" end>{copy.library}</NavLink>
            <NavLink to="/vocab">{copy.vocab}</NavLink>
            <NavLink to="/review">{copy.review}</NavLink>
          </nav>
          <div className="top-actions">
            {store.offline ? <span className="offline-badge" role="status">{copy.offlineBadge}</span> : null}
            <button className="lang-switch" onClick={() => store.setValue("lang", store.lang === "vi" ? "en" : "vi")}>
              {store.lang === "vi" ? "English" : "Tiếng Việt"}
            </button>
            <button className="icon-btn" aria-label={copy.theme} onClick={() => store.setValue("theme", store.theme === "dark" ? "light" : "dark")}>
              {store.theme === "dark" ? <SunIcon /> : <MoonIcon />}
            </button>
            <button className="avatar" onClick={() => setProfile(true)} aria-label={store.user.name}>
              {store.user.avatar ? <img src={store.user.avatar} alt="" /> : store.user.name.slice(0, 1).toUpperCase()}
            </button>
          </div>
        </header>
      )}
      <Routes>
        <Route path="/" element={<LibraryPage />} />
        <Route path="/story/:storyId" element={<StoryPage />} />
        <Route path="/read/:storyId/:chapterId" element={<ReaderPage />} />
        <Route path="/quiz/:storyId/:chapterId" element={<QuizPage />} />
        <Route path="/vocab" element={<VocabPage />} />
        <Route path="/review" element={<ReviewPage />} />
        <Route path="/review/tones" element={<TonesPage />} />
        <Route path="/results" element={<ResultsPage />} />
      </Routes>
      {immersive && store.offline ? <span className="offline-badge floating" role="status">{copy.offlineBadge}</span> : null}
      {profile ? <ProfileModal onClose={() => setProfile(false)} /> : null}
    </div>
  );
}
