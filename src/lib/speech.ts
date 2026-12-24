import type { LexEntry } from "../types";

let shared: HTMLAudioElement | null = null;
let generation = 0;

function audioElement() {
  if (!shared) {
    shared = new Audio();
    shared.preload = "auto";
    shared.preservesPitch = true;
    (shared as HTMLAudioElement & { playsInline: boolean }).playsInline = true;
    shared.setAttribute("playsinline", "true");
    shared.setAttribute("webkit-playsinline", "true");
  }
  return shared;
}

function applyRate(audio: HTMLAudioElement, rate: number) {
  try {
    audio.playbackRate = rate;
  } catch {
    // iOS can throw if metadata is not ready yet.
  }
}

function isAbort(error: unknown) {
  return Boolean(error && typeof error === "object" && "name" in error && (error as { name: string }).name === "AbortError");
}

export function unlockAudio() {
  audioElement();
}

export function stopAudio() {
  generation += 1;
  if (shared) {
    shared.pause();
  }
  if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
}

export function speakChinese(text: string, rate = 0.9) {
  if (!text || typeof speechSynthesis === "undefined") return;
  speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = "zh-CN";
  utter.rate = rate;
  speechSynthesis.speak(utter);
}

export function wordClipUrl(entry?: Pick<LexEntry, "clip" | "version"> | null) {
  if (!entry?.clip) return "";
  return `${entry.clip}${entry.version ? `?v=${entry.version}` : ""}`;
}

export function playWordAudio(word: string, entry?: Pick<LexEntry, "clip" | "version"> | null) {
  unlockAudio();
  if (entry?.clip) {
    playUrl(wordClipUrl(entry), 1).catch(() => undefined);
    return;
  }
  speakChinese(word);
}

export function playUrl(url: string, rate: number) {
  const audio = audioElement();
  const token = ++generation;
  audio.pause();
  audio.src = url;
  applyRate(audio, rate);

  const onMeta = () => applyRate(audio, rate);
  const onPlaying = () => applyRate(audio, rate);
  audio.addEventListener("loadedmetadata", onMeta);
  audio.addEventListener("playing", onPlaying);

  return new Promise<void>((resolve, reject) => {
    const cleanup = () => {
      audio.removeEventListener("loadedmetadata", onMeta);
      audio.removeEventListener("playing", onPlaying);
      if (audio.onended === onEnded) audio.onended = null;
      if (audio.onerror === onError) audio.onerror = null;
    };
    const onEnded = () => {
      if (token !== generation) return;
      cleanup();
      resolve();
    };
    const onError = () => {
      if (token !== generation) return;
      cleanup();
      reject(new Error("audio failed"));
    };
    audio.onended = onEnded;
    audio.onerror = onError;
    const pending = audio.play();
    applyRate(audio, rate);
    pending?.catch((error) => {
      if (token !== generation || isAbort(error)) {
        cleanup();
        resolve();
        return;
      }
      cleanup();
      reject(error);
    });
  });
}
