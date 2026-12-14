import type { SyntheticEvent } from "react";

/** Wrap a row's own buttons (⋮ menu, handle) so their clicks, and their menus' clicks, never reach the row. */
export const stopRow = (e: SyntheticEvent) => e.stopPropagation();
