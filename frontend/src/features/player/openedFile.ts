// An audio file opened with Ametone on Android (PLY-47) or on the desktop (DSK-24, openedDesktop.ts): it plays at once in the full player, and nothing is kept.
import { create } from "zustand";
import type { LibraryItem } from "@/api";
import { phoneDoc } from "@/api/local/db";
import { asItem } from "@/api/local/library";
import { titleOf } from "@/api/local/moved";
import { phonePlugin, type ScannedFile } from "@/api/local/native";
import { isPhoneLibrary } from "@/api/server";
import { desktop } from "@/app/desktop";
import { sessionHolds } from "@/app/sessionGate";
import { navigate } from "@/app/router";
import { toastFail } from "@/app/toastFail";
import { openPhoneFile } from "@/features/download/phone/phoneImport";
import { usePlayer } from "@/stores/playerStore";
import { importDesktopFile, readDesktopFile } from "./openedDesktop";
import { endControl } from "./controlling";
import { playList } from "./playback";

/** The address Android handed over (the desktop app keeps its own: "desktop"), until the player is there (PlayerChrome). `any`: the app was opened with a file. */
export const useOpenedFile = create<{ uri: string | null; any: boolean }>(() => ({ uri: null, any: false }));
export const takeFile = (uri: string) => useOpenedFile.setState({ uri, any: true });

/** Far above any library's ids and those of share links, so it never matches a track of either. */
const madeUpId = (uri: string) => {
  let h = 2166136261;
  for (const c of uri) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return 8e15 + h;
};

function asTrack(f: ScannedFile): LibraryItem {
  const at = new Date().toISOString().slice(0, 19), id = `file:${madeUpId(f.uri)}`;
  return {
    id: madeUpId(f.uri), track_id: id, youtube_id: id, title: titleOf(f), artists: f.artist ? [f.artist] : [], album: f.album ?? "",
    albums: f.album ? [f.album] : [], genres: f.genre ? [f.genre] : [], year: f.year ?? null, duration: f.duration ?? 0,
    rel_path: "", filename: f.name, play_count: 0, last_played: null, favorite: false, unresolved: false,
    created_at: at, updated_at: at, custom_fields: {}, file: { uri: f.uri, name: f.name, cover: f.cover },
  };
}

/** The Music Folder's own track for this file (the same name and size), or null. */
async function ownTrack(f: ScannedFile): Promise<LibraryItem | null> {
  const t = (await phoneDoc()).tracks.find((x) => !x.missing && x.size > 0 && x.size === f.size && x.name === f.name);
  if (!t) return null;
  return isPhoneLibrary() ? asItem(t) : { ...asItem(t), id: -t.id, unresolved: false }; // beside a server: phoneFolders.ts
}

/** The full player, once the track is there: beside a server it comes only after the takeover. */
function showPlayer(id: number) {
  const ready = () => usePlayer.getState().track?.id === id;
  const open = () => usePlayer.getState().patch({ expanded: true });
  if (ready()) return open();
  const stop = usePlayer.subscribe(() => { if (ready()) { stop(); clearTimeout(timer); open(); } });
  const timer = setTimeout(stop, 15000);
}

async function phoneTrack(uri: string): Promise<LibraryItem> {
  const f = await phonePlugin()!.describeFile({ uri });
  return (await ownTrack(f)) ?? asTrack(f);
}

/** Play it over the page that is open; Settings and Stats make place for the Library. */
export async function playOpenedFile(uri: string) {
  if (sessionHolds(() => void playOpenedFile(uri))) return;
  try {
    const track = desktop ? await readDesktopFile((at, name) => asTrack({ uri: at, name } as ScannedFile)) : await phoneTrack(uri);
    if (/^#\/(settings|stats)/.test(window.location.hash)) navigate("library");
    endControl(); // a file of this device plays here
    playList([track], 0, "");
    showPlayer(track.id);
  } catch (e) {
    toastFail("Could not open that file", "Opened file failed", e);
  }
}

/** The full player's Import button: the file in Import's editor, as if picked there. */
export function importOpenedFile(track: LibraryItem) {
  if (!track.file) return;
  usePlayer.getState().patch({ expanded: false });
  // After the player's own Back entry is gone, or its Back would leave Import again.
  setTimeout(() => {
    navigate("import");
    if (desktop) importDesktopFile(track.file!.uri);
    else void openPhoneFile({ uri: track.file!.uri, name: track.file!.name });
  }, 200);
}
