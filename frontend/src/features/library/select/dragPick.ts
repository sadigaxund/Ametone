// Drag to pick a range (mock S1, owner 2026-12-08): after a long-press has picked a row, moving the finger over
// other rows picks every row from that one to the row under the finger; moving back gives them up again.
import { useSelection, type Pickable, type SelectionContext } from "@/stores/selection";

/** Rows carry their list's kind and their index, so the finger finds them (useRowSelect). */
export const PICK_INDEX = "data-pick-index";
export const PICK_KIND = "data-pick-kind";

export function startDragPick(from: number, ctx: SelectionContext) {
  const base: Pickable[] = useSelection.getState().items;
  let last = from;
  const move = (e: TouchEvent) => {
    const t = e.touches[0];
    if (!t) return;
    e.preventDefault(); // the list does not scroll while picking
    const row = document.elementFromPoint(t.clientX, t.clientY)?.closest<HTMLElement>(`[${PICK_INDEX}]`);
    if (!row || row.getAttribute(PICK_KIND) !== ctx.kind) return;
    const i = Number(row.getAttribute(PICK_INDEX));
    if (!Number.isInteger(i) || i === last) return;
    last = i;
    const [a, b] = from <= i ? [from, i] : [i, from];
    const items = [...base];
    for (const it of ctx.list.slice(a, b + 1)) if (!items.some((x) => x.id === it.id)) items.push(it);
    useSelection.setState({ items, anchor: from, ctx });
  };
  const end = () => {
    window.removeEventListener("touchmove", move);
    window.removeEventListener("touchend", end);
    window.removeEventListener("touchcancel", end);
  };
  window.addEventListener("touchmove", move, { passive: false });
  window.addEventListener("touchend", end);
  window.addEventListener("touchcancel", end);
}
