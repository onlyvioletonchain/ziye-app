const KEY_RE = /^(done|best|retry|pos|read|save|know|last|fav|checkin|src|origin):[^:\s]{1,80}$|^(lang|theme|fontSize|py|tr|speed|blind)$/;

export function isProgressKey(key) {
  return typeof key === "string" && key.length <= 120 && KEY_RE.test(key);
}

export function isProgressValue(value) {
  return typeof value === "string" && value.length <= 2000;
}

export function checkinKeys(entries) {
  return entries
    .filter((entry) => entry.key.startsWith("checkin:") && entry.value && entry.value !== "0")
    .map((entry) => entry.key.slice("checkin:".length));
}
