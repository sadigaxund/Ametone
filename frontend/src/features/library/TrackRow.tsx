import { memo, useState, type ReactNode } from "react";
import type { SelectionContext, SelectionKind } from "@/stores/selection";
import { HeartIcon } from "@/features/player/Transport";
import { Button, Tooltip, MediaRow } from "my-you-eye";
import { trackCoverUrl, artistText, rowTitle, trackTitle, type LibraryItem, type PlaylistSummary } from "@/api";
import { navigate } from "@/app/router";
import { useCanEdit, useFolderAway } from "@/app/configStore";
import { toggleTrack, usePlayer } from "@/features/player";
import { OfflineMark } from "@/features/offline/OfflineMark";
import { useTrackOffline } from "@/features/offline/useTrackOffline";
import { useOffline } from "@/features/offline/store";
import { useUnreachable } from "@/api/away";
import { APP_BUILD } from "@/app/appBuild";
import { linkedFile } from "@/api/local/links";
import { toastInfo } from "@/app/toast";
import { fmtDuration, statsTooltip } from "./filter";
import { MissingMark } from "./Missing";
import { RowMenu } from "./RowMenu";
import { paths } from "./route";
import { toggleFav } from "./trackActions";
import { SelectTick } from "./select/RowParts";
import { useRowSelect } from "./select/useRowSelect";

interface Props {
  item: LibraryItem;
  /** The list this row plays in (prev/next scope) and its index. */
  list: LibraryItem[];
  index: number;
  contextLabel: string;
  manualPlaylists: PlaylistSummary[];
  inPlaylistId: string | null;
  /** Rendered before the row (drag handle). */
  leading?: ReactNode;
  /** Unresolved view: a click opens the editor instead of playing. */
  editOnSelect?: boolean;
  /** Which actions the selection bar offers for this list (Unresolved has its own). */
  selectKind?: SelectionKind;
}

/** One library track: cover, title, artists/genres, duration, favorite and menu. */
export const TrackRow = memo(function TrackRow({ item, list, index, contextLabel, manualPlaylists, inPlaylistId, leading, editOnSelect: editWanted, selectKind = "tracks" }: Props) {
  const canEdit = useCanEdit();
  const editOnSelect = editWanted && canEdit; // a listener plays an Unresolved track instead
  // Per-row selectors: a track change re-renders only the rows whose state flips.
  const current = usePlayer((s) => s.track?.id === item.id);
  const playing = usePlayer((s) => s.track?.id === item.id && s.playing);
  const name = rowTitle(item);
  // Never empty: the state mark is drawn at the start of this line (app.css); a track without an artist shows
  // "No Artist" (docs/plan.md 30).
  const subtitle = [artistText(item), item.genres.join(", ")].filter(Boolean).join("  ·  ");
  const offline = useTrackOffline(item);
  // Server away: only tracks kept on this device can play (docs/plan.md 9b).
  const folderAway = useFolderAway(); // the server is there, its music folder is not (LIB-63)
  const serverAway = useUnreachable(); // away, or opened from memory and the server not answered yet (0.8 s)
  const kept = useOffline((st) => st.byTrack[item.id]?.state === "stored");
  // A track uploaded from this phone plays from its file (docs/plan.md 9c); phone tracks (negative ids) are local.
  const unavailable = (serverAway || folderAway) && !kept && item.id > 0 && !(APP_BUILD && linkedFile(item.track_id || item.youtube_id));
  const lost = !!item.missing && !kept; // its file is not found (LIB-62); a copy on this device still plays
  // Selecting several (mock S1, owner 2026-12-08): a long-press starts it on a phone; on a computer the cover's hover
  // checkbox, Ctrl-click or Shift-click. While it is on, a tap toggles the row, and its right end is the tick.
  // Right-click (a mouse) opens the row's ⋮ menu; the visible button stays. Not selectable text, so a hold never
  // shows Copy.
  const [menuOpen, setMenuOpen] = useState(false);
  const ctx: SelectionContext = { kind: selectKind, list, inPlaylistId, manualPlaylists };
  const { selecting, selected, pick, rowProps } = useRowSelect(item, index, ctx, () => setMenuOpen(true));
  return (
    <div className="group/row flex min-w-0 select-none items-center gap-1 [-webkit-touch-callout:none]" {...rowProps}>
      {leading}
      <span className="relative flex min-w-0 flex-1">
      <MediaRow
        disabled={unavailable || lost}
        className="min-w-0 flex-1"
        title={trackTitle(item)}
        titleSuffix={item.subtitle || undefined}
        subtitle={subtitle}
        // Only when there is a mark: MediaRow keeps a slot and its gap for anything passed, even a component that
        // draws nothing, and every unmarked row then started with a blank (2026.12.2, owner 2026-12-10).
        subtitleLeading={subtitle && offline.mark ? <OfflineMark kind={offline.mark} /> : undefined}
        cover={trackCoverUrl(item, 96)}
        meta={selecting || lost ? undefined : fmtDuration(item.duration)}
        active={selecting ? selected : current}
        playing={playing ? true : current ? "paused" : false}
        hint={[statsTooltip(item), offline.label].filter(Boolean).join("  ·  ")}
        onSelect={() => (selecting ? pick() : editOnSelect ? navigate(paths.edit(item.id)) : lost ? undefined : unavailable ? toastInfo(folderAway ? "The music folder can't be reached" : "Not kept on this device, it plays when the server answers") : toggleTrack(list, index, contextLabel))}
        actions={selecting ? <SelectTick selected={selected} onToggle={pick} name={name} /> : (
          <>
            {lost && <MissingMark item={item} />}
            <Tooltip content={item.favorite ? "Unfavorite" : "Favorite"}>
              <Button
                size="icon-sm"
                variant="ghost"
                aria-pressed={item.favorite}
                aria-label={item.favorite ? `Unfavorite ${name}` : `Favorite ${name}`}
                onClick={() => void toggleFav(item)}
              >
                <HeartIcon on={!!item.favorite} />
              </Button>
            </Tooltip>
            <RowMenu onPick={pick} item={item} manualPlaylists={manualPlaylists} inPlaylistId={inPlaylistId} open={menuOpen} onOpenChange={setMenuOpen} />
          </>
        )}
      />
      </span>
    </div>
  );
});
