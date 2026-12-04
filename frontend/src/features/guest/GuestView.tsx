import { useLinkEnd, watchLinkEnd } from "./ending";
import { fmtDuration } from "@/features/library/filter";
import { useEffect, useState } from "react";
import { Clock, Heart, MoreVertical, Music, Play } from "lucide-react";
import { Alert, Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, EmptyState, Image, MediaRow, Spinner } from "my-you-eye";
import { coverUrl, rowTitle, trackTitle, type LibraryItem, type ShareBg } from "@/api";
import { serverFetch } from "@/api/server";
import { guestPath } from "@/app/guest";
import { HeartIcon } from "@/features/player/Transport";
import { enqueue, playList, playNext, usePlayer } from "@/features/player";
import { fmtTotal } from "@/features/library/listMeta";
import { applyShareBackground } from "./background";
import { heartKey, guestHeart, serverHearts, shortCount, useGuestHearts } from "./hearts";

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
  items: Partial<LibraryItem>[];
  background?: ShareBg;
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
 * The shared playlist, Favorites or track, read-only (mock 6): the header, then the tracks; a row plays from there,
 * its heart counts on the link, its menu queues (and saves the file when the link allows it).
 */
export function GuestView() {
  const [info, setInfo] = useState<ShareInfo | null>(null);
  const [failed, setFailed] = useState(false);
  const mine = useGuestHearts((s) => s.mine);
  const counts = useGuestHearts((s) => s.counts);
  const playingId = usePlayer((s) => s.track?.id);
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

  if (failed || gone) return <EmptyState title="This link has ended." description="Ask whoever shared it for a new one." />;
  if (!info) return <div className="grid place-items-center py-20"><Spinner /></div>;
  const items = info.items.map((x) => asItem({ ...x, favorite: !!mine[heartKey(asItem(x))] }));
  const total = items.reduce((a, t) => a + (t.duration || 0), 0);
  const cover = info.has_cover
    ? guestPath(`/api/playlist-cover?v=${encodeURIComponent(info.cover_version)}&s=300`)
    : info.kind === "favorites" ? null : items[0] ? coverUrl(items[0].id, items[0].updated_at, 300) : null;
  const play = (i: number) => playList(items, i, info.title);

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-6">
      <header className="flex items-end gap-5">
        <Image src={cover ?? undefined} alt="" aspect="square" radius="md" fallback={info.kind === "favorites" ? <span className="grid size-full place-items-center bg-primary-soft text-primary"><Heart aria-hidden className="size-1/3 fill-current" /></span> : <Music aria-hidden className="size-1/3" />} className="size-32 shrink-0 sm:size-40" />
        <div className="flex min-w-0 flex-col gap-1">
          <span className="text-xs font-medium uppercase tracking-wider text-muted">Shared</span>
          <h1 className="m-0 truncate font-display text-3xl font-extrabold">{info.title}</h1>
          {info.description && <p className="m-0 text-sm text-muted">{info.description}</p>}
          <p className="m-0 text-sm text-muted">{[`${items.length} ${items.length === 1 ? "track" : "tracks"}`, fmtTotal(total), endsIn(info.expires)].filter(Boolean).join(" · ")}</p>
          <div className="pt-2">
            <Button variant="secondary" shape="round" size="icon-lg" aria-label={`Play ${info.title}`} disabled={!items.length} onClick={() => play(0)}>
              <Play aria-hidden className="fill-current" />
            </Button>
          </div>
        </div>
      </header>
      {ended && (
        <Alert variant="note" size="sm" icon={<Clock aria-hidden />} title="This link has ended" className="mb-3">
          What you've already loaded plays until you close this page; nothing new comes from the server.
        </Alert>
      )}
      <ul aria-label="Tracks" className="m-0 flex list-none flex-col gap-1 p-0">
        {items.map((t, i) => (
          <li key={heartKey(t)} className="min-w-0">
            <MediaRow
              title={rowTitle(t)}
              subtitle={t.artists.join(", ")}
              cover={coverUrl(t.id, t.updated_at, 96)}
              active={t.id === playingId}
              hint="Play"
              meta={fmtDuration(t.duration)}
              onSelect={() => play(i)}
              actions={
                <>
                  {info.show_hearts && (
                    // B2 (owner, 2026-12-05): the count as small raised text past the heart's upper right, never on it.
                    <span className="relative mr-6 flex" title={`${(counts[heartKey(t)] ?? 0).toLocaleString()} heart${counts[heartKey(t)] === 1 ? "" : "s"}`}>
                      <Button size="icon-sm" variant="ghost-soft" shape="round" aria-pressed={!!mine[heartKey(t)]} aria-label={`Heart ${trackTitle(t)}${counts[heartKey(t)] ? `, ${counts[heartKey(t)]} hearts` : ""}`} onClick={() => void guestHeart(t)}>
                        <HeartIcon on={!!mine[heartKey(t)]} />
                      </Button>
                      {(counts[heartKey(t)] ?? 0) > 0 && (
                        <span aria-hidden className={`pointer-events-none absolute left-[calc(100%-0.0625rem)] top-0 whitespace-nowrap text-[0.625rem] font-semibold leading-3 tabular-nums ${mine[heartKey(t)] ? "text-primary" : "text-muted"}`}>
                          {shortCount(counts[heartKey(t)] ?? 0)}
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
        ))}
      </ul>
    </div>
  );
}
