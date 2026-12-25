export interface ChapterRef {
  id: string | number;
}

export function nextChapterAfter<T extends ChapterRef>(
  chapters: readonly T[],
  chapterId: string | number,
): T | null {
  const index = chapters.findIndex((chapter) => String(chapter.id) === String(chapterId));
  if (index < 0) return null;
  return chapters[index + 1] ?? null;
}

export function quizFinishPath(
  storyId: string,
  chapters: readonly ChapterRef[],
  chapterId: string | number,
): string {
  const next = nextChapterAfter(chapters, chapterId);
  return next ? `/read/${storyId}/${next.id}` : `/story/${storyId}`;
}
