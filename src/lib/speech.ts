let current: HTMLAudioElement | null = null;

export function stopAudio() {
  if (current) {
    current.pause();
    current = null;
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

export function playUrl(url: string, rate: number) {
  stopAudio();
  return new Promise<void>((resolve, reject) => {
    const audio = new Audio(url);
    current = audio;
    audio.playbackRate = rate;
    audio.onended = () => {
      if (current === audio) current = null;
      resolve();
    };
    audio.onerror = () => reject(new Error("audio failed"));
    audio.play().catch(reject);
  });
}
