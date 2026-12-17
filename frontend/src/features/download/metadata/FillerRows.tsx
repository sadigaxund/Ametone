import type { MouseEvent } from "react";
import { Row } from "@/features/metadata/CustomTagRows";

const NOOP = () => {};
const MAX_ROWS = 16;

/** Empty custom-tag rows filling the Metadata card's height when the Effects card is taller. Out of flow and wrapped as
 *  a column, so a row that does not fit moves to a clipped second column. A tap adds a row and puts the cursor in its name. */
export function FillerRows({ onAdd }: { onAdd: () => void }) {
  const add = (e: MouseEvent<HTMLDivElement>) => {
    const list = e.currentTarget.parentElement;
    onAdd();
    requestAnimationFrame(() => list?.querySelector<HTMLInputElement>('section[aria-label="Custom tags"] li:last-child input[aria-label="Tag key"]')?.focus());
  };
  return (
    <div data-filler className="relative min-h-0 flex-1" aria-hidden onClick={add}>
      <ul
        inert
        className="absolute inset-0 m-0 flex list-none flex-col flex-wrap content-start gap-2 overflow-hidden p-0 pt-2 opacity-60 [&>li]:w-full"
      >
        {Array.from({ length: MAX_ROWS }, (_, i) => (
          <Row key={i} row={{ id: -(i + 1), key: "", values: [] }} onUpdate={NOOP} onRemove={NOOP} />
        ))}
      </ul>
    </div>
  );
}
