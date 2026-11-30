import { useRef } from "react";
import { ArrowLeft, Pencil, Play, Trash2, Upload, Music } from "lucide-react";
import { Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, Tooltip, Image, AmbientBackdrop } from "my-you-eye";
import type { LibraryItem } from "@/api";
import { playList } from "@/features/player";
import { kindLabel } from "./facets";
import { useFacetCoverEdit } from "./useFacetCoverEdit";

interface Props {
  field: string;
  value: string;
  /** Resolved cover url (custom facet image or the first track's cover). */
  cover: string;
  hasCustomCover: boolean;
  /** Tracks currently on screen (after search/filters): the count and the Play-all list. */
  visible: LibraryItem[];
  onBack: () => void;
}

/** Hero of one group: ambient cover backdrop, kind, name, count, Play all, Back and the cover editor. */
export function FacetHero({ field, value, cover, hasCustomCover, visible, onBack }: Props) {
  const edit = useFacetCoverEdit(field, value);
  const input = useRef<HTMLInputElement>(null);
  const n = visible.length;
  return (
    <header className="min-w-0 overflow-hidden rounded-ui border border-border">
      <AmbientBackdrop src={cover} className="flex min-w-0 flex-col items-center gap-4 p-4 sm:flex-row sm:items-end sm:p-6">
      <div className="relative shrink-0">
        <Image
          src={cover}
          alt=""
          aspect="square"
          radius={field === "artist" ? "full" : "sm"}
          fallback={<Music aria-hidden className="size-1/3" />}
          className="size-28 shrink-0 sm:size-36"
        />
        <DropdownMenu>
          <Tooltip content="Edit cover image">
            <DropdownMenuTrigger asChild>
              <Button variant="secondary" size="icon-sm" aria-label="Edit cover image" className="absolute bottom-1.5 right-1.5">
                <Pencil aria-hidden />
              </Button>
            </DropdownMenuTrigger>
          </Tooltip>
          <DropdownMenuContent align="start">
            <DropdownMenuItem onSelect={() => input.current?.click()}><Upload aria-hidden /> Upload image…</DropdownMenuItem>
            {hasCustomCover && (
              <DropdownMenuItem destructive onSelect={() => void edit.remove()}>
                <Trash2 aria-hidden /> Remove custom image
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
        <input
          ref={input} type="file" accept="image/*" className="hidden" aria-label="Facet cover image file"
          onChange={(e) => void edit.upload(e.target.files?.[0]).then(() => { e.target.value = ""; })}
        />
      </div>
      <div className="relative flex min-w-0 flex-1 flex-col items-center gap-1 text-center sm:items-start sm:text-left">
        <span className="text-xs font-semibold uppercase tracking-wide text-muted">{kindLabel(field)}</span>
        <h1 className="m-0 max-w-full break-words font-display text-2xl font-extrabold sm:text-4xl" title={value}>{value}</h1>
        <span className="text-sm text-muted">{n} track{n === 1 ? "" : "s"}</span>
        {/* Equal widths; icon pinned to the left edge, label centred on the whole button. Not iconPlacement="edge":
            it reserves the icon's width on both sides, which truncates "Back" at this width (sadigaxund/my-you-eye#132). */}
        <div className="mt-2 grid grid-cols-2 gap-2">
          <Button variant="primary" className="relative w-28" aria-label="Play all" disabled={n === 0} onClick={() => playList(visible, 0, value)}>
            <span className="absolute left-3 flex"><Play aria-hidden /></span> Play
          </Button>
          <Button variant="secondary" className="relative w-28" onClick={onBack}>
            <span className="absolute left-3 flex"><ArrowLeft aria-hidden /></span> Back
          </Button>
        </div>
      </div>
      </AmbientBackdrop>
    </header>
  );
}
