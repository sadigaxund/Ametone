import type { ReactNode } from "react";
import { Combobox, type ComboboxGroup } from "my-you-eye";

/** As wide as a field that fills its row; 18rem from a smaller button. */
const WIDTH = "max(18rem, var(--radix-popover-trigger-width))";
const TALLEST = "min(26rem, 55dvh)";

interface Props {
  groups: ComboboxGroup[];
  value: string;
  onValueChange: (value: string) => void;
  searchPlaceholder: string;
  align?: "start" | "end";
  /** The button that opens it. */
  children: ReactNode;
}

/** A searchable list in groups, opened from any button: one look for every picker. On a touch screen it opens without the
 *  keyboard. */
export function Picker({ groups, value, onValueChange, searchPlaceholder, align, children }: Props) {
  return (
    <Combobox
      groups={groups} value={value} onChange={onValueChange} trigger={children} align={align} searchPlaceholder={searchPlaceholder} emptyText="No match."
      searchVariant="boxed" searchFocus="fine-pointer" selectedStyle="plain" density="compact" popupWidth={WIDTH} listHeight={TALLEST}
    />
  );
}
