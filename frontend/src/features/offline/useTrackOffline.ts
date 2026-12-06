import { useKeepAvailable } from "./keep";
import { useOffline, type TrackStatus } from "./store";

const LABEL: Record<string, string> = {
  kept: "Kept offline",
  auto: "On this device",
  waiting: "Waiting for space",
  downloading: "Downloading for offline",
  stream: "Streams from the server",
};

/** `data-offline` value: kept / auto when stored, else the in-between state. */
const markOf = (s: TrackStatus) => (s.state === "stored" ? s.origin : s.state);

/** Props that draw the S3 offline mark on a MediaRow (see app.css), plus a words-only label for the row hint. */
export function useTrackOffline(id: number): { rowProps: { "data-offline"?: string }; label: string | null } {
  const s = useOffline((st) => st.byTrack[id]);
  const engine = useKeepAvailable();
  // A phone track (negative id) is a file on this phone: no mark, like everything in a library that lives here.
  if (id < 0) return { rowProps: {}, label: null };
  // Where this device can keep tracks, the rest are marked stream only (a grey cloud).
  if (!s) return engine ? { rowProps: { "data-offline": "stream" }, label: LABEL.stream! } : { rowProps: {}, label: null };
  const mark = markOf(s);
  return {
    rowProps: { "data-offline": mark },
    label: mark === "downloading" ? `${LABEL[mark]} (${Math.round(s.progress * 100)}%)` : LABEL[mark]!,
  };
}
