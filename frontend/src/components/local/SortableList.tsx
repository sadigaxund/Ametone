// Local stand-in until my-you-eye's SortableList lets a pointer drag reach the first and last slot.
// Upstream: sadigaxund/my-you-eye#60 (shipped in 2026.11.1 with that bug; new issue pending)
import {
  useLayoutEffect, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode,
} from "react";
import { GripVertical } from "lucide-react";
import { Button, cn } from "my-you-eye";

export interface SortableHandleProps {
  ref: (el: HTMLElement | null) => void;
  onPointerDown: (e: PointerEvent<HTMLElement>) => void;
  onPointerMove: (e: PointerEvent<HTMLElement>) => void;
  onPointerUp: (e: PointerEvent<HTMLElement>) => void;
  onPointerCancel: (e: PointerEvent<HTMLElement>) => void;
  onKeyDown: (e: KeyboardEvent<HTMLElement>) => void;
  "aria-label": string;
  "aria-roledescription": string;
  "aria-pressed": boolean;
  "data-sortable-handle": "";
  style: CSSProperties;
}

export interface SortableItemState {
  index: number;
  dragging: boolean;
  /** Item is picked up via keyboard (Space). */
  picked: boolean;
  /** Spread onto the element that starts a drag (use `SortableHandle`). */
  handleProps: SortableHandleProps;
}

export interface SortableListProps<T> {
  items: T[];
  getKey: (item: T) => string;
  renderItem: (item: T, state: SortableItemState) => ReactNode;
  /** Called once per move, with final or intermediate (keyboard) indices. */
  onReorder: (from: number, to: number) => void;
  /** Human label of an item, used for handle names and announcements. */
  getLabel?: (item: T) => string;
  /** Accessible name of the list. */
  label: string;
  disabled?: boolean;
  /** Rendered instead of the list when `items` is empty. */
  empty?: ReactNode;
  className?: string;
}

/** Drag grip button wired from `handleProps`. */
export function SortableHandle({ handleProps, disabled }: { handleProps: SortableHandleProps; disabled?: boolean }) {
  const { ref, ...rest } = handleProps;
  return (
    <Button ref={ref} type="button" variant="ghost" size="icon-sm" disabled={disabled} {...rest}>
      <GripVertical aria-hidden />
    </Button>
  );
}

interface Drag {
  pointerId: number;
  start: number;
  startY: number;
  mids: number[];
  slot: number;
}

class Bag {
  els = new Map<string, HTMLLIElement>();
  handles = new Map<string, HTMLElement>();
  drag: Drag | null = null;
  picked: { key: string; origin: number } | null = null;
  focusKey: string | null = null;
  set(patch: Partial<Pick<Bag, "drag" | "picked" | "focusKey">>) {
    Object.assign(this, patch);
  }
}

