import type { Catalog, LexEntry, StoryPack } from "../types";

function defaultMediaUrl(rel: string | null | undefined) {
  if (!rel) return "";
  if (/^https?:\/\//.test(rel)) return rel;
  if (rel.startsWith("/")) return rel;
  return `/library/${rel.replace(/^\//, "")}`;
}

function defaultClipUrl(entry?: Pick<LexEntry, "clip" | "version"> | null) {
  if (!entry?.clip) return "";
  return `${entry.clip}${entry.version ? `?v=${entry.version}` : ""}`;
}

export const DOWNLOAD_CONCURRENCY = 6;
export const TONE_URLS = [0, 1, 2, 3, 4].map((index) => `/tones/${index}.mp3`);
export const SHELL_STATIC_URLS = [
  "/",
  "/index.html",
  "/manifest.webmanifest",
  "/fonts/ziye-sc.woff",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/apple-touch-icon.png",
  ...TONE_URLS,
];

export interface OfflineUrlPlan {
  storyJson: string;
  sentenceAudio: string[];
  wordAudio: string[];
  extras: string[];
  shell: string[];
}

function unique(urls: Array<string | null | undefined>): string[] {
  return [...new Set(urls.filter((url): url is string => Boolean(url)))];
}

export function collectStoryWords(story: StoryPack): string[] {
  const words = new Set<string>();
  for (const chapter of story.chapters) {
    for (const word of chapter.focus || []) words.add(word);
    for (const word of chapter.newWords || []) words.add(word);
    for (const line of chapter.lines) {
      for (const word of line.words || []) words.add(word);
    }
    for (const question of chapter.questions || []) {
      for (const token of question.tokens || []) words.add(token);
      for (const option of question.options || []) words.add(option);
    }
    for (const word of Object.keys(chapter.quizVocab || {})) words.add(word);
  }
  return [...words];
}

export function collectWordClipUrls(
  story: StoryPack,
  lex: Record<string, LexEntry>,
  clipUrl: (entry?: Pick<LexEntry, "clip" | "version"> | null) => string = defaultClipUrl,
): string[] {
  const urls: string[] = [];
  for (const word of collectStoryWords(story)) {
    const fromLex = clipUrl(lex[word]);
    if (fromLex) urls.push(fromLex);
  }
  for (const chapter of story.chapters) {
    for (const entry of Object.values(chapter.quizVocab || {})) {
      const clip = clipUrl(entry);
      if (clip) urls.push(clip);
    }
  }
  return unique(urls);
}

export function collectSentenceAudioUrls(story: StoryPack, toMedia: (rel: string) => string = defaultMediaUrl): string[] {
  return unique(story.chapters.flatMap((chapter) => chapter.lines.map((line) => (line.audio ? toMedia(line.audio) : ""))));
}

export function parseAssetUrlsFromHtml(html: string): string[] {
  const urls: string[] = [];
  const patterns = [
    /<script[^>]+src=["']([^"']+)["']/gi,
    /<link[^>]+href=["']([^"']+)["']/gi,
  ];
  for (const pattern of patterns) {
    for (const match of html.matchAll(pattern)) {
      const href = match[1];
      if (!href || href.startsWith("http://") || href.startsWith("https://") || href.startsWith("//")) continue;
      if (href.startsWith("/assets/") || href.endsWith(".css") || href.endsWith(".js")) urls.push(href);
    }
  }
  return unique(urls);
}

export function parseFontUrlsFromCss(css: string, cssUrl = "/"): string[] {
  const urls: string[] = [];
  for (const match of css.matchAll(/url\((['"]?)([^'")]+)\1\)/gi)) {
    const raw = match[2].trim();
    if (!raw || raw.startsWith("data:")) continue;
    if (raw.startsWith("http://") || raw.startsWith("https://") || raw.startsWith("//")) continue;
    if (raw.startsWith("/")) {
      urls.push(raw);
      continue;
    }
    try {
      urls.push(new URL(raw, `https://ziye.local${cssUrl.startsWith("/") ? cssUrl : `/${cssUrl}`}`).pathname);
    } catch {
      urls.push(raw);
    }
  }
  return unique(urls.filter((url) => /\.(woff2?|ttf|otf)$/i.test(url.split("?")[0])));
}

export function collectStoryOfflineUrls(input: {
  storyId: string;
  story: StoryPack;
  catalog: Catalog;
  lex: Record<string, LexEntry>;
  toMedia?: (rel: string) => string;
  clipUrl?: (entry?: Pick<LexEntry, "clip" | "version"> | null) => string;
  shellUrls?: string[];
}): OfflineUrlPlan {
  const toMedia = input.toMedia || defaultMediaUrl;
  const meta = input.catalog.stories.find((item) => item.id === input.storyId);
  return {
    storyJson: toMedia(`stories/${input.storyId}.json`),
    sentenceAudio: collectSentenceAudioUrls(input.story, toMedia),
    wordAudio: collectWordClipUrls(input.story, input.lex, input.clipUrl || defaultClipUrl),
    extras: unique([
      toMedia("catalog.json"),
      toMedia("lex.json"),
      toMedia("vocab-index.json"),
      toMedia("search-index.json"),
      meta ? toMedia(meta.cover) : "",
      meta ? toMedia(meta.thumb) : "",
    ]),
    shell: unique([...(input.shellUrls || SHELL_STATIC_URLS)]),
  };
}

export async function mapPool<T, R>(
  items: T[],
  limit: number,
  worker: (item: T, index: number) => Promise<R>,
): Promise<PromiseSettledResult<R>[]> {
  const results: PromiseSettledResult<R>[] = new Array(items.length);
  let next = 0;
  const run = async () => {
    while (next < items.length) {
      const index = next;
      next += 1;
      try {
        results[index] = { status: "fulfilled", value: await worker(items[index], index) };
      } catch (reason) {
        results[index] = { status: "rejected", reason };
      }
    }
  };
  const size = Math.max(1, Math.min(limit, items.length || 1));
  await Promise.all(Array.from({ length: items.length ? size : 0 }, () => run()));
  return results;
}

export async function collectRuntimeShellUrls(fetchImpl: typeof fetch = fetch): Promise<string[]> {
  const urls = new Set(SHELL_STATIC_URLS);
  try {
    const response = await fetchImpl("/");
    if (response.ok) {
      const html = await response.text();
      for (const asset of parseAssetUrlsFromHtml(html)) urls.add(asset);
    }
  } catch {
    // Keep the static shell list if index.html cannot be read.
  }
  for (const asset of [...urls]) {
    if (!asset.endsWith(".css")) continue;
    try {
      const response = await fetchImpl(asset);
      if (!response.ok) continue;
      const css = await response.text();
      for (const font of parseFontUrlsFromCss(css, asset)) urls.add(font);
    } catch {
      // Skip a stylesheet that cannot be parsed.
    }
  }
  return [...urls];
}

export function requiredDownloadSucceeded(
  plan: OfflineUrlPlan,
  succeeded: Set<string>,
): boolean {
  if (!succeeded.has(plan.storyJson)) return false;
  return plan.sentenceAudio.every((url) => succeeded.has(url));
}
