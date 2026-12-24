export type Lang = "vi" | "en";
export type Theme = "dark" | "light";

export interface CatalogStory {
  id: string;
  title: string;
  zh: string;
  titleEn: string;
  level: string;
  kind: string;
  kindEn: string;
  alt: string;
  altEn: string;
  cover: string;
  thumb: string;
  chapterIds: number[];
  chapterCount: number;
  order: number;
  hasAudio: boolean;
  fallbackCover: boolean;
}

export interface Catalog {
  version: number;
  stories: CatalogStory[];
}

export interface Line {
  zh: string;
  vi: string;
  en: string;
  words: string[];
  py: string;
  audio: string | null;
  br?: boolean;
}

export interface Question {
  vi: string;
  zh: string;
  en: string;
  options: string[];
  optionsVi: string[];
  optionsEn: string[];
  answer: number;
  evidence: number;
  whyVi: string;
  whyEn: string;
  py: string;
  optionPy: string[];
  tokens?: string[];
}

export interface Chapter {
  id: number;
  title: string;
  name: string;
  nameEn: string;
  theme: string;
  themeEn: string;
  py: string;
  pattern: string;
  tip: string;
  tipEn: string;
  example: string;
  exampleVi: string;
  exampleEn: string;
  focus: string[];
  newWords: string[];
  lines: Line[];
  questions: Question[];
  quizVocab?: Record<string, LexEntry>;
}

export interface StoryPack {
  id: string;
  chapters: Chapter[];
}

export interface LexEntry {
  py: string;
  vi: string;
  en: string;
  clip: string | null;
  version?: string;
}

export interface VocabIndex {
  order: string[];
  firstStory: Record<string, string>;
  firstChapter: Record<string, number>;
  storyNew: Record<string, string[]>;
  chapterNew: Record<string, string[]>;
  examples: Record<string, { storyId: string; chapterId: number; zh: string; vi: string; en: string; audio: string | null }>;
}

export interface User {
  id: string;
  name: string;
  email: string;
  avatar?: string;
}
