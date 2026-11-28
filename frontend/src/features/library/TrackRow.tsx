import { memo, type ReactNode } from "react";
import { Heart } from "lucide-react";
import { Tooltip, MediaRow } from "my-you-eye";
import { coverUrl, trackTitle, type LibraryItem, type PlaylistSummary } from "@/api";
import { navigate } from "@/app/router";
import { ToggleButton } from "@/components/local";
import { toggleTrack, usePlayer } from "@/features/player";
import { fmtDuration, statsTooltip } from "./filter";
import { RowMenu } from "./RowMenu";
import { paths } from "./route";
import { toggleFav } from "./trackActions";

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
export const TrackRow = memo(function TrackRow({ item, list, index, contextLabel, manualPlaylists, inPlaylistId, leading, editOnSelect }: Props) {
  // Per-row selectors: a track change re-renders only the rows whose state flips.
  const current = usePlayer((s) => s.track?.id === item.id);
  const playing = usePlayer((s) => s.track?.id === item.id && s.playing);
  const name = trackTitle(item);
  const subtitle = [item.artists.join(", "), item.genres.join(", ")].filter(Boolean).join("  ·  ");
  return (
    <div className="flex min-w-0 items-center gap-1">
      {leading}
      <MediaRow
        className="min-w-0 flex-1"
        title={name}
        subtitle={subtitle}
        cover={coverUrl(item.id, item.updated_at)}
        meta={fmtDuration(item.duration)}
        active={current}
        playing={playing}
        hint={statsTooltip(item)}
        onSelect={() => (editOnSelect ? navigate(paths.edit(item.id)) : toggleTrack(list, index, contextLabel))}
        actions={
          <>
            <Tooltip content={item.favorite ? "Unfavorite" : "Favorite"}>
              <ToggleButton
                size="icon-sm"
                pressed={item.favorite}
                aria-label={item.favorite ? `Unfavorite ${name}` : `Favorite ${name}`}
                onPressedChange={() => void toggleFav(item)}
              >
                <Heart aria-hidden className={item.favorite ? "fill-current" : undefined} />
              </ToggleButton>
            </Tooltip>
            <RowMenu item={item} manualPlaylists={manualPlaylists} inPlaylistId={inPlaylistId} />
          </>
        }
      />
    </div>
  );
});
