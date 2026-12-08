import { facetName, isNone } from "./facets";
import { useRef } from "react";
import { Music, Trash2, Upload, User } from "lucide-react";
import { DropdownMenuItem } from "my-you-eye";
import type { LibraryItem } from "@/api";
import { useCanEdit } from "@/app/configStore";
import { trackKey } from "../filter";
import { useShareAvailable } from "@/features/share/available";
import type { KeptItem } from "@/features/offline/prefs";
import { ListHeader } from "../ListHeader";
import { useListStats } from "../listMeta";
import { togglePin, useIsPinned } from "../pins";
import { useCrumbs } from "../crumbs";
import { useFacetCoverEdit } from "./useFacetCoverEdit";

interface Props {
  field: string;
  value: string;
  /** Resolved cover url (custom facet image or the first track's cover). */
  cover: string;
  hasCustomCover: boolean;
  /** Tracks currently on screen (after search/filters): the count and the Play list. */
  visible: LibraryItem[];
  /** The whole group (what a share of it holds). */
  all: LibraryItem[];
}

/** Header of one group (an artist, album, genre...): the shared list header, with the cover editor in its ⋮ menu. */
export function FacetHero({ field, value, cover, hasCustomCover, visible, all }: Props) {
  const canShare = useShareAvailable();
  const edit = useFacetCoverEdit(field, value);
  const canEdit = useCanEdit();
  const input = useRef<HTMLInputElement>(null);
  const stats = useListStats(visible);
  const c = useCrumbs();
  const pinned = useIsPinned(field, value);
  // Every group can be kept offline: artists and albums by name (as before), any other group by field and value.
  const none = isNone(value);
  const name = facetName(field, value);
  const keep: KeptItem = !none && (field === "artist" || field === "album") ? { kind: field, key: value, name: value } : { kind: "group", key: `${field}\u0000${value}`, name };
  return (
    <>
      <ListHeader
        crumbs={[c.library, c.browse, c.field(field)]}
        title={name}
        stats={stats}
        cover={cover || null}
        round={field === "artist"}
        fallbackIcon={field === "artist" ? <User aria-hidden /> : <Music aria-hidden />}
        tracks={visible}
        keep={keep}
        // The built-in "No …" group is not pinned, shared or given a picture (facets.ts NONE).
        pin={none ? undefined : { pinned, onToggle: () => togglePin({ field, value }) }}
        share={canShare && !none ? { kind: "group", ref: `${field}\u0000${value}`, title: value, trackIds: all.map(trackKey) } : undefined}
        menu={canEdit && !none ? (
          <>
            <DropdownMenuItem onSelect={() => input.current?.click()}><Upload aria-hidden /> Upload Cover Image</DropdownMenuItem>
            {hasCustomCover && (
              <DropdownMenuItem destructive onSelect={() => void edit.remove()}><Trash2 aria-hidden /> Remove Custom Image</DropdownMenuItem>
            )}
          </>
        ) : undefined}
      />
      <input
        ref={input} type="file" accept="image/*" className="hidden" aria-label="Cover image file"
        onChange={(e) => void edit.upload(e.target.files?.[0]).then(() => { e.target.value = ""; })}
      />
    </>
  );
}
