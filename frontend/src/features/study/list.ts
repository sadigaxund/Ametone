// A playlist's tracks for Study, and the address each plays from (a copy kept on the device first).
import { audioUrl, getPlaylist, listLibrary, type LibraryItem } from "@/api";
import { APP_BUILD } from "@/app/appBuild";
import { queryClient } from "@/app/queryClient";
import { libraryKey } from "@/features/library/data";
import { dynamicTracks } from "@/features/library/filter";
import { storedCopy } from "@/features/offline/appCopy";
import { streamCompact } from "@/features/offline/streaming";

export async function playlistTracks(id: string): Promise<LibraryItem[]> {
  const [list, lib] = await Promise.all([getPlaylist(id), queryClient.ensureQueryData({ queryKey: libraryKey, queryFn: () => listLibrary() })]);
  const items = lib.items.filter((t) => !t.unresolved && !t.missing);
  if (list.kind === "dynamic") return dynamicTracks(items, list.filters, list.sort);
  const by = new Map(items.map((t) => [t.track_id, t]));
  return list.track_ids.flatMap((k) => by.get(k) ?? []);
}

export async function trackAddress(t: LibraryItem): Promise<string> {
  const compact = streamCompact(), url = audioUrl(t);
  const net = compact && url.includes("?") ? `${url}&q=compact` : url;
  return (APP_BUILD && url.includes("?") ? await storedCopy(t, compact) : null) ?? net;
}
