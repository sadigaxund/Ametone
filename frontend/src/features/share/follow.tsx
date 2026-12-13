import { Radio } from "lucide-react";
import type { ShareKind, ShareLink } from "@/api";

/** Keep Up to Date (SHR-28) has a list to keep up with: not one track, nor tracks picked one by one. */
export const followsAList = (kind: ShareKind) => kind === "playlist" || kind === "favorites" || kind === "group";

/** The switch's hint, and what the mark says on your own Shared list. */
export function followText(s: Pick<ShareLink, "kind" | "title">): string {
  if (s.kind === "favorites") return "Every track you heart later shows up here too.";
  if (s.kind === "group") return `New tracks of “${s.title}” show up here too.`;
  return `When you change the playlist “${s.title}”, this shared list changes too.`;
}

/** The same for someone who opened the link. */
export const FOLLOW_GUEST = "New tracks appear here when its owner adds them.";

/** The mark of a list that keeps up to date: waves (owner 2026-12-13). */
export const FollowMark = ({ className = "size-3.5" }: { className?: string }) => (
  <Radio role="img" aria-label="Keeps up to date" className={`shrink-0 ${className}`} />
);
