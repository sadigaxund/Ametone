import { isPhoneLibrary } from "@/api/server";
import { linkedFile } from "@/api/local/links";
import { APP_BUILD } from "@/app/appBuild";
import { onServer } from "@/features/library/uploadPhone";
import { useKeepAvailable } from "./keep";
import { useOffline, type TrackStatus, type Why } from "./store";

const LABEL: Record<string, string> = {
  kept: "Kept offline",
  auto: "Kept offline automatically",
  downloading: "Downloading for offline",
  stream: "Streams from the server",
  folder: "In your Music Folder",
  phone: "Only in your Music Folder, not on the server",
  both: "In your Music Folder and on the server",
};

export const WAITING: Record<Why, string> = { space: "Waiting for space", wifi: "Waiting for Wi-Fi", server: "Waiting for the server" };

/** The mark: kept / auto when stored, else the in-between state. */
const markOf = (s: TrackStatus) => (s.state === "stored" ? s.origin : s.state);

/** Which S3 offline mark a MediaRow shows before its artist line (`OfflineMark`), plus a words-only label for the row hint. */
export function useTrackOffline(item: { id: number; track_id?: string | null }): { mark: string | undefined; label: string | null } {
  const id = item.id;
  const s = useOffline((st) => st.byTrack[id]);
  const engine = useKeepAvailable();
  // A Music Folder file beside a server (negative id): a phone when the server has it too, else a crossed-out cloud. No
  // marks in the phone's own library.
  if (id < 0) {
    if (isPhoneLibrary()) return { mark: undefined, label: null };
    return onServer(item.track_id ?? "") ? { mark: "folder", label: LABEL.both! } : { mark: "phone", label: LABEL.phone! };
  }
  // A server track whose file is in the Music Folder (uploaded from it, or saved into it): plays from there.
  if (APP_BUILD && linkedFile(item.track_id ?? "")) return { mark: "folder", label: LABEL.folder! };
  // Where this device can keep tracks, the rest are marked stream only (a grey cloud).
  if (!s) return engine ? { mark: "stream", label: LABEL.stream! } : { mark: undefined, label: null };
  const mark = markOf(s);
  return {
    mark,
    label: mark === "downloading" ? `${LABEL[mark]} (${Math.round(s.progress * 100)}%)` : mark === "waiting" ? WAITING[s.why ?? "server"] : LABEL[mark]!,
  };
}
