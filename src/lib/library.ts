import { mediaUrl } from "./media";
import type { Catalog, LexEntry, StoryPack, VocabIndex } from "../types";

let catalogPromise: Promise<Catalog> | null = null;
let lexPromise: Promise<Record<string, LexEntry>> | null = null;
let vocabPromise: Promise<VocabIndex> | null = null;
let searchPromise: Promise<{ id: string; text: string }[]> | null = null;
const stories = new Map<string, Promise<StoryPack>>();

async function getJson<T>(rel: string): Promise<T> {
  const response = await fetch(mediaUrl(rel));
  if (!response.ok) throw new Error(`Missing ${rel}`);
  return response.json() as Promise<T>;
}

export function loadCatalog() {
  catalogPromise ??= getJson<Catalog>("catalog.json");
  return catalogPromise;
}

export function loadLex() {
  lexPromise ??= getJson<Record<string, LexEntry>>("lex.json");
  return lexPromise;
}

export function loadVocab() {
  vocabPromise ??= getJson<VocabIndex>("vocab-index.json");
  return vocabPromise;
}

export function loadSearch() {
  searchPromise ??= getJson<{ id: string; text: string }[]>("search-index.json");
  return searchPromise;
}

export function loadStory(id: string) {
  if (!stories.has(id)) stories.set(id, getJson<StoryPack>(`stories/${id}.json`));
  return stories.get(id)!;
}

export async function downloadStoryOffline(storyId: string) {
  const cache = await caches.open("ziye-offline-v1");
  const story = await loadStory(storyId);
  const catalog = await loadCatalog();
  const meta = catalog.stories.find((item) => item.id === storyId);
  const urls = [
    mediaUrl("catalog.json"),
    mediaUrl("lex.json"),
    mediaUrl("vocab-index.json"),
    mediaUrl(`stories/${storyId}.json`),
    meta ? mediaUrl(meta.cover) : "",
    meta ? mediaUrl(meta.thumb) : "",
    ...story.chapters.flatMap((chapter) => chapter.lines.map((line) => mediaUrl(line.audio))),
  ].filter(Boolean);
  await Promise.all(urls.map(async (url) => {
    const response = await fetch(url);
    if (response.ok) await cache.put(url, response);
  }));
  localStorage.setItem(`ziye.offline.${storyId}`, "1");
}
