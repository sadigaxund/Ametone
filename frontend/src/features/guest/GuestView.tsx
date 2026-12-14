import { useLinkEnd, watchLinkEnd } from "./ending";
import { fmtDuration } from "@/features/library/filter";
import { useEffect, useMemo, useState } from "react";
import { Clock, Heart, MoreVertical, Music } from "lucide-react";
import { Alert, Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, EmptyState, MediaRow, Spinner } from "my-you-eye";
import { coverUrl, artistText, trackTitle, type LibraryItem, type ShareBg } from "@/api";
import { serverFetch } from "@/api/server";
import { guestPath } from "@/app/guest";
import { HeartIcon } from "@/features/player/Transport";
import { enqueue, playList, playNext, usePlayer } from "@/features/player";
import { fmtTotal } from "@/features/library/listMeta";
import { applyShareBackground } from "./background";
import { heartKey, guestHeart, guestHeartList, serverHearts, shortCount, useGuestHearts } from "./hearts";
import { FOLLOW_GUEST } from "@/features/share/follow";
import { BarButton, ListHeader } from "@/features/library/ListHeader";
import { LibraryToolbar } from "@/features/library/LibraryToolbar";
import { useVisible } from "@/features/library/useVisible";

interface ShareInfo {
  title: string;
  description: string;
  kind: "playlist" | "favorites" | "track";
  has_cover: boolean;
  cover_version: string;
  expires: number | null;
  allow_save: boolean;
  show_hearts: boolean;
  hearts: Record<string, number>;
  ends_at?: number | null;
  mine?: Record<string, boolean>;
  list?: { count: number; mine: boolean } | null;
  items: Partial<LibraryItem>[];
  background?: ShareBg;
  /** Its tracks come and go with their source (SHR-28). */
  follow?: boolean;
}

/** The share's tracks as library items (the player takes those); fields a guest never sees get empty values. */
const asItem = (x: Partial<LibraryItem>): LibraryItem => ({
  id: 0, track_id: "", youtube_id: "", title: "", album: "", albums: [], artists: [], genres: [], year: null, duration: 0,
  rel_path: "", filename: "", play_count: 0, last_played: null, favorite: false, unresolved: false, created_at: "",
  updated_at: "", custom_fields: {}, ...x,
});

function endsIn(expires: number | null): string {
  if (!expires) return "";
  const h = (expires * 1000 - Date.now()) / 3_600_000;
  if (h <= 0) return "ends now";
  if (h < 1) return `ends in ${Math.max(1, Math.round(h * 60))} min`;
  if (h < 48) return `ends in ${Math.round(h)} h`;
  return `ends in ${Math.round(h / 24)} days`;
}

/**
 * The shared playlist, Favorites or track, for its guests: the playlists' header (U1: image, "Shared with You", name,
 * Play, Shuffle and the list's heart, stat cards) and toolbar (search, filter, sort in the shared order or by a field,
 * the tracks this guest hearted), then the rows: a row plays from there, its heart counts on the link (B2), its menu
 * queues (and saves the file when the link allows it). Owner, 2026-12-05: every list of tracks has the toolbar.
 */
