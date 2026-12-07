import { memo, useState, type ReactNode } from "react";
import { HeartIcon } from "@/features/player/Transport";
import { Button, Tooltip, MediaRow } from "my-you-eye";
import { trackCoverUrl, rowTitle, type LibraryItem, type PlaylistSummary } from "@/api";
import { navigate } from "@/app/router";
import { useCanEdit } from "@/app/configStore";
import { toggleTrack, usePlayer } from "@/features/player";
import { useTrackOffline } from "@/features/offline/useTrackOffline";
import { useOffline } from "@/features/offline/store";
import { useAway } from "@/api/away";
import { APP_BUILD } from "@/app/appBuild";
import { linkedFile } from "@/api/local/links";
import { toastInfo } from "@/app/toast";
import { fmtDuration, statsTooltip } from "./filter";
import { RowMenu } from "./RowMenu";
import { paths } from "./route";
import { toggleFav } from "./trackActions";
import { useLongPress } from "./useLongPress";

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
}

/** One library track: cover, title, artists/genres, duration, favorite and menu. */
export const TrackRow = memo(function TrackRow({ item, list, index, contextLabel, manualPlaylists, inPlaylistId, leading, editOnSelect: editWanted }: Props) {
  const canEdit = useCanEdit();
  const editOnSelect = editWanted && canEdit; // a listener plays an Unresolved track instead
  // Per-row selectors: a track change re-renders only the rows whose state flips.
  const current = usePlayer((s) => s.track?.id === item.id);
  const playing = usePlayer((s) => s.track?.id === item.id && s.playing);
  const name = rowTitle(item);
  // Never empty: the state mark is drawn at the start of this line (app.css), so a track without an artist yet
  // (Unresolved, or saved without one) still shows where it is.
  const subtitle = [item.artists.join(", "), item.genres.join(", ")].filter(Boolean).join("  ·  ") || "Unknown Artist";
  const offline = useTrackOffline(item);
  // Server away: only tracks kept on this device can play (docs/plan.md 9b).
  const away = useAway((s) => s.away);
  const kept = useOffline((st) => st.byTrack[item.id]?.state === "stored");
  // A track uploaded from this phone plays from its file (docs/plan.md 9c); phone tracks (negative ids) are local.
  const unavailable = away && !kept && item.id > 0 && !(APP_BUILD && linkedFile(item.track_id || item.youtube_id));
  // Right-click (desktop) and press-and-hold (touch) open the row's ⋮ menu; the visible button stays.
  // Not selectable, so a hold never selects a word or shows the browser's Copy / Select all bar.
  const [menuOpen, setMenuOpen] = useState(false);
  const hold = useLongPress(() => setMenuOpen(true));
  return (
    <div
      className="flex min-w-0 select-none items-center gap-1 [-webkit-touch-callout:none]"
      onContextMenu={(e) => { e.preventDefault(); setMenuOpen(true); }}
      {...hold}
    >
      {leading}
      <MediaRow
        {...offline.rowProps}
        data-away={unavailable ? "unavailable" : undefined}
        className="min-w-0 flex-1"
        title={name}
        subtitle={subtitle}
        cover={trackCoverUrl(item, 96)}
        meta={fmtDuration(item.duration)}
        active={current}
        playing={playing ? true : current ? "paused" : false}
        hint={[statsTooltip(item), offline.label].filter(Boolean).join("  ·  ")}
        onSelect={() => (editOnSelect ? navigate(paths.edit(item.id)) : unavailable ? toastInfo("Not kept on this device", "It plays when the server answers again.") : toggleTrack(list, index, contextLabel))}
        actions={
          <>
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
            <RowMenu item={item} manualPlaylists={manualPlaylists} inPlaylistId={inPlaylistId} open={menuOpen} onOpenChange={setMenuOpen} />
          </>
        }
      />
    </div>
  );
});
