import { memo, useEffect, useState, type PointerEvent, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { cn, SortableList, type SortableItemState, type SortableListProps } from "my-you-eye";
import { pageScroller } from "./pageScroll";

type Props<T> = SortableListProps<T> & {
  /** Called as a handle is taken, before the rows are measured: close what is open in them. */
  onGrab?: () => void;
};

interface RowProps {
  item: unknown;
  state: SortableItemState;
  /** The whole list and the caller's drawing: a change of either draws every row. */
  list: readonly unknown[];
  render: (item: never, state: SortableItemState) => ReactNode;
}

/** A row is drawn again only when it changed, not at every move of the pointer. */
const Row = memo(
  function Row({ item, state, render }: RowProps) {
    return render(item as never, state);
  },
  (a, b) => a.item === b.item && a.list === b.list && a.render === b.render
    && a.state.index === b.state.index && a.state.dragging === b.state.dragging && a.state.picked === b.state.picked,
);

/** Every list that can be reordered: the rows move aside for the dragged one, which is raised. The dropped order shows
 *  at once, until `items` brings it (the query cache answers a frame later). */
export function ReorderList<T>({ onGrab, onReorder, items, getKey, renderItem, className, ...list }: Props<T>) {
  const keys = items.map(getKey), order = keys.join("\n");
  const [dropped, setDropped] = useState<{ was: string; keys: string[] } | null>(null);
  if (dropped && dropped.was !== order) setDropped(null);
  useEffect(() => {
    if (!dropped) return;
    const t = setTimeout(() => setDropped(null), 3000); // the new order never came
    return () => clearTimeout(t);
  }, [dropped]);
  const byKey = dropped && new Map(items.map((it) => [getKey(it), it]));
  const shown = byKey ? dropped.keys.flatMap((k) => byKey.get(k) ?? []) : items;

  const drop = (from: number, to: number) => {
    const next = [...keys];
    next.splice(to, 0, next.splice(from, 1)[0]!);
    setDropped({ was: order, keys: next });
    onReorder(from, to);
  };
  const grab = (e: PointerEvent) => {
    const handle = onGrab && (e.target as Element).closest('[aria-roledescription="sortable handle"]');
    if (!handle) return;
    const was = handle.getBoundingClientRect().top;
    flushSync(onGrab);
    pageScroller().scrollTop += handle.getBoundingClientRect().top - was; // the row stays under the pointer
  };
  return (
    <div className="min-w-0" onPointerDownCapture={onGrab && grab}>
      <SortableList
        {...list} items={shown} getKey={getKey} onReorder={drop} dropIndicator={false}
        renderItem={(item, state) => <Row item={item} state={state} list={shown} render={renderItem} />}
        className={cn("[&>[data-dragging]>*]:shadow-elevated", className)}
      />
    </div>
  );
}
