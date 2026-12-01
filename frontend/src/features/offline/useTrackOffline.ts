import type { CSSProperties } from "react";
import { useOffline, type TrackStatus } from "./store";

const LABEL: Record<string, string> = {
  kept: "Kept offline",
  auto: "On this device",
  waiting: "Waiting for space",
  downloading: "Downloading for offline",
};

/** `data-offline` value: kept / auto when stored, else the in-between state. */
const markOf = (s: TrackStatus) => (s.state === "stored" ? s.origin : s.state);

/** Props that draw the S3 offline mark on a MediaRow (see app.css), plus a words-only label for the row hint. */
export function useTrackOffline(id: number): { rowProps: { "data-offline"?: string; style?: CSSProperties }; label: string | null } {
  const s = useOffline((st) => st.byTrack[id]);
  if (!s) return { rowProps: {}, label: null };
  const mark = markOf(s);
  const pct = Math.round(s.progress * 100);
  return {
    rowProps: { "data-offline": mark, style: mark === "downloading" ? ({ "--offline-p": s.progress } as CSSProperties) : undefined },
    label: mark === "downloading" ? `${LABEL[mark]} (${pct}%)` : LABEL[mark]!,
  };
}
