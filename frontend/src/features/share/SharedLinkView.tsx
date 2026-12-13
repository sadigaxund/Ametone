import { useMemo } from "react";
import { LibraryToolbar } from "@/features/library/LibraryToolbar";
import { useVisible } from "@/features/library/useVisible";
import { shortCount } from "@/util/count";
import { CircleX, Clock, Heart, Link2, ListEnd, ListMinus, ListStart, Pencil, Play, Plus, Share2, X } from "lucide-react";
import { Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, EmptyState, MediaRow, Tooltip } from "my-you-eye";
import { trackCoverUrl, rowTitle, artistText, trackTitle, shareImageUrl, shareUrl, type LibraryItem, type PlaylistSummary, type ShareLink } from "@/api";
import type { SelectionContext } from "@/stores/selection";
import { SelectTick } from "@/features/library/select/RowParts";
import { useRowSelect } from "@/features/library/select/useRowSelect";
import { RowContextMenu, RowMore } from "@/features/library/select/RowContextMenu";
import { enqueue, playNext, toggleTrack, usePlayer } from "@/features/player";
import { BarButton, ListHeader, type Stat } from "@/features/library/ListHeader";
import { fmtTotal } from "@/features/library/listMeta";
import { fmtDuration } from "@/features/library/filter";
import { fmtListen } from "@/features/stats/parts";
import { EXTEND, useSharedActions } from "./actions";
import { useCrumbs } from "@/features/library/crumbs";
import { followText } from "./follow";
import { editShare, timeLeft, useLinkAction, useShareLinks } from "./links";

const sum = (o: Record<string, number>) => Object.values(o).reduce((a, n) => a + n, 0);

/** A Shared list's stat cards (U1): Tracks, Length, Ends In, Opens, Listeners, Listened, Hearts. */
export function sharedStats(s: ShareLink, tracks: LibraryItem[]): Stat[] {
  const left = timeLeft(s);
  return [
    { label: "Tracks", value: String(tracks.length) },
    { label: "Length", value: fmtTotal(tracks.reduce((t, it) => t + (it.duration || 0), 0)) },
    { label: s.state === "ended" ? "State" : "Ends In", value: left === "∞" ? "No end" : left, hl: s.state === "live" },
    { label: "Opens", value: String(s.opens) },
    { label: "Listeners", value: String(s.listeners) },
    { label: "Listened", value: fmtListen(s.seconds) },
    ...(s.show_hearts ? [{ label: "List Hearts", value: String(s.list_hearts ?? 0) }, { label: "Track Hearts", value: shortCount(sum(s.hearts)) }] : []),
  ];
}

/**
 * One Shared list (U1, phase 5): its own header (image, name, actions, stat cards; the address is Copy Link's tooltip, option A), then its tracks with
 * guests' plays and hearts. Tracks come off with Remove; Add Tracks (＋) or any track's "Add to…" puts them on. A list
 * that keeps up to date (SHR-28) has neither: its tracks are its source's.
 */
