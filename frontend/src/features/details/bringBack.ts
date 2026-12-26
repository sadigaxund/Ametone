// An old value of History put back: into the open editor, or into a library song's details before Save.
import { mediaUrl, type TrackEffects } from "@/api";
import { toastFail } from "@/app/toastFail";
import { openRange } from "@/features/download/preview/controller";
import { currentFx, fxFrom } from "@/features/download/preview/mixFx";
import { stateFromTrack } from "@/features/library/edit/fxSwap";
import { useEffects } from "@/stores/downloadEffects";
import { useMeta } from "@/stores/downloadMeta";
import { useEditTrack } from "@/stores/editTrack";
import { usePreview } from "@/stores/previewStore";
import { pictureData } from "./coverSize";
import type { HistoryChange } from "./historyText";
import { plainly, type Mine } from "./plan";
import { intoCard, mineOfEditor } from "./take";

const list = (v: unknown) => (Array.isArray(v) ? v.map(String) : v ? [String(v)] : []);

/** The song's details with this change's old value in place. */
function put(m: Mine, c: HistoryChange): Mine {
  if (c.field === "title" || c.field === "subtitle" || c.field === "year") return { ...m, [c.field]: String(c.old ?? "") };
  if (c.field === "artists" || c.field === "albums" || c.field === "genres") return { ...m, [c.field]: list(c.old) };
  if (!c.field.startsWith("custom:")) return m;
  const key = c.field.slice(7), values = list(c.old), i = m.tags.findIndex((t) => t.key.trim().toLowerCase() === key.toLowerCase());
  if (i < 0) return values.length ? { ...m, tags: [...m.tags, { key, values }] } : m;
  return { ...m, tags: values.length ? m.tags.map((t, k) => (k === i ? { ...t, values } : t)) : m.tags.filter((_, k) => k !== i) };
}

const text = (v: string[]) => v.map(plainly).join("\n") + v.join("\n");

/** Is this change's old value what the song has now? */
export function valueIsNow(c: HistoryChange, m: Mine): boolean {
  if (c.field === "cover") return !!c.old && useMeta.getState().thumbSrc.includes(String(c.old));
  if (c.field === "cut") {
    const p = usePreview.getState(), [a, b] = c.old as [number, number | null];
    return Math.abs(p.start - (a || 0)) < 0.05 && Math.abs(p.end - (b || p.duration)) < 1;
  }
  if (c.field === "effects") return JSON.stringify(fxFrom(stateFromTrack(c.old as TrackEffects))) === JSON.stringify(currentFx());
  const of = (x: Mine) => (c.field.startsWith("custom:") ? x.tags.find((t) => t.key.trim().toLowerCase() === c.field.slice(7).toLowerCase())?.values ?? [] : list(x[c.field as "title"]));
  return text(of(put(m, c))) === text(of(m));
}
valueIsNow.put = put;

/** The cut and the effects need the track's original. */
export function inEditor(c: HistoryChange): boolean {
  if (c.field === "cover") return !!c.old;
  return c.field !== "cut" && c.field !== "effects" ? true : !!useEditTrack.getState().editing?.hasOriginal;
}

/** Into the editor at once; its own Save saves. */
export async function bringBack(cs: HistoryChange[]) {
  let m = mineOfEditor(useMeta.getState());
  for (const c of cs) {
    if (c.field === "cover") {
      try {
        const url = mediaUrl(`/covers/${String(c.old)}`), { base64 } = await pictureData(url);
        useMeta.getState().patch({ thumbSrc: url, thumbBase64: base64 });
      } catch (e) {
        toastFail("This picture is no longer kept", "Old cover failed", e);
      }
    } else if (c.field === "effects") {
      useEffects.getState().patch(stateFromTrack(c.old as TrackEffects));
    } else if (c.field === "cut") {
      const [a, b] = c.old as [number, number | null];
      openRange(a || null, b, null);
    } else m = put(m, c);
  }
  intoCard(m);
}
