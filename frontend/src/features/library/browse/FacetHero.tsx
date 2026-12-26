import { Music, Pencil, User } from "lucide-react";
import type { LibraryItem } from "@/api";
import { useShareAvailable } from "@/features/share/available";
import { trackKey } from "@/util/trackKey";
import { useCrumbs } from "../crumbs";
import { ListHeader, MENU_SEGMENT } from "../ListHeader";
import { useListStats } from "../listMeta";
import { togglePin, useIsPinned } from "../pins";
import { FacetMenu, keptFacet } from "./FacetMenu";
import { facetName, isNone } from "./facets";
import { useCanPicture } from "./keptGroups";

interface Props {
  field: string;
  value: string;
  /** Resolved cover url (custom facet image or the first track's cover). */
  cover: string;
  /** Tracks currently on screen (after search/filters): the count and the Play list. */
  visible: LibraryItem[];
  /** The whole group (what a share of it holds). */
  all: LibraryItem[];
}

/** Header of one group (an artist, album, genre...): the shared list header, with the group's menu at the pencil. */
export function FacetHero({ field, value, cover, visible, all }: Props) {
  const canShare = useShareAvailable();
  const canEdit = useCanPicture();
  const stats = useListStats(all);
  const c = useCrumbs();
  const pinned = useIsPinned(field, value);
  const none = isNone(value);
  const name = facetName(field, value);
  return (
    <ListHeader
      crumbs={[c.library, c.browse, c.field(field)]}
      title={name}
      stats={stats}
      cover={cover || null}
      round={field === "artist"}
      fallbackIcon={field === "artist" ? <User aria-hidden /> : <Music aria-hidden />}
      tracks={visible}
      keep={all.length ? none ? { kind: "group", key: `${field}\u0000${value}`, name } : keptFacet(field, value) : undefined}
      // The built-in "No …" group is not pinned, shared or given a picture (facets.ts NONE).
      pin={none ? undefined : { pinned, onToggle: () => togglePin({ field, value }) }}
      share={canShare && !none && all.length ? { kind: "group", ref: `${field}\u0000${value}`, title: value, trackIds: all.map(trackKey) } : undefined}
      extra={canEdit && !none && <FacetMenu field={field} value={value} tip="Edit" align="start" trigger={<button type="button" aria-label={`Edit ${name}`} className={MENU_SEGMENT}><Pencil aria-hidden /></button>} />}
    />
  );
}
