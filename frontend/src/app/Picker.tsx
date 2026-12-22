import { cloneElement, isValidElement, useState, type ReactElement, type ReactNode, type SyntheticEvent } from "react";
import { Combobox, type ComboboxGroup } from "my-you-eye";

/** As wide as a field that fills its row; 18rem from a smaller button. */
const WIDTH = "max(18rem, var(--radix-popover-trigger-width))";
const TALLEST = "min(26rem, 55dvh)";
/** The search row and the list's padding; the fewest rows worth opening downward for. */
const SEARCH_PX = 52;
const MIN_ROWS_PX = 4 * 36;

interface Props {
  groups: ComboboxGroup[];
  value: string;
  onValueChange: (value: string) => void;
  searchPlaceholder: string;
  align?: "start" | "end";
  /** The button that opens it. */
  children: ReactNode;
}

/** The list's height for the room under its button: it opens downward and scrolls inside, and opens upward only when
 *  fewer than four rows fit below. */
function roomBelow(button: Element): string {
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  const screen = window.visualViewport?.height ?? window.innerHeight;
  const room = screen - button.getBoundingClientRect().bottom - 4 - rem - SEARCH_PX;
  return room < MIN_ROWS_PX ? TALLEST : `${Math.floor(Math.min(room, 26 * rem, 0.55 * screen))}px`;
}

/** A searchable list in groups, opened from any button: one look for every picker. On a touch screen it opens without the
 *  keyboard. */
export function Picker({ groups, value, onValueChange, searchPlaceholder, align, children }: Props) {
  const [height, setHeight] = useState(TALLEST);
  const measure = (e: SyntheticEvent) => setHeight(roomBelow(e.currentTarget));
  const trigger = isValidElement(children)
    ? cloneElement(children as ReactElement<{ onPointerDownCapture?: unknown; onKeyDownCapture?: unknown }>, { onPointerDownCapture: measure, onKeyDownCapture: measure })
    : children;
  return (
    <Combobox
      groups={groups} value={value} onChange={onValueChange} trigger={trigger} align={align} searchPlaceholder={searchPlaceholder} emptyText="No match."
      searchVariant="boxed" searchFocus="fine-pointer" selectedStyle="plain" density="compact" popupWidth={WIDTH} listHeight={height}
    />
  );
}
