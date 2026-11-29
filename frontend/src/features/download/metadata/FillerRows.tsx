import { Row } from "@/features/metadata/CustomTagRows";

const NOOP = () => {};
const MAX_ROWS = 16;

/**
 * Empty custom-tag rows that fill whatever height the Metadata card is stretched to when the Effects card
 * is taller (LOCKED layout rule). Pure CSS, no measuring: the list is out of flow (never makes the card taller)
 * and wraps as a column, so a row that does not fully fit moves to a second column that is clipped away.
 */
export function FillerRows() {
  return (
    <div data-filler className="relative min-h-0 flex-1" aria-hidden>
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
