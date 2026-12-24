import { useEffect, useRef, useState, type FormEvent } from "react";
import { BookOpenIcon, MoonIcon, SunIcon } from "./Icons";
import { t } from "../i18n";
import { useStore } from "../state";
import type { Lang, Theme } from "../types";

type Mode = "signin" | "setup";

function errorMessage(code: string, copy: ReturnType<typeof t>) {
  if (code === "email not invited") return copy.emailNotInvited;
  if (code === "invalid invite code") return copy.invalidInvite;
  if (code === "account already exists") return copy.accountExists;
  if (code === "invalid email or password") return copy.invalidCredentials;
  if (code === "password must be 8 to 128 characters") return copy.passwordTooShort;
  if (code === "password mismatch") return copy.passwordMismatch;
  return copy.authFailed;
}

export default function LoginGate() {
  const store = useStore();
  const [lang, setLang] = useState<Lang>(store.lang);
  const [theme, setTheme] = useState<Theme>(store.theme);
  const copy = t(lang);
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const errorRef = useRef<HTMLParagraphElement | null>(null);

  useEffect(() => {
    if (error) errorRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [error]);

  useEffect(() => {
    const light = theme === "light";
    document.documentElement.classList.toggle("dark", !light);
    document.documentElement.dataset.theme = light ? "light" : "dark";
    document.documentElement.lang = lang;
  }, [theme, lang]);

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
  }, [store.googleClientId, copy.invited, store.loginGoogle]);

  const switchMode = (next: Mode) => {
    setMode(next);
    setError("");
    setPassword("");
    setConfirm("");
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    if (password.length < 8) {
      setError(copy.passwordTooShort);
      return;
    }
    if (mode === "setup" && password !== confirm) {
      setError(copy.passwordMismatch);
      return;
    }
    setBusy(true);
    try {
      if (mode === "signin") await store.loginPassword(email, password);
      else await store.registerPassword({ email, password, inviteCode, name });
    } catch (err) {
      const code = err instanceof Error ? err.message : "";
      setError(errorMessage(code, copy));
      if (code === "account already exists") setMode("signin");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="gate">
      <div className="gate-toolbar">
        <button className="lang-switch" type="button" onClick={() => setLang(lang === "vi" ? "en" : "vi")}>
          {lang === "vi" ? "English" : "Tiếng Việt"}
        </button>
        <button className="icon-btn" type="button" aria-label={copy.theme} onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>
          {theme === "dark" ? <SunIcon /> : <MoonIcon />}
        </button>
      </div>
      <section className="auth-card dialog-card">
        <div className="brand-lockup">
          <BookOpenIcon size={42} />
          <div>
            <strong>Ziye</strong> <span className="han">紫页</span>
          </div>
        </div>
        <h1>{mode === "signin" ? copy.signIn : copy.firstTimeSetup}</h1>
        <p className="muted">{copy.invited}</p>
        <div className="auth-tabs" role="tablist" aria-label={copy.signIn}>
          <button type="button" role="tab" aria-selected={mode === "signin"} className={mode === "signin" ? "on" : ""} onClick={() => switchMode("signin")}>
            {copy.signIn}
          </button>
          <button type="button" role="tab" aria-selected={mode === "setup"} className={mode === "setup" ? "on" : ""} onClick={() => switchMode("setup")}>
            {copy.firstTimeSetup}
          </button>
        </div>
        <form onSubmit={submit}>
          <label>
            {copy.email}
            <input type="email" autoComplete="email" inputMode="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
          </label>
          {mode === "setup" ? (
            <>
              <label>
                {copy.displayName}
                <input type="text" autoComplete="nickname" value={name} onChange={(event) => setName(event.target.value)} />
              </label>
              <label>
                {copy.inviteCode}
                <input type="text" autoComplete="one-time-code" value={inviteCode} onChange={(event) => setInviteCode(event.target.value)} required />
              </label>
            </>
          ) : null}
          <label>
            {copy.password}
            <input
              type="password"
              autoComplete={mode === "signin" ? "current-password" : "new-password"}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              minLength={8}
              maxLength={128}
              required
            />
          </label>
          {mode === "setup" ? (
            <label>
              {copy.confirmPassword}
              <input type="password" autoComplete="new-password" value={confirm} onChange={(event) => setConfirm(event.target.value)} minLength={8} maxLength={128} required />
            </label>
          ) : null}
          {error ? <p className="error" role="alert" ref={errorRef}>{error}</p> : null}
          <button className="primary wide" type="submit" disabled={busy}>
            {mode === "signin" ? copy.signIn : copy.createPassword}
          </button>
        </form>
        {store.googleClientId ? <div id="google-btn" /> : null}
      </section>
    </main>
  );
}
