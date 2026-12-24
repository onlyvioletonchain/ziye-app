let mediaBase = (import.meta.env.VITE_MEDIA_BASE_URL || "/library").replace(/\/$/, "");

export function setMediaBase(url: string) {
  mediaBase = (url || "/library").replace(/\/$/, "");
}

export function mediaUrl(rel: string | null | undefined) {
  if (!rel) return "";
  if (/^https?:\/\//.test(rel)) return rel;
  if (rel.startsWith("/")) return rel;
  return `${mediaBase}/${rel.replace(/^\//, "")}`;
}

export function mediaBaseUrl() {
  return mediaBase;
}
