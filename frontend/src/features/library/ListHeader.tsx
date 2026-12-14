import { InfoTip } from "@/features/settings/InfoLabel";
import { useRef } from "react";
import { useHeaderEdge } from "./headerEdge";
import type { ReactNode } from "react";
import { canSaveToFolder, notInFolder, saveToFolder } from "./saveToFolder";
import { ArrowDownToLine, ChevronRight, Pencil, Pin, Play, Share2, Shuffle, FolderDown } from "lucide-react";
import { FollowMark } from "@/features/share/follow";
import { openShare, type ShareTarget } from "@/features/share/ShareDialog";
import { AmbientBackdrop, Button, DropdownMenu, DropdownMenuContent, DropdownMenuTrigger, Image, ScrollArea, Tooltip } from "my-you-eye";
import type { LibraryItem } from "@/api";
import { playList, playShuffled } from "@/features/player";
import { toggleKeep, useIsKept, useKeepAvailable, useKeptFraction, useKeptProgress } from "@/features/offline/keep";
import type { KeptItem } from "@/features/offline/prefs";

/** One step of the header's breadcrumb; with `onClick` it is a link. */
export interface Crumb {
  label: string;
  onClick?: () => void;
}

export interface Stat {
  label: string;
  value: string;
  /** Shown in the accent colour (a link's time left, a download in progress). */
  hl?: boolean;
}

interface Props {
  /** Where the list lives, above the name: "Library › Browse › Artists", "Library › Playlists", "Stats". */
  crumbs: Crumb[];
  /** What kind of list, after the trail ("· Dynamic", "· Built-in"); omitted when the trail says it. */
  kind?: string;
  /** A list's explanation: an (i) after the kind (owner 2026-12-10, mock B). */
  info?: string;
  /** The list keeps up to date by itself (SHR-28): waves in the top right corner, which say this (place F). */
  live?: string;
  title: string;
  /** Stat cards under the header (U1): Tracks, Length, Size, Plays; a Shared list's Ends In, Opens... */
  stats: Stat[];
  /** One muted line under the title (a Shared list's address, a Stats list's detail). */
  sub?: ReactNode;
  cover: string | null;
  round?: boolean;
  fallbackIcon: ReactNode;
  /** What Play and Shuffle play (the list as shown, after search and filters). */
  tracks: LibraryItem[];
  /** Keep Offline for this list; omitted where it makes no sense. */
  keep?: KeptItem;
  /** Replaces the Keep Offline segment (On This Device: a Storage button). */
  middle?: ReactNode;
  /** Items of the editing menu (behind a pencil, mock 3); no pencil when absent. */
  menu?: ReactNode;
  /** What Share shares (third in the bar, mock 3); no Share when absent. */
  share?: ShareTarget;
  /** A Browse group's pin to the Library sidebar (P1, 2026-12-03): filled while pinned. */
  pin?: { pinned: boolean; onToggle: () => void };
  /** Extra segments at the end of the bar (a Shared list's Copy Link, Add Tracks, Extend...). */
  extra?: ReactNode;
  /** One action of its own beside Play, apart from the bar (someone's link: Save, owner 2026-12-09). */
  end?: ReactNode;
  /** No Shuffle segment (a Shared list's bar is its own actions). */
  noShuffle?: boolean;
  /** A list that does not play (the Trash): no Play button. */
  noPlay?: boolean;
}

/** One segment of the action bar. A plain button: ButtonGroup size="36" variant="tint" makes the bar 2 px narrower than
 *  this one (my-you-eye-notes.md, #137). */
/** `tip` replaces the tooltip text (the accessible name stays `label`). */
export function BarButton({ label, tip, onClick, children, pressed, wide, badge }: { label: string; tip?: string; onClick?: () => void; children: ReactNode; pressed?: boolean; wide?: boolean; badge?: ReactNode }) {
  return (
    <Tooltip content={tip ?? label}>
      <button
        type="button" aria-label={label} aria-pressed={pressed} onClick={onClick}
        className={`relative grid h-full ${wide ? "px-3" : "w-10"} ${badge ? "rounded-r-[calc(var(--radius-ui)-1px)]" : ""} cursor-pointer place-items-center text-fg hover:bg-fg/10 focus-visible:outline-2 focus-visible:outline-ring [&>svg]:size-[1.0625rem] [&>span>svg]:size-[1.0625rem]`}
      >
        {children}
        {/* A count badge over the bar's top-right corner (owner, 2026-12-06, mock B
            https://claude.ai/artifact/BSRtWWXHLntw3zKEhijZHz): the icon stays centred whatever the number. Only on the
            bar's last button; the bar lets it show past its edge. */}
        {badge && <span data-corner-badge className="pointer-events-none absolute -right-2 -top-2 z-10">{badge}</span>}
      </button>
    </Tooltip>
  );
}

