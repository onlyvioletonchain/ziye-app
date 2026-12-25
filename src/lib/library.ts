import { mediaUrl } from "./media";
import {
  collectRuntimeShellUrls,
  collectStoryOfflineUrls,
  DOWNLOAD_CONCURRENCY,
  mapPool,
  requiredDownloadSucceeded,
} from "./offlineDownload";
import { wordClipUrl } from "./speech";
import { markStorySavedOffline, OFFLINE_CACHE } from "./offlineAuth";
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

async function cacheUrl(cache: Cache, url: string): Promise<string> {
  const response = await fetch(url, { credentials: "same-origin" });
  if (!response.ok) throw new Error(`Missing ${url}`);
  await cache.put(url, response.clone());
  return url;
}

export async function downloadStoryOffline(
  storyId: string,
  onProgress?: (done: number, total: number) => void,
) {
  const cache = await caches.open(OFFLINE_CACHE);
  const story = await loadStory(storyId);
  const catalog = await loadCatalog();
  const lex = await loadLex();
  const shell = await collectRuntimeShellUrls();
  const plan = collectStoryOfflineUrls({
    storyId,
    story,
    catalog,
    lex,
    shellUrls: shell,
    toMedia: mediaUrl,
    clipUrl: wordClipUrl,
  });
  const urls = [...new Set([
    plan.storyJson,
    ...plan.sentenceAudio,
    ...plan.wordAudio,
    ...plan.extras,
    ...plan.shell,
  ])];
  const succeeded = new Set<string>();
  let done = 0;
  onProgress?.(0, urls.length);
  await mapPool(urls, DOWNLOAD_CONCURRENCY, async (url) => {
    try {
      await cacheUrl(cache, url);
      succeeded.add(url);
    } finally {
      done += 1;
      onProgress?.(done, urls.length);
    }
  });
  const ready = requiredDownloadSucceeded(plan, succeeded);
  if (ready) markStorySavedOffline(storyId);
  return ready;
}
