// When the server says a kept playlist is deleted: one "not found" is not believed. The same server's list of playlists
// must lack it too.
import { getPlaylist, listPlaylists, type PlaylistDetail } from "@/api";
import { ApiError } from "@/api/client";
import { answersLive } from "@/api/away";
import { queryClient } from "@/app/queryClient";
import { playlistKey } from "@/features/library/data";
import { useOfflinePrefs, type KeptItem } from "./prefs";

/** Which server each kept playlist was last read from (its id), so another server at this address deletes nothing. */
const KEY = "ametone.offline.playlists";
const readSeen = (): Record<string, string> => {
  try { return (JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, string>) ?? {}; } catch { return {}; }
};
const seen = readSeen();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(seen)); } catch { /* a private window */ } };

/** The kept playlists' own answers. `sure`: every one was read, so what they no longer hold may go; `there`: the server
 *  answered. One without an answer keeps what was last known of it. */
export async function readKeptPlaylists(kept: KeptItem[], serverId: string): Promise<{ playlists: Record<string, PlaylistDetail>; sure: boolean; there: boolean }> {
  const playlists: Record<string, PlaylistDetail> = {};
  let sure = true, there = true;
  for (const k of kept) {
    if (k.kind !== "playlist") continue;
    try {
      playlists[k.key] = await getPlaylist(k.key);
      if (seen[k.key] !== serverId) { seen[k.key] = serverId; save(); }
    } catch (e) {
      if (e instanceof ApiError && e.status === 404 && (await reallyGone(k.key, serverId))) {
        const prefs = useOfflinePrefs.getState();
        prefs.set({ kept: prefs.kept.filter((x) => !(x.kind === "playlist" && x.key === k.key)) });
        delete seen[k.key];
        save();
        continue;
      }
      sure = false;
      if (!(e instanceof ApiError && e.status === 404)) there = false;
      const known = knownPlaylist(k.key);
      if (known) playlists[k.key] = known;
    }
  }
  return { playlists, sure, there };
}

/** A playlist as this page last had it. */
export const knownPlaylist = (id: string) => queryClient.getQueryData<PlaylistDetail>(playlistKey(id));

async function reallyGone(id: string, serverId: string): Promise<boolean> {
  if (!answersLive() || (seen[id] ?? serverId) !== serverId) return false;
  const all = await listPlaylists().catch(() => null);
  return !!all && answersLive() && !all.items.some((p) => p.id === id);
}
