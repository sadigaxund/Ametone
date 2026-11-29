import { useLayoutEffect, useRef, useState } from "react";
import { Row } from "@/features/metadata/CustomTagRows";

const NOOP = () => {};
const BLANK = { id: -1, key: "", values: [] as string[] };
const GAP = 8; // the tag list's gap-2

/**
 * Empty custom-tag rows that fill whatever height the Metadata card is stretched to when the Effects card
 * is taller (LOCKED layout rule). They are out of flow, so they never make the card taller themselves.
 */
export function FillerRows() {
  const box = useRef<HTMLDivElement>(null);
  const probe = useRef<HTMLUListElement>(null);
  const [n, setN] = useState(0);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () => {
      const step = (probe.current?.getBoundingClientRect().height ?? 0) + GAP;
      setN(step > GAP ? Math.max(0, Math.floor(el.clientHeight / step)) : 0);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={box} data-filler className="relative min-h-0 flex-1" aria-hidden>
      <ul ref={probe} inert className="invisible absolute inset-x-0 top-0 m-0 list-none p-0">
        <Row row={BLANK} onUpdate={NOOP} onRemove={NOOP} />
      </ul>
      <ul inert className="absolute inset-x-0 top-0 m-0 flex list-none flex-col gap-2 overflow-hidden p-0 pt-2 opacity-60">
        {Array.from({ length: n }, (_, i) => (
          <Row key={i} row={{ ...BLANK, id: -(i + 1) }} onUpdate={NOOP} onRemove={NOOP} />
        ))}
      </ul>
    </div>
  );
}
