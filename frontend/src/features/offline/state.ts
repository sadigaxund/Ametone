// What this page knows for its offline copies: the last answers of the server and the files here. Marks, counts and
// grey rows are made from it at once, without asking anyone.
import type { LibraryItem, PlaylistDetail } from "@/api";
import { linkedFile } from "@/api/local/links";
import { APP_BUILD } from "@/app/appBuild";
import { queryClient } from "@/app/queryClient";
import { aheadIds } from "./ahead";
import { knownPlaylist } from "./gone";
import { filesPerTrack, networkAllows } from "./here";
import { makePlan, type Plan } from "./plan";
import { useOfflinePrefs } from "./prefs";
import { publish } from "./publish";
import type { StoredFile } from "./store";
import { trackKey } from "@/util/trackKey";

export const facts = {
  items: [] as LibraryItem[],
  playlists: {} as Record<string, PlaylistDetail>,
  served: null as { sizes: Record<string, number>; compact?: Record<string, number> } | null,
  /** The server's order for automatic copies; before it is known, the tracks already here. */
  autoOrder: null as number[] | null,
  stored: null as unknown as StoredFile[],
  compact: true,
  /** The server answered the last time it was asked. */
  server: true,
  /** Files whose last download try got no answer. */
  failed: new Set<string>(),
};

export let plan: Plan | null = null;

/** Plan again from what is known and show it. */
export function replan(): Plan {
  clearTimeout(timer);
  timer = undefined;
  const items = queryClient.getQueryData<{ items: LibraryItem[] }>(["library"])?.items ?? facts.items;
  const stored = facts.stored ?? [];
  const chosen = useOfflinePrefs.getState();
  // Without Compact copies on the server, everything is kept in the original quality.
  const prefs = facts.compact ? chosen : { ...chosen, offlineQuality: "original" as const };
  const here = filesPerTrack(items, stored);
  // A file here says its own size.
  const sizes: Record<string, number | undefined> = { ...facts.served?.sizes }, compactSizes: Record<string, number | undefined> = { ...facts.served?.compact };
  for (const [id, f] of here) {
    if (f.original !== undefined) sizes[id] = f.original;
    if (f.compact !== undefined) compactSizes[id] = f.compact;
  }
  const playlists = { ...facts.playlists };
  for (const k of prefs.kept) if (k.kind === "playlist") playlists[k.key] = knownPlaylist(k.key) ?? playlists[k.key]!;
  plan = makePlan({
    items, playlists, sizes, compactSizes, prefs, autoOrder: facts.autoOrder ?? [...here.keys()],
    onPhone: APP_BUILD ? (it) => !!linkedFile(trackKey(it)) : undefined,
    ahead: aheadIds(), aheadQuality: facts.compact && chosen.streamingQuality === "compact" ? "compact" : "original",
  });
  if (facts.stored && items.length) {
    const why = !networkAllows() ? "wifi" : facts.server ? null : "server";
    publish({ plan, items, here, stored, why, failed: facts.failed, auto: prefs.autoCopies });
  }
  return plan;
}

let timer: ReturnType<typeof setTimeout> | undefined;
/** `replan` in a moment, once for several changes together. */
export const soon = () => void (timer ??= setTimeout(replan, 30));
