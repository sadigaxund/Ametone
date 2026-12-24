import { MoreVertical } from "lucide-react";
import { Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, MediaRow } from "my-you-eye";
import { trackCoverUrl, artistText, trackTitle, type LibraryItem } from "@/api";
import { HeartIcon } from "@/features/player/Transport";
import { enqueue, playList, playNext, usePlayer } from "@/features/player";
import { shortCount } from "@/util/count";
import { heartLinkTrack } from "./linkHearts";
import { fmtDuration } from "@/util/format";
import { trackKey } from "@/util/trackKey";

/** One track of someone else's link (LinkView): plays from here, its heart counts on the link (as on the web page). */
export function LinkRow({ t, list, index, title, showHearts, counts }: { t: LibraryItem; list: LibraryItem[]; index: number; title: string; showHearts: boolean; counts: Record<string, number> }) {
  const active = usePlayer((s) => s.track?.id === t.id);
  const count = counts[trackKey(t)] ?? 0;
  const mine = t.favorite;
  return (
    <li className="min-w-0">
      <MediaRow
        title={trackTitle(t)} titleSuffix={t.subtitle || undefined} subtitle={artistText(t)} cover={trackCoverUrl(t, 96)}
        active={active} hint="Play" meta={fmtDuration(t.duration)} onSelect={() => playList(list, index, title)}
        actions={
          <>
            {showHearts && (
              <span className="relative mr-6 flex" title={`${count.toLocaleString()} heart${count === 1 ? "" : "s"}`}>
                <Button size="icon-sm" variant="ghost-soft" shape="round" aria-pressed={mine} aria-label={`Heart ${trackTitle(t)}${count ? `, ${count} hearts` : ""}`} onClick={() => heartLinkTrack(t)}>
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
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        }
      />
    </li>
  );
}
