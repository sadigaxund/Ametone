// An audio file opened with the desktop app (DSK-24): its bytes become a file of the page, played from a blob address.
import { listLibrary, type LibraryItem } from "@/api";
import { desktop } from "@/app/desktop";
import { uploadLocalFile } from "@/features/download/source/actions";
import { useImportPrefs } from "@/stores/importPrefs";

/** Files opened lately by their address, for Previous and Import; older ones are let go. */
const held = new Map<string, { file: File; path: string }>();
const KEEP = 5;

const typeOf = (name: string) => ({ mp3: "audio/mpeg", flac: "audio/flac", wav: "audio/wav", m4a: "audio/mp4", mp4: "audio/mp4", ogg: "audio/ogg", oga: "audio/ogg", opus: "audio/ogg" })[name.split(".").pop()!.toLowerCase()] ?? "";

/** The handed file as a track: the library's own when it is one. `made` builds a track from a file outside it. */
export async function readDesktopFile(made: (uri: string, name: string) => LibraryItem): Promise<LibraryItem> {
  const f = await desktop?.readFile?.();
  if (!f) throw new Error("no file was handed over");
  const d = f.details;
  if (d.track_id) {
    const own = (await listLibrary()).items.find((t) => t.track_id === d.track_id);
    if (own) return own;
  }
  if (!f.bytes) throw new Error(`${f.name}: its track is not in the list`);
  const file = new File([f.bytes], f.name, { type: typeOf(f.name) }), uri = URL.createObjectURL(file);
  held.set(uri, { file, path: f.path });
  for (const [old] of held) {
    if (held.size <= KEEP) break;
    URL.revokeObjectURL(old);
    held.delete(old);
  }
  const t = made(uri, f.name);
  return {
    ...t, title: d.title || t.title, artists: d.artists ?? [], album: d.album ?? "", albums: d.album ? [d.album] : [], genres: d.genres ?? [],
    year: d.year || null, duration: d.duration ?? 0, file: { uri, name: f.name, cover: d.cover || undefined },
  };
}

/** The file in Import's editor, as if picked there; Delete After Import knows where it is. */
export function importDesktopFile(uri: string) {
  const f = held.get(uri);
  if (!f) return;
  useImportPrefs.setState({ origin: [f.path] });
  void uploadLocalFile(f.file);
}