export function SortableList<T>({
  items, getKey, renderItem, onReorder, getLabel, label, disabled, empty, className,
}: SortableListProps<T>) {
  // Plain mutable bag (not refs) so per-item handlers can be built during render.
  const [st] = useState(() => new Bag());
  const [view, setView] = useState<{ start: number; over: number; dy: number; slot: number } | null>(null);
  const [pickedState, setPickedState] = useState<string | null>(null);
  const [announce, setAnnounce] = useState("");
  const keys = items.map(getKey);
  const keyAt = (i: number) => keys[i] ?? "";
  const nameOf = (i: number) => {
    const it = items[i];
    return getLabel && it !== undefined ? getLabel(it) : keyAt(i);
  };

  // Keyboard moves re-order DOM nodes; put focus back on the moved handle.
  useLayoutEffect(() => {
    if (st.focusKey) {
      st.handles.get(st.focusKey)?.focus();
      st.set({ focusKey: null });
    }
  });

  const move = (from: number, to: number, how: string) => {
    if (to < 0 || to >= items.length || from === to) return;
    st.set({ focusKey: keyAt(from) });
    onReorder(from, to);
    setAnnounce(`${nameOf(from)} ${how} position ${to + 1} of ${items.length}.`);
  };

  const keyHandler = (i: number) => (e: KeyboardEvent<HTMLElement>) => {
    if (disabled) return;
    if (e.key === "Escape" && st.drag) {
      st.set({ drag: null });
      setView(null);
      return;
    }
    const k = keyAt(i);
    const dir = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0;
    if (dir && e.altKey) {
      e.preventDefault();
      move(i, i + dir, "moved to");
    } else if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      if (st.picked?.key === k) {
        st.set({ picked: null });
        setPickedState(null);
        setAnnounce(`${nameOf(i)} dropped at position ${i + 1} of ${items.length}.`);
      } else {
        st.set({ picked: { key: k, origin: i } });
        setPickedState(k);
        setAnnounce(`${nameOf(i)} picked up, position ${i + 1} of ${items.length}. Arrow keys move, Space drops, Escape cancels.`);
      }
    } else if (dir && st.picked?.key === k) {
      e.preventDefault();
      move(i, i + dir, "moved to");
    } else if (e.key === "Escape" && st.picked?.key === k) {
      e.preventDefault();
      e.stopPropagation();
      const origin = st.picked.origin;
      st.set({ picked: null });
      setPickedState(null);
      move(i, origin, "returned to");
    }
  };

  const onDown = (i: number) => (e: PointerEvent<HTMLElement>) => {
    if (disabled || e.button !== 0) return;
    const rects = keys.map((k) => st.els.get(k)?.getBoundingClientRect());
    if (rects.some((r) => !r)) return;
    const r = rects as DOMRect[];
    const cur = r[i];
    const nb = r[i + 1] ?? r[i - 1];
    if (!cur) return;
    const gap = nb ? (i + 1 < r.length ? nb.top - cur.bottom : cur.top - nb.bottom) : 0;
    const slot = cur.height + gap;
    e.currentTarget.setPointerCapture(e.pointerId);
    st.set({ drag: {
      pointerId: e.pointerId, start: i, startY: e.clientY, slot,
      mids: r.map((x) => x.top + x.height / 2),
    } });
    setView({ start: i, over: i, dy: 0, slot });
  };

  const onMove = (e: PointerEvent<HTMLElement>) => {
    const d = st.drag;
    if (!d || d.pointerId !== e.pointerId) return;
    const dy = e.clientY - d.startY;
    const center = (d.mids[d.start] ?? 0) + dy;
    let over = d.start;
    d.mids.forEach((m, j) => {
      if (j > d.start && center > m) over = Math.max(over, j);
      if (j < d.start && center < m) over = Math.min(over, j);
    });
    setView({ start: d.start, over, dy, slot: d.slot });
  };

  const finish = (commit: boolean) => (e: PointerEvent<HTMLElement>) => {
    const d = st.drag;
    if (!d || d.pointerId !== e.pointerId) return;
    st.set({ drag: null });
    const v = view;
    setView(null);
    if (commit && v && v.over !== v.start) {
      onReorder(v.start, v.over);
      setAnnounce(`${nameOf(v.start)} moved to position ${v.over + 1} of ${items.length}.`);
    }
  };

  if (items.length === 0 && empty) return <>{empty}</>;

  const shiftFor = (i: number): number => {
    if (!view || i === view.start) return 0;
    if (i > view.start && i <= view.over) return -view.slot;
    if (i < view.start && i >= view.over) return view.slot;
    return 0;
  };

  return (
    <>
      <ul role="list" aria-label={label} className={cn("m-0 flex list-none flex-col gap-1 p-0", className)}>
        {items.map((item, i) => {
          const key = keyAt(i);
          const isDrag = view?.start === i;
          const handleProps: SortableHandleProps = {
            ref: (el) => {
              if (el) st.handles.set(key, el);
              else st.handles.delete(key);
            },
            onPointerDown: onDown(i),
            onPointerMove: onMove,
            onPointerUp: finish(true),
            onPointerCancel: finish(false),
            onKeyDown: keyHandler(i),
            "aria-label": `Reorder ${nameOf(i)}`,
            "aria-roledescription": "sortable handle",
            "aria-pressed": pickedState === key,
            "data-sortable-handle": "",
            style: { touchAction: "none", cursor: disabled ? undefined : isDrag ? "grabbing" : "grab" },
          };
          return (
            <li
              key={key}
              ref={(el) => {
                if (el) st.els.set(key, el);
                else st.els.delete(key);
              }}
              data-sortable-key={key}
              data-dragging={isDrag || undefined}
              style={{
                transform: isDrag ? `translateY(${view.dy}px)` : shiftFor(i) ? `translateY(${shiftFor(i)}px)` : undefined,
                transition: isDrag || !view ? "none" : "transform var(--duration-normal) var(--ease-standard)",
                zIndex: isDrag ? 10 : undefined,
                position: isDrag ? "relative" : undefined,
              }}
              className={cn("min-w-0", isDrag && "opacity-90 shadow-elevated")}
            >
              {renderItem(item, { index: i, dragging: isDrag, picked: pickedState === key, handleProps })}
            </li>
          );
        })}
      </ul>
      <span role="status" aria-live="assertive" className="sr-only">
        {announce}
      </span>
    </>
  );
}
