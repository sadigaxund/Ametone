import { TriangleAlert } from "lucide-react";
import type { LibraryItem } from "@/api";
import { InfoTip } from "@/features/settings/InfoLabel";

/** What a track without its file says: in its menu, and on a tap on its icon. */
export function MissingNote({ item }: { item: LibraryItem }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5 text-sm">
      <span className="flex items-center gap-1.5 font-semibold text-warning"><TriangleAlert aria-hidden className="size-4 shrink-0" /> File not found</span>
      <span className="text-muted">Last seen at</span>
      <code className="min-w-0 rounded-md bg-bg px-2 py-1 font-mono text-xs [overflow-wrap:anywhere]">{item.rel_path}</code>
    </div>
  );
}

/** The warning icon in place of the length: the text on hover, or on a tap on a touch screen. */
export function MissingMark({ item }: { item: LibraryItem }) {
  return (
    <InfoTip info={`File not found. Last seen at ${item.rel_path}`} popup={<MissingNote item={item} />}>
      <TriangleAlert aria-hidden className="size-4 text-warning" />
    </InfoTip>
  );
}
