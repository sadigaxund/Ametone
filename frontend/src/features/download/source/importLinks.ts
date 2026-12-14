// Several plugin results at once (docs/plan.md 34, owner 2026-12-11): the same three choices as several files (Add as
// They Are, Review One by One, Review Later). Each link is resolved by its plugin and saved with its own details and
// no effects, one after another; on a processing-only server the finished file goes into this phone's Music Folder.
import { save, savePeek, searchSource, type SaveParams, type SourceSearchResult } from "@/api";
import { isProcessing } from "@/api/server";
import { hasFeature } from "@/api/compat";
import { useConfig } from "@/app/configStore";
import { queryClient } from "@/app/queryClient";
import { toastError, toastInfo } from "@/app/toast";
import { keepProcessed } from "../phone/keepProcessed";

/** A plugin result as a selectable row: its id is unique in the result list. */
export type LinkRow = SourceSearchResult & { id: string };

export const linkRowId = (r: SourceSearchResult) => `${r.source ?? ""}:${r.video_id}`;

/** Whether results can be picked and imported here: a library on the server, or this phone's behind a processing-only
 *  server. A browser on a server without a library only downloads, one at a time. */
export const canImportLinks = () => isProcessing() || !useConfig.getState().config?.browser_download_mode;

/** Review Later needs the server to know `later` on a save (feature "save-later"); the phone holds its own. */
export const canSaveLater = () => isProcessing() || hasFeature(useConfig.getState().config, "save-later");

async function saveLink(r: SourceSearchResult, later: boolean): Promise<"saved" | "already"> {
  const info = await searchSource(r.url);
  const year = info.upload_date && info.upload_date.length >= 4 ? info.upload_date.slice(0, 4) : "";
  const p: SaveParams = {
    url: r.url,
    session_id: Math.random().toString(36).slice(2, 10),
    output_format: "auto",
    delimiter: useConfig.getState().config?.tag_separator || ";",
  };
  const title = (info.title || r.title || "").trim();
  const artist = (info.author || r.author || "").trim();
  if (title) p.meta_title = title;
  if (artist) p.meta_artist = artist;
  if (year) p.meta_year = year;
  if (later && !isProcessing()) p.later = true;
  const body = { metadata_json: null };
  if (!isProcessing()) {
    // The same item with the same details is in the library already: leave it, a batch never overwrites.
    const peek = await savePeek(p, body).catch(() => null);
    if (peek?.exists) return "already";
  }
  const res = await save(p, body);
  if (isProcessing() && res.download_path) await keepProcessed(res.download_path, res.filename ?? "", later);
  return "saved";
}

/** Add as They Are (`later` false) or Review Later (true): every link saved in turn; one toast when all are done. */
export async function importLinks(rows: SourceSearchResult[], later: boolean, quiet = false) {
  if (!rows.length) return;
  if (!quiet) toastInfo(`Adding ${rows.length} track${rows.length === 1 ? "" : "s"}, this takes a while`);
  let saved = 0, already = 0;
  const failed: string[] = [];
  for (const r of rows) {
    try {
      if ((await saveLink(r, later)) === "saved") saved++;
      else already++;
    } catch (e) {
      console.warn("Link import failed", r.url, e);
      failed.push(r.title || r.url);
    }
  }
  // full-refetch: several new tracks saved on the server, whose answers carry no library rows.
  if (saved) await queryClient.invalidateQueries();
  if (quiet) return;
  if (saved) toastInfo(later ? `Sent ${saved} track${saved === 1 ? "" : "s"} to Unresolved` : `Added ${saved} track${saved === 1 ? "" : "s"} to your library`);
  else if (!failed.length) toastInfo(already ? "Nothing new to add, all are in the library" : "Nothing new to add");
  if (failed.length) toastError(`${failed.length} track${failed.length === 1 ? "" : "s"} could not be added`);
}
