import { useRef } from "react";
import { flushSync } from "react-dom";
import { SortableList, type SortableListProps } from "my-you-eye";
import { pageScroller } from "./pageScroll";

type Props<T> = SortableListProps<T> & {
  /** Called as a row is taken, before the rows are measured: close what is open in them. */
  onGrab?: () => void;
};

/** Every list that can be reordered: the rows move aside for the dragged one, which is raised. */
export function ReorderList<T>({ onGrab, ...list }: Props<T>) {
  const box = useRef<HTMLDivElement>(null);
  const start = (_key: string, index: number) => {
    const row = box.current?.querySelector("ul, ol")?.children[index];
    if (!onGrab || !row) return;
    const was = row.getBoundingClientRect().top;
    flushSync(onGrab);
    pageScroller().scrollTop += row.getBoundingClientRect().top - was; // the row stays under the pointer
  };
  return (
    <div ref={box} className="min-w-0">
      <SortableList {...list} dropIndicator={false} onSortStart={start} />
    </div>
  );
}