export function SharedLinkView({ token, items, manualPlaylists }: { token: string; items: LibraryItem[]; manualPlaylists: PlaylistSummary[] }) {
  const links = useShareLinks();
  const s = links.find((x) => x.token === token);
  const a = useSharedActions(s);
  const run = useLinkAction();
  const { library } = useCrumbs();
  const tracks = useMemo(() => {
    const byId = new Map(items.map((it) => [it.track_id || it.youtube_id, it]));
    // On a Shared list a heart means a guest's heart (owner, 2026-12-05): `favorite` here is "hearted by a guest", so
    // the toolbar's heart shows those tracks, the ones whose rows carry a heart count.
    return (s?.track_ids ?? []).map((id) => byId.get(id)).filter((x): x is LibraryItem => !!x)
      .map((it) => ({ ...it, favorite: (s?.hearts[it.track_id || it.youtube_id] ?? 0) > 0 }));
  }, [items, s?.track_ids, s?.hearts]);
  const v = useVisible({ type: "all" }, tracks, { ordered: true });
  // Rows and the player get the real tracks back (their own Favorite), in the order and selection the toolbar made.
  const real = useMemo(() => new Map(items.map((it) => [it.id, it])), [items]);
  const shown = useMemo(() => v.visible.map((it) => real.get(it.id) ?? it), [v.visible, real]);
  if (!s || !a) return <EmptyState className="flex-1" title="No such Shared list" description="It may have been removed." />;
  const follows = s.follow ? followText(s) : undefined;
  const remove = (it: LibraryItem) => void run(() => editShare(s.token, { remove: [it.track_id || it.youtube_id] }));
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <ListHeader
        crumbs={[library, { label: "Shared" }]} title={s.title || "Shared"} cover={shareImageUrl(s, 300)} fallbackIcon={s.kind === "favorites" ? <Heart aria-hidden className="fill-current" /> : <Link2 aria-hidden />}
        tracks={shown} stats={sharedStats(s, tracks)} noShuffle info={follows} live={follows}
        extra={
          <>
            {a.live && <BarButton label="Copy Link" tip={shareUrl(s.token).replace(/^https?:\/\//, "").replace(/\/$/, "")} onClick={a.copy}><Link2 aria-hidden /></BarButton>}
            {a.live && a.share && <BarButton label="Share Link" onClick={a.share}><Share2 aria-hidden /></BarButton>}
            {a.add && <BarButton label="Add Tracks" onClick={a.add}><Plus aria-hidden /></BarButton>}
            <DropdownMenu>
              <Tooltip content={a.live ? "Extend" : "Reopen"}>
                <DropdownMenuTrigger asChild>
                  <button type="button" aria-label={a.live ? "Extend" : "Reopen"} className="grid h-full w-10 cursor-pointer place-items-center hover:bg-fg/10 focus-visible:outline-2 focus-visible:outline-ring [&_svg]:size-[1.0625rem]">
                    <Clock aria-hidden />
                  </button>
                </DropdownMenuTrigger>
              </Tooltip>
              <DropdownMenuContent align="start">
                {EXTEND.map((d) => <DropdownMenuItem key={d.value} onSelect={() => a.extend(d.value)}>{d.label}</DropdownMenuItem>)}
              </DropdownMenuContent>
            </DropdownMenu>
            <BarButton label="Edit" onClick={a.edit}><Pencil aria-hidden /></BarButton>
            {a.live
              ? <BarButton label="End Now" onClick={a.end}><CircleX aria-hidden className="text-danger" /></BarButton>
              : <BarButton label="Remove" onClick={a.remove}><X aria-hidden className="text-danger" /></BarButton>}
          </>
        }
      />
      {tracks.length > 0 && <LibraryToolbar items={tracks} v={v} playlistOrder orderLabel="Shared Order" heartLabel="Show tracks guests hearted" />}
      {tracks.length === 0 ? (
        <EmptyState icon={<Link2 aria-hidden />} title="No tracks in this Shared list" description={a.add ? "Add some with ＋, or from any track's menu (Add to…)." : follows} action={a.add && <Button variant="secondary" onClick={a.add}><Plus aria-hidden /> Add Tracks</Button>} />
      ) : (
        <div role="list" className="flex min-w-0 flex-col gap-0.5">
          {shown.map((it, i) => <SharedRow key={it.id} it={it} list={shown} index={i} s={s} manualPlaylists={manualPlaylists} onRemove={s.follow ? undefined : () => remove(it)} />)}
          {shown.length === 0 && <EmptyState title="No matching tracks" description="Clear the search or filters to see them all." />}
        </div>
      )}
    </div>
  );
}

interface RowProps { it: LibraryItem; list: LibraryItem[]; index: number; s: ShareLink; manualPlaylists: PlaylistSummary[]; onRemove?: () => void }

function SharedRow({ it, list, index, s, manualPlaylists, onRemove }: RowProps) {
  const current = usePlayer((p) => p.track?.id === it.id);
  const playing = usePlayer((p) => p.track?.id === it.id && p.playing);
  const id = it.track_id || it.youtube_id;
  const plays = s.plays[id] ?? 0;
  const hearts = s.hearts[id] ?? 0;
  // Selecting several (mock S1): the bar's ⋮ has Remove.
  const ctx: SelectionContext = { kind: "shared", list, inPlaylistId: null, manualPlaylists, shareToken: s.token, shareFollows: s.follow };
  const { selecting, selected, pick, rowProps } = useRowSelect(it, index, ctx);
  // One ⋮ holds everything (owner 2026-12-10, mock R1; "Remove": the menu belongs to the list, owner 2026-12-11).
  const actions = [
    { label: "Play Next", icon: <ListStart aria-hidden />, onSelect: () => playNext(it) },
    { label: "Add to Queue", icon: <ListEnd aria-hidden />, onSelect: () => enqueue(it) },
    ...(onRemove ? [{ label: "Remove", icon: <ListMinus aria-hidden />, onSelect: onRemove, destructive: true }] : []),
  ];
  return (
    <RowContextMenu onPick={pick} selecting={selecting} actions={actions}>
    <div className="group/row relative flex min-w-0 select-none [-webkit-touch-callout:none]" {...rowProps}>
    <MediaRow
      className="min-w-0 flex-1"
      title={trackTitle(it)} titleSuffix={it.subtitle || undefined} subtitle={artistText(it)} cover={trackCoverUrl(it, 96)}
      active={selecting ? selected : current} playing={playing ? true : current ? "paused" : false}
      onSelect={() => (selecting ? pick() : toggleTrack(list, index, s.title))}
      meta={selecting ? undefined : 
        <span className="flex items-center gap-3 text-xs tabular-nums text-muted">
          {plays > 0 && <span className="flex items-center gap-1" title={`${plays} plays by guests`}><Play aria-hidden className="size-3" />{plays}</span>}
          {s.show_hearts && hearts > 0 && <span className="flex items-center gap-1" title={`${hearts} hearts`}><Heart aria-hidden className="size-3" />{hearts}</span>}
          <span>{fmtDuration(it.duration)}</span>
        </span>
      }
      actions={selecting ? <SelectTick selected={selected} onToggle={pick} name={rowTitle(it)} /> : <RowMore name={rowTitle(it)} onPick={pick} actions={actions} />}
    />
    </div>
    </RowContextMenu>
  );
}
