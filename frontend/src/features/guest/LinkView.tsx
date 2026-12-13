import { useEffect, useMemo, useState } from "react";
import { Bookmark, Clock, Heart, Music } from "lucide-react";
import { Alert, Button, EmptyState, Spinner, Tooltip } from "my-you-eye";
import type { LibraryItem } from "@/api";
import { replaceWith, useRoute } from "@/app/router";
import { fmtTotal } from "@/features/library/listMeta";
import { BarButton, ListHeader } from "@/features/library/ListHeader";
import { LibraryToolbar } from "@/features/library/LibraryToolbar";
import { paths } from "@/features/library/route";
import { useVisible } from "@/features/library/useVisible";
import { HeartIcon } from "@/features/player/Transport";
import { shortCount } from "@/util/count";
import { linksInPage } from "@/app/openLinks";
import { asLinkTrack, guestFetch, guestUrl, linkCoverUrl, shareAddress, type GuestLink } from "./link";
import { heartKey, heartLinkList, heartsOf, takeHearts, useLinkHearts } from "./linkHearts";
import { isOwnLink } from "./ownLink";
import { FOLLOW_GUEST } from "@/features/share/follow";
import { LinkRow } from "./LinkRow";
import { isEnded, noteLink, removeLink, saveLink, useSaved } from "./sharedWithMe";

export interface LinkInfo {
  title: string;
  kind: "playlist" | "favorites" | "track";
  has_cover: boolean;
  cover_version: string;
  ends_at?: number | null;
  allow_save: boolean;
  show_hearts: boolean;
  hearts: Record<string, number>;
  mine?: Record<string, boolean>;
  list?: { count: number; mine: boolean } | null;
  items: Partial<LibraryItem>[];
  /** Its tracks come and go with their source (SHR-28). */
  follow?: boolean;
}

const asItem = (x: Partial<LibraryItem>): LibraryItem => ({
  id: 0, track_id: "", youtube_id: "", title: "", album: "", albums: [], artists: [], genres: [], year: null, duration: 0,
  rel_path: "", filename: "", play_count: 0, last_played: null, favorite: false, unresolved: false, created_at: "",
  updated_at: "", custom_fields: {}, ...x,
});

function left(endsAt: number | null | undefined): string {
  if (!endsAt) return "No end";
  const h = (endsAt * 1000 - Date.now()) / 3_600_000;
  if (h <= 0) return "Ended";
  if (h < 1) return `${Math.max(1, Math.round(h * 60))} min`;
  if (h < 48) return `${Math.round(h)} h`;
  return `${Math.round(h / 24)} days`;
}

type Load = { state: "loading" } | { state: "ok"; info: LinkInfo } | { state: "ended" } | { state: "offline" };

/**
 * Someone else's share link inside the app (docs/plan.md 26, G1): the list in the Library like any other, "Shared with
 * You" with the server in its (i), Save in the bar (it then sits in Shared with Me), the list's heart last. Everything comes from the
 * link's server as this device's guest (SHR-24); listens count there, not in your stats. Your own link is not a
 * guest's: it goes to your own Shared list before anything is asked of it (ownLink.ts).
 */
