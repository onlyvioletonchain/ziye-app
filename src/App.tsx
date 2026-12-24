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

function LoginGate() {
  const store = useStore();
  const copy = t(store.lang);
  const [name, setName] = useState("violet");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!store.googleClientId) return;
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.onload = () => {
      const google = (window as unknown as { google?: { accounts: { id: { initialize: (opts: unknown) => void; renderButton: (el: HTMLElement, opts: unknown) => void } } } }).google;
      const host = document.getElementById("google-btn");
      if (!google || !host) return;
      google.accounts.id.initialize({
        client_id: store.googleClientId,
        callback: async (response: { credential: string }) => {
          try {
            await store.loginGoogle(response.credential);
          } catch {
            setError(copy.invited);
          }
        },
      });
      google.accounts.id.renderButton(host, { theme: "outline", size: "large", text: "signin_with" });
    };
    document.body.appendChild(script);
    return () => script.remove();
  }, [store.googleClientId]);

  return (
    <main className="gate">
      <div className="brand-lockup">
        <BookOpenIcon size={42} />
        <div>
          <strong>Ziye</strong> <span className="han">紫页</span>
        </div>
      </div>
      <h1>{copy.signIn}</h1>
      <p>{copy.invited}</p>
      {store.googleClientId ? <div id="google-btn" /> : null}
      {store.devAuth ? (
        <form
          onSubmit={async (event) => {
            event.preventDefault();
            await store.loginDev(name);
          }}
        >
          <label>
            {copy.localName}
            <input value={name} onChange={(event) => setName(event.target.value)} />
          </label>
          <button className="primary" type="submit">{copy.continueLocal}</button>
        </form>
      ) : null}
      {error ? <p className="error">{error}</p> : null}
    </main>
  );
}

export default function App() {
  const store = useStore();
  const location = useLocation();
  const copy = t(store.lang);
  const [profile, setProfile] = useState(false);
  const immersive = location.pathname.startsWith("/read/") || location.pathname.startsWith("/quiz/");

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
            <button className="lang-switch" onClick={() => store.setValue("lang", store.lang === "vi" ? "en" : "vi")}>
              {store.lang === "vi" ? "English" : "Tiếng Việt"}
            </button>
            <button className="icon-btn" aria-label={copy.theme} onClick={() => store.setValue("theme", store.theme === "dark" ? "light" : "dark")}>
              {store.theme === "dark" ? <SunIcon /> : <MoonIcon />}
            </button>
            <button className="avatar" onClick={() => setProfile(true)} aria-label={store.user.name}>
              {store.user.name.slice(0, 1).toUpperCase()}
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
      {profile ? <ProfileModal onClose={() => setProfile(false)} /> : null}
    </div>
  );
}
