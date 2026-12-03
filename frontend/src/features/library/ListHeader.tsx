import type { ReactNode } from "react";
import { ArrowDownToLine, ChevronLeft, Pencil, Pin, Play, Share2, Shuffle } from "lucide-react";
import { openShare, type ShareTarget } from "@/features/share/ShareDialog";
import { AmbientBackdrop, Button, DropdownMenu, DropdownMenuContent, DropdownMenuTrigger, Image, Tooltip } from "my-you-eye";
import type { LibraryItem } from "@/api";
import { playList, playShuffled } from "@/features/player";
import { toggleKeep, useIsKept, useKeepAvailable, useKeptFraction, useKeptProgress } from "@/features/offline/keep";
import type { KeptItem } from "@/features/offline/prefs";

interface Props {
  /** Small label above the name: Playlist, Artist, Album, Built-in, From Your Stats. */
  kind: string;
  title: string;
  /** Meta line parts, joined with " · " (tracks, duration, size, plays). */
  meta: string[];
  cover: string | null;
  round?: boolean;
  fallbackIcon: ReactNode;
  /** What Play and Shuffle play (the list as shown, after search and filters). */
  tracks: LibraryItem[];
  /** "‹ Browse" / "‹ Stats" above the header, only when the list was opened from there. */
  back?: { label: string; onClick: () => void };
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
}

/** One segment of the action bar. A plain button: the library Button's backdrop blur shows as a dark square on the
 *  tinted header (sadigaxund/my-you-eye#131); a joined group would replace the bar (#137). */
export function BarButton({ label, onClick, children, pressed }: { label: string; onClick?: () => void; children: ReactNode; pressed?: boolean }) {
  return (
    <Tooltip content={label}>
      <button
        type="button" aria-label={label} aria-pressed={pressed} onClick={onClick}
        className="grid h-full w-10 cursor-pointer place-items-center text-fg hover:bg-fg/10 focus-visible:outline-2 focus-visible:outline-ring [&>svg]:size-[1.0625rem]"
      >
        {children}
      </button>
    </Tooltip>
  );
}

/**
 * Header of every list (mock H1 + A2): the blurred-cover hero with kind, name and a meta line, a round Play, and one
 * fixed-size bar [Shuffle | Keep Offline | ⋮]. It stacks (phone layout) whenever its own width is under 32rem, e.g. in the
 * middle column of a three-column window. Download progress fills a thin ring inside the bar and its count goes
 * to the meta line, so the bar never changes size.
 */
export function ListHeader({ kind, title, meta, cover, round, fallbackIcon, tracks, back, keep, middle, menu, share, pin }: Props) {
  const n = tracks.length;
  return (
    <div className="flex min-w-0 flex-col gap-2">
      {back && (
        <button type="button" onClick={back.onClick} className="-ms-1 flex w-fit cursor-pointer items-center gap-1 rounded-ui-sm px-1 text-sm text-muted hover:text-fg focus-visible:outline-2 focus-visible:outline-ring">
          <ChevronLeft aria-hidden className="size-4" /> {back.label}
        </button>
      )}
      <header className="@container min-w-0 overflow-hidden rounded-ui border border-border">
        <AmbientBackdrop src={cover ?? ""} className="flex min-w-0 flex-col items-center gap-4 p-4 @lg:flex-row @lg:items-end @lg:p-5">
          <Image
            src={cover ?? ""} alt="" aspect="square" radius={round ? "full" : "sm"}
            fallback={<span className="grid size-full place-items-center bg-primary-soft text-primary [&_svg]:size-1/3">{fallbackIcon}</span>}
            className="size-28 shrink-0 @lg:size-35"
          />
          <div className="relative flex w-full min-w-0 flex-1 flex-col items-center gap-1 text-center @lg:w-auto @lg:items-start @lg:text-left">
            <span className="text-xs font-semibold text-muted">{kind}</span>
            <h1 className="m-0 max-w-full break-words font-display text-2xl font-extrabold @lg:text-4xl" title={title}>{title}</h1>
            <MetaLine meta={meta} keep={keep} />
            <div className="mt-2 flex items-center gap-2">
              <Tooltip content="Play">
                <Button variant="secondary" shape="round" size="icon-lg" aria-label={`Play ${title}`} disabled={n === 0} onClick={() => playList(tracks, 0, title, { shuffle: false })}>
                  <Play aria-hidden className="fill-current" />
                </Button>
              </Tooltip>
              <div className="flex h-9 items-stretch divide-x divide-fg/10 overflow-hidden rounded-ui border border-fg/10 bg-fg/5">
                <BarButton label="Shuffle" onClick={() => playShuffled(tracks, title)}><Shuffle aria-hidden /></BarButton>
                {middle ?? (keep && <KeepSegment item={keep} />)}
                {pin && (
                  <BarButton label={pin.pinned ? "Unpin from Sidebar" : "Pin to Sidebar"} pressed={pin.pinned} onClick={pin.onToggle}>
                    <Pin aria-hidden className={pin.pinned ? "fill-current" : undefined} />
                  </BarButton>
                )}
                {share && <BarButton label="Share" onClick={() => openShare(share)}><Share2 aria-hidden /></BarButton>}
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
            </div>
          </div>
        </AmbientBackdrop>
      </header>
    </div>
  );
}

function MetaLine({ meta, keep }: { meta: string[]; keep?: KeptItem }) {
  const progress = useKeptProgress(keep?.kind ?? "track", keep?.key ?? "");
  const kept = useIsKept(keep?.kind ?? "track", keep?.key ?? "");
  const busy = keep && kept && progress && progress.total > 0 && progress.stored < progress.total;
  const parts = meta.filter(Boolean);
  const all = [parts[0], ...(busy ? [`${progress.stored} of ${progress.total} offline`] : []), ...parts.slice(1)].filter(Boolean) as string[];
  // One line, always: the row is one line tall and clips, and each part brings its own " · ", so the parts that don't
  // fit drop off the end whole (user 2026-12-02: wrapping grew the header). The full line is in the tooltip.
  return (
    <span className="flex h-[1lh] flex-wrap justify-center overflow-hidden text-sm text-muted @lg:justify-start" title={all.join(" · ")}>
      {all.map((m, i) => (
        <span key={i} className={`whitespace-nowrap ${busy && i === 1 ? "text-primary" : ""}`}>{i ? "\u00a0· " : ""}{m}</span>
      ))}
    </span>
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
