// The whole picture behind each one chosen or adjusted on this page, until it is saved and kept with it (LIB-77).
import { getWhole, putWhole, sourcePicture, type PictureOf, type Whole } from "@/api";
import { hasFeature } from "@/api/compat";
import { useConfig } from "@/app/configStore";
import { pictureData } from "@/features/details/coverSize";
import { resizeImageFile } from "@/util/image";
import { START, WHOLE_MAX } from "./cut";

const wholes = new Map<string, Whole>(); // the picture as it will be saved -> what it was cut from
export function noteWhole(base64: string, whole: Whole) {
  wholes.set(base64, whole);
  for (const k of wholes.keys()) { if (wholes.size <= 6) break; wholes.delete(k); }
}

/** A chosen file, at most `max` px as it is saved; its larger version is remembered for Adjust. */
export async function choosePicture(file: File, max: number): Promise<{ dataUrl: string; base64: string }> {
  const [small, large] = await Promise.all([resizeImageFile(file, max), resizeImageFile(file, WHOLE_MAX)]);
  noteWhole(small.base64, { full: large.base64, fit: START });
  return small;
}

/** After a save: keeps what the saved picture was cut from. Without it Adjust starts from the saved picture. */
export async function keepWhole(of: PictureOf, base64: string | null | undefined) {
  const w = base64 ? wholes.get(base64) : undefined;
  const phone = of.kind === "track" && Number(of.id) < 0;
  if (!w || !(phone || canKeep())) return;
  await putWhole(of, w).catch((e: unknown) => console.warn("[adjust] the whole picture was not kept", e));
}
const canKeep = () => { const c = useConfig.getState().config; return c?.library?.mode === "phone" || hasFeature(c, "adjust"); };

/** What is on screen now, unsaved (`base64`) or stored (`of`), or only an address (`src`; `link`: an opened link's). */
export interface Shown { base64?: string | null; of?: PictureOf | null; src: string; link?: string }

/** What Adjust starts from. */
export async function wholeOf({ base64, of, src, link }: Shown): Promise<Whole> {
  if (base64) return wholes.get(base64) ?? { full: base64, fit: START };
  const kept = of && (canKeep() || Number(of.id) < 0) ? await getWhole(of).catch(() => null) : null;
  if (kept) return kept;
  const inline = /^data:[^,]*;base64,(.+)$/.exec(src);
  if (inline) return { full: inline[1]!, fit: START };
  // The whole of it, not the size a list asked for.
  const url = src.replace(/([?&])s=\d+(&|$)/, "$1").replace(/[?&]$/, "");
  const full = await pictureData(url).then((d) => d.base64).catch(async (e: unknown) => {
    if (!link) throw e;
    return sourcePicture(link);
  });
  return { full, fit: START };
}
