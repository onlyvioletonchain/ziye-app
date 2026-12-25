import { Link } from "react-router-dom";
import { t } from "../i18n";
import { isStorySavedOffline } from "../lib/offlineAuth";
import { useStore } from "../state";

export function storyBlockedOffline(storyId: string, offline: boolean) {
  return Boolean(offline && storyId && !isStorySavedOffline(storyId));
}

export default function OfflineStoryGate({ storyId: _storyId }: { storyId: string }) {
  const store = useStore();
  const copy = t(store.lang);
  return (
    <main className="page">
      <p className="offline-note" role="status">{copy.offlineMissing}</p>
      <Link to="/" className="back-link">{copy.back}</Link>
    </main>
  );
}
