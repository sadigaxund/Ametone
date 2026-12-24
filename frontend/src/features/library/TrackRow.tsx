import { memo, useState, type ReactNode } from "react";
import type { SelectionContext, SelectionKind } from "@/stores/selection";
import { ListChecks } from "lucide-react";
import { HeartIcon } from "@/features/player/Transport";
import { Button, Tooltip, MediaRow } from "my-you-eye";
import { artistText, rowTitle, trackTitle, type LibraryItem, type PlaylistSummary } from "@/api";
import { navigate } from "@/app/router";
import { useCanEdit, useFolderAway } from "@/app/configStore";
import { playRow, usePlayer } from "@/features/player";
import { onOthersToo, useControlling } from "@/features/player/controlState";
import { OfflineMark } from "@/features/offline/OfflineMark";
import { useTrackOffline } from "@/features/offline/useTrackOffline";
import { useListCover } from "@/features/offline/pictureStore";
import { useOffline } from "@/features/offline/store";
import { useUnreachable } from "@/api/away";
import { APP_BUILD } from "@/app/appBuild";
import { linkedFile } from "@/api/local/links";
import { toastInfo } from "@/app/toast";
import { statsTooltip } from "./filter";
import { MissingMark } from "./Missing";
import { RowMenu } from "./RowMenu";
import { paths } from "./route";
import { toggleFav } from "./trackActions";
import { useRowSelect } from "./select/useRowSelect";
import { fmtDuration } from "@/util/format";
import { trackKey } from "@/util/trackKey";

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
  /** Which actions the selection bar offers for this list (Unresolved has its own). */
  selectKind?: SelectionKind;
  /** While a playlist is reordered: no heart, no menu, no selecting. */
  bare?: boolean;
}

/** One library track: cover, title, artists/genres, duration, favorite and menu. */
export const TrackRow = memo(function TrackRow({ item, list, index, contextLabel, manualPlaylists, inPlaylistId, leading, selectKind = "tracks", bare }: Props) {
  const canEdit = useCanEdit();
  const toReview = item.unresolved && canEdit; // in the heart's place, in every list
  // Per-row selectors: a track change re-renders only the rows whose state flips.
  const current = usePlayer((s) => s.track?.id === item.id);
  const playing = usePlayer((s) => s.track?.id === item.id && s.playing);
  const name = rowTitle(item);
  // Never empty: the state mark is drawn at the start of this line (app.css); a track without an artist shows
  // "No Artist".
  const subtitle = [artistText(item), item.genres.join(", ")].filter(Boolean).join("  ·  ");
  const offline = useTrackOffline(item);
  const cover = useListCover(item);
  // Server away: only tracks kept on this device can play.
  const folderAway = useFolderAway(); // the server is there, its music folder is not (LIB-63)
  const serverAway = useUnreachable(); // away, or opened from memory and the server not answered yet (0.8 s)
  const kept = useOffline((st) => !st.known || st.here.has(item.id));
  // A track uploaded from this phone plays from its file; phone tracks (negative ids) are local.
  const unavailable = (serverAway || folderAway) && !kept && item.id > 0 && !(APP_BUILD && linkedFile(trackKey(item)));
  const onlyHere = useControlling((s) => !!s.device) && !onOthersToo(item); // the controlled device cannot play it
  const lost = !!item.missing && !kept; // its file is not found (LIB-62); a copy on this device still plays
  // Select in the row's menu starts selecting; on a computer also Ctrl-click or Shift-click.
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuAt, setMenuAt] = useState<{ x: number; y: number } | null>(null);
  const ctx: SelectionContext = { kind: selectKind, list, inPlaylistId, manualPlaylists };
  const { selecting, pick, rowProps, pickProps } = useRowSelect(item, index, ctx, (at) => { setMenuAt(at ?? null); setMenuOpen(true); });
  return (
    <div className="group/row flex min-w-0 select-none items-center gap-1 [-webkit-touch-callout:none]" {...(bare ? {} : rowProps)}>
      {leading}
      <span className="relative flex min-w-0 flex-1">
      <MediaRow
        {...(bare ? {} : pickProps)}
        disabled={unavailable || lost || onlyHere}
        className="min-w-0 flex-1"
        title={trackTitle(item)}
        titleSuffix={item.subtitle || undefined}
        subtitle={subtitle}
        // Only when there is a mark: MediaRow keeps a slot and its gap for anything passed, even a component that
        // draws nothing, and every unmarked row then started with a blank (2026.12.2).
        subtitleLeading={subtitle && offline.mark ? <OfflineMark kind={offline.mark} /> : undefined}
        cover={cover}
        meta={lost ? undefined : fmtDuration(item.duration)}
        active={!selecting && current}
        playing={playing ? true : current ? "paused" : false}
        hint={[statsTooltip(item), offline.label].filter(Boolean).join("  ·  ")}
        onSelect={() => (lost ? undefined : unavailable ? toastInfo(folderAway ? "The music folder can't be reached" : "Not kept on this device, it plays when the server answers") : playRow(list, index, contextLabel))}
        actions={bare ? undefined : (
          <>
            {lost && <MissingMark item={item} />}
            {toReview ? (
              <Tooltip content="Review">
                <Button size="icon-sm" variant="ghost" aria-label={`Review ${name}`} onClick={() => navigate(paths.edit(item.id))}><ListChecks aria-hidden /></Button>
              </Tooltip>
            ) : !item.unresolved && <Tooltip content={item.favorite ? "Unfavorite" : "Favorite"}>
              <Button
                size="icon-sm"
                variant="ghost"
                aria-pressed={item.favorite}
                aria-label={item.favorite ? `Unfavorite ${name}` : `Favorite ${name}`}
                onClick={() => void toggleFav(item)}
              >
                <HeartIcon on={!!item.favorite} />
              </Button>
            </Tooltip>}
            <RowMenu onPick={pick} item={item} manualPlaylists={manualPlaylists} inPlaylistId={inPlaylistId} open={menuOpen} at={menuAt} onOpenChange={(o) => { if (o) setMenuAt(null); setMenuOpen(o); }} />
          </>
        )}
      />
      </span>
    </div>
  );
});
