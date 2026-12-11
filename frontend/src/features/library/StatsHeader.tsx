import { useState } from "react";
import { ListPlus, ListEnd } from "lucide-react";
import { DropdownMenuItem } from "my-you-eye";
import { addToPlaylist, createPlaylist, type LibraryItem } from "@/api";
import { useRoute } from "@/app/router";
import { toastInfo } from "@/app/toast";
import { toastFail } from "@/app/toastFail";
import { enqueue } from "@/features/player";
import { StoryIcon } from "@/features/stats/stories/look";
import { useStatsList } from "@/features/stats/statsList";
import { useQueryClient } from "@tanstack/react-query";
import { playlistsKey } from "./data";
import { trackKey } from "./filter";
import { BarButton, ListHeader } from "./ListHeader";
import { useListStats } from "./listMeta";
import { paths } from "./route";

/** A list opened from the Stats tab: forgotten when left, unless saved as a playlist. */
export function StatsHeader({ tracks }: { tracks: LibraryItem[] }) {
  const { go } = useRoute();
  const list = useStatsList((s) => s.list);
  const stats = useListStats(tracks);
  const qc = useQueryClient();
  const [saving, setSaving] = useState(false);
  if (!list) return null;
  const save = async () => {
    setSaving(true);
    try {
      const p = await createPlaylist({ name: list.title, kind: "manual" });
      for (const it of tracks) await addToPlaylist(p.id, trackKey(it));
      await qc.invalidateQueries({ queryKey: playlistsKey });
      toastInfo("Saved as a playlist");
      go(paths.playlist(p.id));
    } catch (e) {
      toastFail("Could not save the playlist", "Save as playlist failed", e);
    } finally {
      setSaving(false);
    }
  };
  return (
    <ListHeader
      crumbs={[{ label: "Stats", onClick: () => go("stats") }, { label: list.section }]} title={list.title} cover={null} fallbackIcon={<StoryIcon name={list.icon} />} tracks={tracks}
      sub={list.detail} stats={stats.filter((x) => x.label !== "Size")}
      middle={<BarButton label={saving ? "Saving…" : "Save as playlist"} onClick={saving ? undefined : () => void save()}><ListPlus aria-hidden /></BarButton>}
      menu={<DropdownMenuItem onSelect={() => tracks.forEach(enqueue)}><ListEnd aria-hidden /> Add to Queue</DropdownMenuItem>}
    />
  );
}
