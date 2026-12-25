export interface QuizProgress {
  cursor: number;
  correct: number;
  wrong: number[];
  queue: number[];
  picked: number | null;
  questionCount: number;
}

export interface LocalStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function quizProgressKey(chapterId: string | number): string {
  return `ziye.quizProgress.${chapterId}`;
}

function localStore(storage?: LocalStore | null): LocalStore | null {
  if (storage) return storage;
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function isIndexList(value: unknown, questionCount: number, expectedLength: number): value is number[] {
  if (!Array.isArray(value) || value.length !== expectedLength) return false;
  const seen = new Set<number>();
  for (const item of value) {
    if (!Number.isInteger(item) || item < 0 || item >= questionCount || seen.has(item)) return false;
    seen.add(item);
  }
  return true;
}

export function isValidQuizProgress(value: unknown, questionCount: number): value is QuizProgress {
  if (!value || typeof value !== "object") return false;
  const data = value as Partial<QuizProgress>;
  if (data.questionCount !== questionCount) return false;
  if (!Number.isInteger(questionCount) || questionCount <= 0) return false;
  if (!isIndexList(data.queue, questionCount, questionCount)) return false;
  if (!Number.isInteger(data.cursor) || data.cursor! < 0 || data.cursor! >= questionCount) return false;
  if (!Number.isInteger(data.correct) || data.correct! < 0 || data.correct! > questionCount) return false;
  if (!Array.isArray(data.wrong) || data.wrong.some((item) => !Number.isInteger(item) || item < 0 || item >= questionCount)) {
    return false;
  }
  if (data.picked !== null && (!Number.isInteger(data.picked) || data.picked! < 0)) return false;
  const answered = data.correct! + data.wrong!.length;
  if (answered > questionCount) return false;
  if (data.picked === null && answered !== data.cursor) return false;
  if (data.picked !== null && answered !== data.cursor! + 1) return false;
  return true;
}

export function saveQuizProgress(chapterId: string | number, progress: QuizProgress, storage?: LocalStore | null): void {
  try {
    localStore(storage)?.setItem(quizProgressKey(chapterId), JSON.stringify(progress));
  } catch {
    // Local-only resume; ignore write failures.
  }
}

export function loadQuizProgress(
  chapterId: string | number,
  questionCount: number,
  storage?: LocalStore | null,
): QuizProgress | null {
  try {
    const raw = localStore(storage)?.getItem(quizProgressKey(chapterId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!isValidQuizProgress(parsed, questionCount)) {
      clearQuizProgress(chapterId, storage);
      return null;
    }
    return parsed;
  } catch {
    clearQuizProgress(chapterId, storage);
    return null;
  }
}

export function clearQuizProgress(chapterId: string | number, storage?: LocalStore | null): void {
  try {
    localStore(storage)?.removeItem(quizProgressKey(chapterId));
  } catch {
    // Ignore storage failures.
  }
}
