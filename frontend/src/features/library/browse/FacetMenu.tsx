import type { ReactElement } from "react";
import { ArrowDownToLine, ImagePlus, Music, Pin, PinOff, Play, Share2, Shuffle, Trash2, User } from "lucide-react";
import { DropdownMenuItem, DropdownMenuSeparator } from "my-you-eye";
import { toggleKeep, useIsKept, useKeepAvailable } from "@/features/offline/keep";
import type { KeptItem } from "@/features/offline/prefs";
import { playList, playShuffled } from "@/features/player";
import { useShareAvailable } from "@/features/share/available";
import { openShare } from "@/features/share/ShareDialog";
import { trackKey } from "@/util/trackKey";
import { useLibrary } from "../data";
import { MenuButton, type SheetModel } from "../MenuSheet";
import { togglePin, useIsPinned } from "../pins";
import type { MenuAction } from "../trackMenuModel";
import { itemsForFacet, kindLabel } from "./facets";
import { openGroupImage } from "./GroupDialog";
import { removeGroup, useCanKeepGroups, useCanPicture } from "./keptGroups";
import { useFacetCovers } from "./useFacetCovers";

/** Artists and albums are kept by name, any other group by field and value. */
export const keptFacet = (field: string, value: string, name = value): KeptItem =>
  field === "artist" || field === "album" ? { kind: field, key: value, name } : { kind: "group", key: `${field}\u0000${value}`, name };

interface Props {
  field: string;
  value: string;
  trigger: ReactElement<{ onClick?: () => void }>;
  tip?: string;
  align?: "start" | "center" | "end";
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

/** A Browse group's menu, the same from its tile, its row in the sidebar and its page. */
export function FacetMenu({ field, value, trigger, tip, align, open, onOpenChange }: Props) {
  const { items } = useLibrary();
  const { cover } = useFacetCovers();
  const pictures = useCanPicture(), removable = useCanKeepGroups(), canKeep = useKeepAvailable(), canShare = useShareAvailable();
  const pinned = useIsPinned(field, value);
  const keep = keptFacet(field, value), kept = useIsKept(keep.kind, keep.key);
  const tracks = itemsForFacet(items, field, value), first = tracks[0], none = !tracks.length;
  const play: MenuAction[] = [
    { label: "Play", icon: <Play aria-hidden />, disabled: none, onSelect: () => playList(tracks, 0, value, { shuffle: false }) },
    { label: "Shuffle", icon: <Shuffle aria-hidden />, disabled: none, onSelect: () => playShuffled(tracks, value) },
  ];
  const own: MenuAction[] = [
    { label: kept ? "Don't Keep" : "Keep Offline", short: kept ? undefined : "Keep", icon: <ArrowDownToLine aria-hidden />, disabled: !canKeep || (none && !kept), onSelect: () => void toggleKeep(keep) },
    { label: pinned ? "Unpin" : "Pin", icon: pinned ? <PinOff aria-hidden /> : <Pin aria-hidden />, onSelect: () => togglePin({ field, value }) },
  ];
  const rest: MenuAction[] = [
    ...(pictures ? [{ label: "Change Image", icon: <ImagePlus aria-hidden />, onSelect: () => openGroupImage(field, value) }] : []),
    { label: "Share", icon: <Share2 aria-hidden />, disabled: !canShare || none, onSelect: () => openShare({ kind: "group", ref: `${field}\u0000${value}`, title: value, trackIds: tracks.map(trackKey) }) },
  ];
  const danger: MenuAction = { label: "Remove from Browse", icon: <Trash2 aria-hidden />, disabled: !none, onSelect: () => void removeGroup({ field, value }) };
  const sheet = (): SheetModel => ({
    title: value, sub: `${kindLabel(field)} · ${tracks.length} track${tracks.length === 1 ? "" : "s"}`, round: field === "artist",
    cover: cover(field, { value, coverId: first?.id ?? 0, updated: first?.updated_at ?? "" }), icon: field === "artist" ? <User aria-hidden /> : <Music aria-hidden />,
    big: [...play, ...own], rest, danger: removable ? danger : null,
  });
  const item = (a: MenuAction) => <DropdownMenuItem key={a.label} disabled={a.disabled} onSelect={a.onSelect}>{a.icon} {a.label}</DropdownMenuItem>;
  return (
    <MenuButton open={open} onOpenChange={onOpenChange} sheet={sheet} trigger={trigger} tip={tip} align={align}>
      {play.map(item)}
      <DropdownMenuSeparator />
      {[...own, ...rest].map(item)}
      {removable && <><DropdownMenuSeparator /><DropdownMenuItem destructive disabled={danger.disabled} onSelect={danger.onSelect}>{danger.icon} {danger.label}</DropdownMenuItem></>}
    </MenuButton>
  );
}
