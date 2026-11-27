// Local stand-in until my-you-eye ships DropdownMenuCheckboxItem / DropdownMenuRadioItem.
// Upstream: sadigaxund/my-you-eye#79
import { Check } from "lucide-react";

/** Fixed-width (size-4, never shrinks) leading column of a checked menu item, so labels align whether or not it is checked (R13). */
export function MenuCheck({ checked }: { checked: boolean }) {
  return (
    <span aria-hidden data-menu-check className="me-2 inline-flex size-4 shrink-0 items-center justify-center">
      {checked && <Check className="size-4" />}
    </span>
  );
}
