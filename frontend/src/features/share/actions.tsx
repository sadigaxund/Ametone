import { create } from "zustand";
import { CircleX, Clock, Link2, Pencil, Plus, Share2, Trash2 } from "lucide-react";
import { DropdownMenuItem, DropdownMenuSeparator, DropdownSubmenu, DropdownSubmenuContent, DropdownSubmenuTrigger } from "my-you-eye";
import type { ShareLink } from "@/api";
import { confirm } from "@/app/confirm";
import { navigate, replaceWith } from "@/app/router";
import { paths } from "@/features/library/route";
import { DURATIONS } from "./ShareDialog";
import { canShareLink, copyLink, shareLink } from "./sendLink";
import { deleteShare, editShare, useLinkAction } from "./links";

/** Which Shared list's Edit or Add Tracks dialog is open. */
export const useSharedDialogs = create<{ edit: string | null; add: string | null }>(() => ({ edit: null, add: null }));
export const openSharedEdit = (token: string) => useSharedDialogs.setState({ edit: token });
export const openSharedAdd = (token: string) => useSharedDialogs.setState({ add: token });

export const EXTEND = DURATIONS.filter((d) => d.value !== "once").map((d) => ({
  value: d.value as Exclude<(typeof d)["value"], "once">,
  label: d.value === "forever" ? "No end" : `${d.label} from now`,
}));

/** The Shared actions as one set (header, sidebar ⋮, right-click): Copy Link, Share Link (where a share sheet exists), Add Tracks, Extend, Edit, End Now;
 *  an ended one offers Reopen and Remove instead of Copy Link and End Now. */
export function useSharedActions(s: ShareLink | undefined) {
  const run = useLinkAction();
  if (!s) return null;
  const live = s.state === "live";
  return {
    live,
    copy: () => void copyLink(s.token),
    share: canShareLink() ? () => void shareLink(s.token, s.title) : null,
    /** null: a list that keeps up to date gets its tracks from its source. */
    add: s.follow ? null : () => openSharedAdd(s.token),
    extend: (value: (typeof EXTEND)[number]["value"]) => void run(() => editShare(s.token, { extend: value })),
    edit: () => openSharedEdit(s.token),
    end: () => void confirm({ title: `End "${s.title}" now?`, description: "Anyone listening hears the current song out. You can reopen it later.", confirmLabel: "End Now", destructive: true })
      .then((ok) => { if (ok) void run(() => editShare(s.token, { end: true })); }),
    remove: () => void confirm({ title: `Remove "${s.title}"?`, description: "Its numbers go with it.", confirmLabel: "Remove", destructive: true })
      .then((ok) => { if (ok) void run(() => deleteShare(s.token)).then(() => (window.location.hash === `#/${paths.shared(s.token)}` ? replaceWith : navigate)("library")); }),
  };
}

/** The same actions as menu items (sidebar ⋮ and right-click). */
export function SharedMenuItems({ s }: { s: ShareLink }) {
  const a = useSharedActions(s);
  if (!a) return null;
  return (
    <>
      {a.live && <DropdownMenuItem onSelect={a.copy}><Link2 aria-hidden /> Copy Link</DropdownMenuItem>}
      {a.live && a.share && <DropdownMenuItem onSelect={a.share}><Share2 aria-hidden /> Share Link</DropdownMenuItem>}
      {a.add && <DropdownMenuItem onSelect={a.add}><Plus aria-hidden /> Add Tracks</DropdownMenuItem>}
      <DropdownSubmenu>
        <DropdownSubmenuTrigger><Clock aria-hidden /> {a.live ? "Extend" : "Reopen"}</DropdownSubmenuTrigger>
        <DropdownSubmenuContent>
          {EXTEND.map((d) => <DropdownMenuItem key={d.value} onSelect={() => a.extend(d.value)}>{d.label}</DropdownMenuItem>)}
        </DropdownSubmenuContent>
      </DropdownSubmenu>
      <DropdownMenuItem onSelect={a.edit}><Pencil aria-hidden /> Edit</DropdownMenuItem>
      <DropdownMenuSeparator />
      {a.live
        ? <DropdownMenuItem destructive onSelect={a.end}><CircleX aria-hidden /> End Now</DropdownMenuItem>
        : <DropdownMenuItem destructive onSelect={a.remove}><Trash2 aria-hidden /> Remove</DropdownMenuItem>}
    </>
  );
}
