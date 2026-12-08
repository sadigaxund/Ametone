import { memo, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { Check } from "lucide-react";
import { selectRange, toggleSelected, useIsSelected, useSelecting, type SelectionContext, type SelectionKind } from "@/stores/selection";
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
  // Never empty: the state mark is drawn at the start of this line (app.css), so a track without an artist yet
  // (Unresolved, or saved without one) still shows where it is.
  const subtitle = [item.artists.join(", "), item.genres.join(", ")].filter(Boolean).join("  ·  ") || "Unknown Artist";
  const offline = useTrackOffline(item);
  // Server away: only tracks kept on this device can play (docs/plan.md 9b).
  const away = useAway((s) => s.away);
  const kept = useOffline((st) => st.byTrack[item.id]?.state === "stored");
  // A track uploaded from this phone plays from its file (docs/plan.md 9c); phone tracks (negative ids) are local.
  const unavailable = away && !kept && item.id > 0 && !(APP_BUILD && linkedFile(item.track_id || item.youtube_id));
  // Selecting several (mock S1, owner 2026-12-08): a long-press starts it on a phone; on a computer the cover's hover
  // checkbox, Ctrl-click or Shift-click. While it is on, a tap toggles the row, and its right end is the tick.
  const selecting = useSelecting();
  const selected = useIsSelected(item.id);
  const ctx: SelectionContext = { kind: selectKind, list, inPlaylistId, manualPlaylists };
  const pick = () => toggleSelected(item, index, ctx);
  // Right-click (a mouse) opens the row's ⋮ menu; the visible button stays. A touch's long press selects instead
  // (Android also sends contextmenu then: ignored for touch). Not selectable text, so a hold never shows Copy.
  const [menuOpen, setMenuOpen] = useState(false);
  const lastPointer = useRef("mouse");
  const hold = useLongPress(pick);
  const keys = (e: MouseEvent) => {
    if (!(e.shiftKey || e.ctrlKey || e.metaKey)) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.shiftKey) selectRange(index, ctx);
    else pick();
  };
  return (
    <div
      className="group/row flex min-w-0 select-none items-center gap-1 [-webkit-touch-callout:none]"
      onContextMenu={(e) => { e.preventDefault(); if (lastPointer.current !== "touch" && !selecting) setMenuOpen(true); }}
      {...hold}
      onPointerDown={(e) => { lastPointer.current = e.pointerType; hold.onPointerDown(e); }}
      onClickCapture={(e) => { hold.onClickCapture(e); if (!e.isPropagationStopped()) keys(e); }}
      aria-selected={selecting ? selected : undefined}
    >
      {leading}
      <span className="relative flex min-w-0 flex-1">
      <MediaRow
        {...offline.rowProps}
        data-away={unavailable ? "unavailable" : undefined}
        className="min-w-0 flex-1"
        title={name}
        subtitle={subtitle}
        cover={trackCoverUrl(item, 96)}
        meta={selecting ? undefined : fmtDuration(item.duration)}
        active={selecting ? selected : current}
        playing={playing ? true : current ? "paused" : false}
        hint={[statsTooltip(item), offline.label].filter(Boolean).join("  ·  ")}
        onSelect={() => (selecting ? pick() : editOnSelect ? navigate(paths.edit(item.id)) : unavailable ? toastInfo("Not kept on this device", "It plays when the server answers again.") : toggleTrack(list, index, contextLabel))}
        actions={selecting ? (
          // The right end becomes the tick (rows never move): filled when picked, an empty circle when not.
          <span aria-hidden className={`mx-2 grid size-6 place-items-center rounded-full border-2 ${selected ? "border-primary bg-primary text-primary-fg" : "border-border"}`}>
            {selected && <Check className="size-3.5" strokeWidth={3} />}
          </span>
        ) : (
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
        )}
      />
      {!selecting && (
        // A computer's way in: hovering the cover shows a checkbox on it (the cover sits 7 px in, 48 px square).
        <button
          type="button" aria-label={`Select ${name}`} onClick={pick}
          className="pointer-events-none absolute left-[7px] top-1/2 grid size-12 -translate-y-1/2 cursor-pointer place-items-center rounded-ui-sm bg-bg/70 opacity-0 transition-opacity duration-(--duration-fast) focus-visible:pointer-events-auto focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-ring [@media(hover:hover)]:group-hover/row:pointer-events-auto [@media(hover:hover)]:group-hover/row:opacity-100"
        >
          <span aria-hidden className="size-6 rounded-full border-2 border-fg/80" />
        </button>
      )}
      </span>
    </div>
  );
});