export function GuestView() {
  const [info, setInfo] = useState<ShareInfo | null>(null);
  const [failed, setFailed] = useState(false);
  const mine = useGuestHearts((s) => s.mine);
  const list = useGuestHearts((s) => s.list);
  const { ended, gone } = useLinkEnd();

  useEffect(() => {
    serverFetch(guestPath("/api/info"))
      .then((r) => (r.ok ? (r.json() as Promise<ShareInfo>) : Promise.reject(new Error(String(r.status)))))
      .then((d) => {
        setInfo(d);
        void applyShareBackground(d.background);
        serverHearts(d);
        watchLinkEnd(d.ends_at);
      })
      .catch(() => setFailed(true));
  }, []);

  // `favorite` is this guest's heart, so the toolbar's heart shows the tracks they hearted.
  const items = useMemo(() => (info?.items ?? []).map((x) => asItem({ ...x, favorite: !!mine[heartKey(asItem(x))] })), [info, mine]);
  const v = useVisible({ type: "all" }, items, { ordered: true });

  if (failed || gone) return <EmptyState title="This link has ended." description="Ask whoever shared it for a new one." />;
  if (!info) return <div className="grid place-items-center py-20"><Spinner /></div>;
  const total = items.reduce((a, t) => a + (t.duration || 0), 0);
  const cover = info.has_cover
    ? guestPath(`/api/playlist-cover?v=${encodeURIComponent(info.cover_version)}&s=300`)
    : info.kind === "favorites" ? null : items[0] ? coverUrl(items[0].id, items[0].updated_at, 300) : null;
  const left = endsIn(info.expires).replace(/^ends in /, "");

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-3">
      <ListHeader
        crumbs={[{ label: "Shared with You" }]} title={info.title} cover={cover} tracks={v.visible}
        info={info.follow ? FOLLOW_GUEST : undefined} live={info.follow ? FOLLOW_GUEST : undefined}
        fallbackIcon={info.kind === "favorites" ? <Heart aria-hidden className="fill-current" /> : <Music aria-hidden />}
        stats={[
          { label: "Tracks", value: String(items.length) },
          { label: "Length", value: fmtTotal(total) },
          { label: "Ends In", value: ended ? "Ended" : left || "No end", hl: !ended },
        ]}
        middle={list && (
          <BarButton
            label={list.mine ? `You hearted this list (${list.count})` : `Heart this list (${list.count})`} pressed={list.mine} onClick={() => void guestHeartList()}
            badge={list.count > 0 && (
              <span aria-hidden className={`block min-w-4 rounded-full px-1 text-center text-[0.625rem] font-semibold leading-4 tabular-nums ${list.mine ? "bg-primary text-primary-fg" : "bg-surface-opaque text-muted ring-1 ring-border"}`}>{shortCount(list.count)}</span>
            )}
          >
            <HeartIcon on={list.mine} />
          </BarButton>
        )}
      />
      {ended && (
        <Alert variant="note" size="sm" icon={<Clock aria-hidden />} title="This link has ended">
          What you've already loaded plays until you close this page, but nothing new comes from the server.
        </Alert>
      )}
      {items.length > 1 && <LibraryToolbar items={items} v={v} playlistOrder orderLabel="Shared Order" guest />}
      <ul aria-label="Tracks" className="m-0 flex list-none flex-col gap-1 p-0">
        {v.visible.map((t, i) => <GuestRow key={heartKey(t)} t={t} list={v.visible} index={i} info={info} />)}
      </ul>
      {items.length > 0 && v.visible.length === 0 && <EmptyState title="No matching tracks" description="Clear the search or filters to see them all." />}
    </div>
  );
}

function GuestRow({ t, list, index, info }: { t: LibraryItem; list: LibraryItem[]; index: number; info: ShareInfo }) {
  const mine = useGuestHearts((s) => !!s.mine[heartKey(t)]);
  const count = useGuestHearts((s) => s.counts[heartKey(t)] ?? 0);
  const active = usePlayer((s) => s.track?.id === t.id);
  return (
    <li className="min-w-0">
      <MediaRow
        title={trackTitle(t)} titleSuffix={t.subtitle || undefined} subtitle={artistText(t)} cover={coverUrl(t.id, t.updated_at, 96)}
        active={active} hint="Play" meta={fmtDuration(t.duration)} onSelect={() => playList(list, index, info.title)}
        actions={
          <>
            {info.show_hearts && (
              // B2 (owner, 2026-12-05): the count as small raised text past the heart's upper right, never on it.
              <span className="relative mr-6 flex" title={`${count.toLocaleString()} heart${count === 1 ? "" : "s"}`}>
                <Button size="icon-sm" variant="ghost-soft" shape="round" aria-pressed={mine} aria-label={`Heart ${trackTitle(t)}${count ? `, ${count} hearts` : ""}`} onClick={() => void guestHeart(t)}>
                  <HeartIcon on={mine} />
                </Button>
                {count > 0 && (
                  <span aria-hidden className={`pointer-events-none absolute left-[calc(100%-0.0625rem)] top-0 whitespace-nowrap text-[0.625rem] font-semibold leading-3 tabular-nums ${mine ? "text-primary" : "text-muted"}`}>
                    {shortCount(count)}
                  </span>
                )}
              </span>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="icon-sm" variant="ghost" aria-label={`More for ${trackTitle(t)}`}><MoreVertical aria-hidden /></Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => playNext(t)}>Play Next</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => enqueue(t)}>Add to Queue</DropdownMenuItem>
                {info.allow_save && (
                  <DropdownMenuItem onSelect={() => window.open(guestPath(`/api/file/${t.id}`), "_blank")}>Save File</DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        }
      />
    </li>
  );
}