/**
 * Header of every list (U1, 2026-12-04; laid out as C, LIB-58, 2026-12-12): image beside the breadcrumb ("Library ›
 * Browse › Artists", links in the accent colour; "· Built-in" or "· Dynamic" after it) and the name, then the stat
 * cards, then one row with the icon-only group on the left and a round Play at the right end, where a right thumb
 * reaches it. The same everywhere; under 32rem of its own width (phones, a narrow middle column) the image shrinks and
 * the cards scroll sideways in one row (C2).
 */
export function ListHeader({ crumbs, kind, info, live, title, stats, sub, cover, round, fallbackIcon, tracks, keep, middle, menu, share, pin, extra, end, noShuffle, noPlay }: Props) {
  const n = tracks.length;
  const edge = useRef<HTMLElement>(null);
  useHeaderEdge(edge);
  const tail = (
    <>
      {kind && <span className="shrink-0 truncate"><span aria-hidden>· </span>{kind}</span>}
      {info && <InfoTip info={info} />}
    </>
  );
  return (
    <header ref={edge} className="@container relative min-w-0 overflow-hidden rounded-ui border border-border">
      <AmbientBackdrop src={cover || null} className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-start gap-x-4 gap-y-3 p-4 @lg:gap-x-5 @lg:p-5">
        {live && (
          <div className="absolute right-3 top-3 z-10 grid size-8 place-items-center rounded-full bg-bg/50 text-primary">
            <InfoTip info={live}><FollowMark className="size-[1.125rem]" /></InfoTip>
          </div>
        )}
        {/* No cover (built-in lists, a playlist without a picture): the tint is the accent itself, like the icon tile. */}
        {!cover && <div aria-hidden className="accent-tint" />}
        <Image
          src={cover ?? ""} alt="" aspect="square" radius={round ? "full" : "sm"}
          fallback={<span className="grid size-full place-items-center bg-primary-soft text-primary [&_svg]:size-1/3">{fallbackIcon}</span>}
          className="size-24 shrink-0 @lg:size-35"
        />
        {/* The text starts just under the picture's top, whatever its length (LIB-58). */}
        <div className={`relative mt-1.5 flex min-w-0 flex-col gap-1 @lg:mt-2 ${live ? "pr-9 @lg:pr-8" : ""}`}>
          <nav aria-label="Breadcrumb" className={`flex min-w-0 items-center gap-1 text-xs font-semibold text-muted ${info ? "flex-wrap" : ""}`}>
            {crumbs.map((c, i) => (
              <span key={i} className="flex min-w-0 shrink items-center gap-1">
                {i > 0 && <ChevronRight aria-hidden className="size-3 shrink-0" />}
                {c.onClick ? (
                  <button type="button" onClick={c.onClick} className="-mx-0.5 cursor-pointer truncate rounded-ui-sm px-0.5 text-primary hover:underline focus-visible:outline-2 focus-visible:outline-ring">{c.label}</button>
                ) : (
                  <span className="truncate">{c.label}</span>
                )}
                {/* On a narrow phone the trail may take two lines: the (i) never stands on one alone. */}
                {i === crumbs.length - 1 && tail}
              </span>
            ))}
            {crumbs.length === 0 && tail}
          </nav>
          <h1 className="m-0 line-clamp-2 break-words font-display text-2xl font-extrabold @lg:text-4xl" title={title}>{title}</h1>
          {sub && <span className="truncate text-sm text-muted">{sub}</span>}
        </div>
        <StatCards stats={stats} keep={keep} />
        {/* As tall without Play (the Trash) as with it: every header ends at one height (PLY-43). */}
        <div className="relative col-span-2 flex min-h-12 items-center gap-2">
          <div className="flex h-9 items-stretch divide-x divide-fg/10 overflow-hidden rounded-ui border border-fg/10 bg-fg/5 [&:has([data-corner-badge])]:overflow-visible">
            {!noShuffle && <BarButton label="Shuffle" onClick={() => playShuffled(tracks, title)}><Shuffle aria-hidden /></BarButton>}
            {middle ?? (keep && <KeepSegment item={keep} />)}
            {keep && !middle && canSaveToFolder() && <SaveSegment tracks={tracks} title={title} />}
            {pin && (
              <BarButton label={pin.pinned ? "Unpin from Sidebar" : "Pin to Sidebar"} pressed={pin.pinned} onClick={pin.onToggle}>
                <Pin aria-hidden className={pin.pinned ? "fill-current" : undefined} />
              </BarButton>
            )}
            {share && <BarButton label="Share" onClick={() => openShare(share)}><Share2 aria-hidden /></BarButton>}
            {extra}
            {menu && (
              <DropdownMenu>
                <Tooltip content="Edit">
                  <DropdownMenuTrigger asChild>
                    <button type="button" aria-label={`Edit ${title}`} className="grid h-full w-10 cursor-pointer place-items-center hover:bg-fg/10 focus-visible:outline-2 focus-visible:outline-ring [&_svg]:size-[1.0625rem]">
                      <Pencil aria-hidden />
                    </button>
                  </DropdownMenuTrigger>
                </Tooltip>
                <DropdownMenuContent align="start">{menu}</DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
          <div className="ml-auto flex items-center gap-2">
            {end}
            {!noPlay && (
              <Tooltip content="Play">
                <Button variant="secondary" shape="round" size="icon-lg" aria-label={`Play ${title}`} disabled={n === 0} onClick={() => playList(tracks, 0, title, { shuffle: false })}>
                  <Play aria-hidden className="fill-current" />
                </Button>
              </Tooltip>
            )}
          </div>
        </div>
      </AmbientBackdrop>
    </header>
  );
}

/** The stat cards (U1): fill the row on a wide header, scroll sideways in one row on a narrow one (C2). A list kept
 *  offline that is still downloading gets an "Offline" card ("182 of 230"). */
function StatCards({ stats, keep }: { stats: Stat[]; keep?: KeptItem }) {
  const progress = useKeptProgress(keep?.kind ?? "track", keep?.key ?? "");
  const kept = useIsKept(keep?.kind ?? "track", keep?.key ?? "");
  const busy = keep && kept && progress && progress.total > 0 && progress.stored < progress.total;
  const all = [...stats.filter((s) => s.value), ...(busy ? [{ label: "Offline", value: `${progress.stored} of ${progress.total}`, hl: true }] : [])];
  if (!all.length) return null;
  return (
    <ScrollArea orientation="horizontal" fade className="relative col-span-2 -mb-1 min-w-0">
      <div className="flex gap-2 pb-1">
        {all.map((s) => (
          <div key={s.label} className="flex min-w-[6.5rem] flex-1 flex-col rounded-ui-sm border border-fg/10 bg-fg/5 px-3 py-1.5">
            <span className="whitespace-nowrap text-xs text-muted">{s.label}</span>
            <span className={`whitespace-nowrap font-display text-base font-semibold tabular-nums ${s.hl ? "text-primary" : ""}`}>{s.value}</span>
          </div>
        ))}
      </div>
    </ScrollArea>
  );
}

/** Save to Music Folder (docs/plan.md 15.7, the Android app on a server): the list as shown becomes files in the
 *  Music Folder. Pressed once every track of it is there. */
function SaveSegment({ tracks, title }: { tracks: LibraryItem[]; title: string }) {
  const left = notInFolder(tracks).length;
  const all = tracks.length > 0 && left === 0;
  return (
    <BarButton label={all ? "In Your Music Folder" : `Save to Music Folder (${left})`} pressed={all} onClick={() => void saveToFolder(tracks, `"${title}"`)}>
      <FolderDown aria-hidden className={all ? "text-primary" : undefined} />
    </BarButton>
  );
}

/** Keep Offline (R3 Quiet): a plain arrow; pink and softly pulsing while it downloads, pink once everything is
 *  stored. Progress is in the tooltip and the meta line ("182 of 230 offline"), never drawn on the button. */
function KeepSegment({ item }: { item: KeptItem }) {
  const available = useKeepAvailable();
  const kept = useIsKept(item.kind, item.key);
  const p = useKeptProgress(item.kind, item.key);
  const fraction = useKeptFraction(item.kind, item.key);
  if (!available) return null;
  const done = kept && !!p && p.total > 0 && p.stored >= p.total;
  const pct = kept ? Math.min(99, Math.floor(fraction * 100)) : 0;
  const label = !kept ? "Keep offline" : done ? "Kept offline. Click to stop keeping it" : `Downloading for offline (${pct}%)`;
  return (
    <BarButton label={label} pressed={kept} onClick={() => void toggleKeep(item)}>
      <ArrowDownToLine aria-hidden className={kept ? `text-primary ${done ? "" : "offline-pulse"}` : undefined} />
    </BarButton>
  );
}