export function LinkView({ link: given }: { link: GuestLink }) {
  // The route makes a new object on every render: keep one per address, so the page loads (and counts an open) once.
  const link = useMemo(() => ({ base: given.base, token: given.token }), [given.base, given.token]);
  const { go } = useRoute();
  const saved = useSaved(link);
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const hearts = useLinkHearts((s) => heartsOf(s, link));
  const host = new URL(link.base).host;

  const [tries, setTries] = useState(0);
  const retry = () => {
    setLoad({ state: "loading" });
    setTries((n) => n + 1);
  };
  useEffect(() => {
    let left = false;
    void isOwnLink(link).then((own) => {
      if (left) return;
      if (own) {
        removeLink(link);
        replaceWith(paths.shared(link.token));
      } else if (!linksInPage) window.location.replace(shareAddress(link)); // a server's own page: the link's web page
      else visit();
    });
    const visit = () => {
      // An open counts like a page load (an older server lacks the call; that is fine).
      void guestFetch(link, "/api/open", { method: "POST" }).catch(() => {});
      guestFetch(link, "/api/info")
        .then(async (r) => {
          if (r.status === 404) {
            noteLink(link, { ended: true });
            return setLoad({ state: "ended" });
          }
          if (!r.ok) return setLoad({ state: "offline" });
          const info = (await r.json()) as LinkInfo;
          takeHearts(link, info);
          noteLink(link, { title: info.title, endsAt: info.ends_at ?? null, ended: false });
          setLoad({ state: "ok", info });
        })
        .catch(() => setLoad({ state: "offline" }));
    };
    return () => { left = true; };
  }, [link, tries]);

  const info = load.state === "ok" ? load.info : null;
  const items = useMemo(
    () => (info?.items ?? []).map((x) => { const t = asLinkTrack(link, asItem(x)); return { ...t, favorite: !!hearts.mine[heartKey(t)] }; }),
    [info, link, hearts.mine],
  );
  const v = useVisible({ type: "all" }, items, { ordered: true });

  const crumbs = saved ? [{ label: "Library", onClick: () => go(paths.all) }, { label: "Shared with Me" }] : [{ label: "Shared with You" }];
  if (load.state === "loading") return <div className="grid place-items-center py-20"><Spinner /></div>;
  if (load.state === "offline")
    return <EmptyState title={`Can't reach ${host}`} description="Check your connection, then try again." action={<Button variant="secondary" onClick={retry}>Try Again</Button>} />;
  if (load.state === "ended" || !info)
    return (
      <EmptyState
        title="This link has ended." description="Ask whoever shared it for a new one."
        action={saved ? <Button variant="secondary" onClick={() => { removeLink(link); replaceWith(paths.all); }}>Remove from Shared with Me</Button> : undefined}
      />
    );

  const total = items.reduce((a, t) => a + (t.duration || 0), 0);
  const cover = info.has_cover
    ? `${guestUrl(link, "/api/playlist-cover")}?v=${encodeURIComponent(info.cover_version)}&s=300`
    : info.kind !== "favorites" && items[0]?.share ? linkCoverUrl(items[0].share, items[0].updated_at, 300) : null;
  const ended = saved ? isEnded(saved) : false;
  const toggleSave = () =>
    saved ? removeLink(link) : saveLink(link, { title: info.title, cover, endsAt: info.ends_at ?? null, ended: false });

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <ListHeader
        crumbs={crumbs} info={`Shared with you from ${host}.${info.follow ? ` ${FOLLOW_GUEST}` : ""}`} live={info.follow ? FOLLOW_GUEST : undefined} title={info.title} cover={cover} tracks={v.visible}
        fallbackIcon={info.kind === "favorites" ? <Heart aria-hidden className="fill-current" /> : <Music aria-hidden />}
        stats={[
          { label: "Tracks", value: String(items.length) },
          { label: "Length", value: fmtTotal(total) },
          { label: "Ends In", value: left(info.ends_at), hl: !ended },
        ]}
        end={
          <Tooltip content={saved ? "Saved in Shared with Me. Press to remove" : "Keep it in Shared with Me"}>
            <Button
              variant="secondary" aria-label={saved ? "Remove from Shared with Me" : "Save to Shared with Me"} aria-pressed={!!saved} onClick={toggleSave}
              icon={<Bookmark aria-hidden className={saved ? "fill-current" : undefined} />}
            >
              {saved ? "Saved" : "Save"}
            </Button>
          </Tooltip>
        }
        extra={hearts.list && (
          <BarButton
            label={hearts.list.mine ? `You hearted this list (${hearts.list.count})` : `Heart this list (${hearts.list.count})`} pressed={hearts.list.mine} onClick={() => heartLinkList(link)}
            badge={hearts.list.count > 0 && (
              <span aria-hidden className={`block min-w-4 rounded-full px-1 text-center text-[0.625rem] font-semibold leading-4 tabular-nums ${hearts.list.mine ? "bg-primary text-primary-fg" : "bg-surface-opaque text-muted ring-1 ring-border"}`}>{shortCount(hearts.list.count)}</span>
            )}
          >
            <HeartIcon on={hearts.list.mine} />
          </BarButton>
        )}
      />
      {ended && (
        <Alert variant="note" size="sm" icon={<Clock aria-hidden />} title="This link has ended">
          What has already loaded may still play, but nothing new comes from {host}.
        </Alert>
      )}
      {items.length > 1 && <LibraryToolbar items={items} v={v} playlistOrder orderLabel="Shared Order" guest />}
      <ul aria-label="Tracks" className="m-0 flex list-none flex-col gap-1 p-0">
        {v.visible.map((t, i) => <LinkRow key={t.id} t={t} list={v.visible} index={i} title={info.title} showHearts={info.show_hearts} counts={hearts.counts} />)}
      </ul>
      {items.length > 0 && v.visible.length === 0 && <EmptyState title="No matching tracks" description="Clear the search or filters to see them all." />}
    </div>
  );
}
