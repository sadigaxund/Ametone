import type { FxPresetsDoc, HistoryEntry, TrackEffects } from "@/api";
import { lookMatches, orderedLooks } from "@/features/download/effects/looks";
import { activePills } from "@/features/download/effects/pills";
import { stateFromTrack } from "@/features/library/edit/fxSwap";
import { fmtDuration } from "@/util/format";

export type HistoryChange = HistoryEntry["what"][number];

export const FIELD_NAMES: Record<string, string> = {
  title: "Title", subtitle: "Subtitle", artists: "Artist", albums: "Album", genres: "Genre", year: "Year", cover: "Cover", cut: "Cut", effects: "Effects",
};
export const fieldName = (f: string) => FIELD_NAMES[f] ?? f.replace(/^custom:/, "");

/** "Today, 14:02", "22 Dec, 19:40". */
export function whenText(iso: string): string {
  const d = new Date(iso), now = new Date();
  const time = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const day = d.toDateString() === now.toDateString() ? "Today"
    : d.toLocaleDateString([], { day: "numeric", month: "short", ...(d.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }) });
  return `${day}, ${time}`;
}

function effectsText(v: unknown, doc: FxPresetsDoc): string {
  const e = stateFromTrack((v ?? {}) as TrackEffects), on = activePills(e).map((p) => p.text), n = on.length;
  if (!n) return "None";
  return orderedLooks(doc).find((l) => lookMatches(e, l))?.name ?? (n < 3 ? on.join(", ") : `${n} effects`);
}

export function textOf(field: string, v: unknown, doc: FxPresetsDoc): string {
  if (field === "effects") return effectsText(v, doc);
  if (field === "cut") {
    const [a, b] = (v ?? [0, null]) as [number, number | null];
    return a || b ? `${fmtDuration(a)} – ${b ? fmtDuration(b) : "End"}` : "Whole Track";
  }
  return (Array.isArray(v) ? v.join(", ") : String(v ?? "")) || "Empty";
}
