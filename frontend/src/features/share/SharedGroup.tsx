import { Link2, Plus } from "lucide-react";
import { Button, Separator, Tooltip } from "my-you-eye";
import { EMPTY_LINE, GroupHeading } from "@/features/library/GroupHeading";
import { useShareAvailable, useShareFollow } from "./available";
import { openNewShared } from "./chooserStore";
import { useShareLinks } from "./links";
import { SharedEntry } from "./SharedEntry";

/** The sidebar's Shared group: your Shared lists under your playlists, each with how long it has left, and + on the
 *  heading for a new one (SHR-29), which keeps the group there while it is empty, like Playlists. */
export function SharedGroup({ current, onOpen }: { current: string | null; onOpen: (token: string) => void }) {
  const links = useShareLinks();
  const available = useShareAvailable();
  const knows = useShareFollow();
  const canMake = knows && available;
  if (!links.length && !canMake) return null;
  return (
    <>
      <Separator className="my-1" />
      <GroupHeading
        title="Shared"
        action={canMake && (
          <Tooltip content="New Shared List">
            <Button variant="ghost" size="icon-sm" aria-label="New Shared List" onClick={openNewShared}><Plus aria-hidden /></Button>
          </Tooltip>
        )}
      />
      {links.length === 0 && (
        <p className={EMPTY_LINE}>
          <Link2 aria-hidden className="size-4 shrink-0" />
          <span className="min-w-0 truncate">No shared lists yet</span>
        </p>
      )}
      {links.map((s) => <SharedEntry key={s.token} s={s} active={current === s.token} onOpen={() => onOpen(s.token)} />)}
    </>
  );
}
