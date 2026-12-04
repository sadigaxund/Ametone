import { useRef } from "react";
import { Music, Trash2, Upload, User } from "lucide-react";
import { DropdownMenuItem } from "my-you-eye";
import type { LibraryItem } from "@/api";
import type { KeptItem } from "@/features/offline/prefs";
import { ListHeader } from "../ListHeader";
import { useListStats } from "../listMeta";
import { togglePin, useIsPinned } from "../pins";
import { kindLabel } from "./facets";
import { useFacetCoverEdit } from "./useFacetCoverEdit";

interface Props {
  field: string;
  value: string;
  /** Resolved cover url (custom facet image or the first track's cover). */
  cover: string;
  hasCustomCover: boolean;
  /** Tracks currently on screen (after search/filters): the count and the Play list. */
  visible: LibraryItem[];
  onBack: () => void;
}

/** Header of one group (an artist, album, genre...): the shared list header, with the cover editor in its ⋮ menu. */
export function FacetHero({ field, value, cover, hasCustomCover, visible, onBack }: Props) {
  const edit = useFacetCoverEdit(field, value);
  const input = useRef<HTMLInputElement>(null);
  const stats = useListStats(visible);
  const pinned = useIsPinned(field, value);
  const keep: KeptItem | undefined = field === "artist" || field === "album" ? { kind: field, key: value, name: value } : undefined;
  return (
    <>
      <ListHeader
        kind={kindLabel(field)}
        title={value}
        stats={stats}
        cover={cover || null}
        round={field === "artist"}
        fallbackIcon={field === "artist" ? <User aria-hidden /> : <Music aria-hidden />}
        tracks={visible}
        back={{ label: "Browse", onClick: onBack }}
        keep={keep}
        pin={{ pinned, onToggle: () => togglePin({ field, value }) }}
        menu={
          <>
            <DropdownMenuItem onSelect={() => input.current?.click()}><Upload aria-hidden /> Upload cover image…</DropdownMenuItem>
            {hasCustomCover && (
              <DropdownMenuItem destructive onSelect={() => void edit.remove()}><Trash2 aria-hidden /> Remove custom image</DropdownMenuItem>
            )}
          </>
        }
      />
      <input
        ref={input} type="file" accept="image/*" className="hidden" aria-label="Cover image file"
        onChange={(e) => void edit.upload(e.target.files?.[0]).then(() => { e.target.value = ""; })}
      />
    </>
  );
}
