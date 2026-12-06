import { isPhoneLibrary } from "@/api/server";
import { linkedFile } from "@/api/local/links";
import { APP_BUILD } from "@/app/appBuild";
import { onServer } from "@/features/library/uploadPhone";
import { useKeepAvailable } from "./keep";
import { useOffline, type TrackStatus } from "./store";

const LABEL: Record<string, string> = {
  kept: "Kept offline",
  auto: "On this device",
  waiting: "Waiting for space",
  downloading: "Downloading for offline",
  stream: "Streams from the server",
  folder: "In your Music Folder",
  phone: "Only on this phone, not on the server",
};

/** `data-offline` value: kept / auto when stored, else the in-between state. */
const markOf = (s: TrackStatus) => (s.state === "stored" ? s.origin : s.state);

/** Props that draw the S3 offline mark on a MediaRow (see app.css), plus a words-only label for the row hint. */
export function useTrackOffline(item: { id: number; track_id?: string | null }): { rowProps: { "data-offline"?: string }; label: string | null } {
  const id = item.id;
  const s = useOffline((st) => st.byTrack[id]);
  const engine = useKeepAvailable();
  // A file in the Music Folder beside a server (negative id, On This Phone): marked while it is not on the server,
  // so what still needs uploading shows (the "Not on Server" filter lists those). The phone's own library: no marks.
  if (id < 0) {
    return !isPhoneLibrary() && !onServer(item.track_id ?? "") ? { rowProps: { "data-offline": "phone" }, label: LABEL.phone! } : { rowProps: {}, label: null };
  }
  // A server track whose file is in the Music Folder (uploaded from it, or saved into it): plays from there.
  if (APP_BUILD && linkedFile(item.track_id ?? "")) return { rowProps: { "data-offline": "folder" }, label: LABEL.folder! };
  // Where this device can keep tracks, the rest are marked stream only (a grey cloud).
  if (!s) return engine ? { rowProps: { "data-offline": "stream" }, label: LABEL.stream! } : { rowProps: {}, label: null };
  const mark = markOf(s);
  return {
    rowProps: { "data-offline": mark },
    label: mark === "downloading" ? `${LABEL[mark]} (${Math.round(s.progress * 100)}%)` : LABEL[mark]!,
  };
}
