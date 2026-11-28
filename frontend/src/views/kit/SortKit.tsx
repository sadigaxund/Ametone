import { useState } from "react";
import { EmptyState, MediaRow, SortableHandle, SortableList } from "my-you-eye";
import { ListMusic } from "lucide-react";
import { LONG } from "./data";
import { Case, KitSection } from "./KitSection";

interface Pl {
  id: string;
  name: string;
  count: number;
}
const INITIAL: Pl[] = [
  { id: "p1", name: "Late night drive", count: 42 },
  { id: "p2", name: "Focus", count: 118 },
  { id: "p3", name: "Gym", count: 27 },
  { id: "p4", name: LONG, count: 3 },
  { id: "p5", name: "Sunday morning", count: 64 },
];

export function SortKit() {
  const [items, setItems] = useState(INITIAL);
  const reorder = (from: number, to: number) =>
    setItems((l) => {
      const n = [...l];
      const [m] = n.splice(from, 1);
      if (m) n.splice(to, 0, m);
      return n;
    });
  return (
    <KitSection
      title="SortableList"
      note="Drag the grip (mouse or touch). Keyboard: focus the grip, Alt+Arrow moves; or Space to pick up, Arrow to move, Space to drop, Escape to cancel."
    >
      <Case label={`Order: ${items.map((i) => i.id).join(" ")}`}>
        <SortableList
          className="gap-1"
          label="Playlists"
          items={items}
          getKey={(p) => p.id}
          getLabel={(p) => p.name}
          onReorder={reorder}
          renderItem={(p, { handleProps, dragging }) => (
            <div className="flex min-w-0 items-center gap-1 rounded-ui border border-border bg-surface pl-1">
              <SortableHandle handleProps={handleProps} />
              <MediaRow className="min-w-0 flex-1 border-0" size="sm" title={p.name} subtitle={`${p.count} tracks${dragging ? " (dragging)" : ""}`} fallbackIcon={<ListMusic aria-hidden />} />
            </div>
          )}
        />
      </Case>
      <Case label="Empty">
        <SortableList
          className="gap-1"
          label="No playlists" items={[] as Pl[]} getKey={(p) => p.id} onReorder={() => {}} renderItem={() => null}
          empty={<EmptyState icon={<ListMusic aria-hidden />} title="No playlists yet" description="Create one to start sorting." />}
        />
      </Case>
      <Case label="Disabled">
        <SortableList
          className="gap-1"
          label="Locked" items={INITIAL.slice(0, 2)} getKey={(p) => p.id} onReorder={() => {}} disabled
          renderItem={(p, { handleProps }) => (
            <div className="flex items-center gap-1"><SortableHandle handleProps={handleProps} /><span className="truncate text-sm">{p.name}</span></div>
          )}
        />
      </Case>
    </KitSection>
  );
}
