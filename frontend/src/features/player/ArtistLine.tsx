import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "my-you-eye";
import { User } from "lucide-react";
import { artistText, type LibraryItem } from "@/api";
import { useRoute } from "@/app/router";
import { paths } from "@/features/library/route";
import { TitleMarquee } from "./TitleMarquee";

const LINE = "min-w-0 cursor-pointer rounded-sm text-left hover:underline focus-visible:underline";

/** The player's artist line: one artist opens their Browse page, several a menu of them; `onLeave` closes a player that
 *  covers the page. A link's track and an opened file keep plain text. */
export function ArtistLine({ track, onLeave }: { track: LibraryItem; onLeave?: () => void }) {
  const { go } = useRoute();
  const text = <TitleMarquee className="text-sm text-fg/80">{artistText(track)}</TitleMarquee>;
  const names = (track.artists ?? []).filter(Boolean);
  if (track.file || track.share || !names.length) return text;
  const open = (name: string) => {
    go(paths.facet("artist", name));
    onLeave?.();
  };
  if (names.length === 1)
    return <button type="button" className={LINE} aria-label={`Open ${names[0]}`} onClick={() => open(names[0]!)}>{text}</button>;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" className={LINE} aria-label={`Artists: ${names.join(", ")}`}>{text}</button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        {names.map((a) => <DropdownMenuItem key={a} onSelect={() => open(a)}><User aria-hidden /> {a}</DropdownMenuItem>)}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
