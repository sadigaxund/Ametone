import type { ReactNode } from "react";
import { SquareCheck } from "lucide-react";
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuTrigger } from "my-you-eye";

interface Props {
  /** The row's outer element: it takes the right-click and the long press. */
  children: ReactNode;
  /** Starts selecting with this row picked (`pick` of `useRowSelect`). */
  onPick: () => void;
  /** While selecting, a tap toggles rows and the menu stays shut. */
  selecting: boolean;
  /** The list's own actions for this row, after Select. */
  actions?: ReactNode;
}

/**
 * The menu of a row that has no ⋮ (owner 2026-12-10, LIB-49): a right-click or a long press opens it at the pointer,
 * Select first, then the row's own actions as `ContextMenuItem`s.
 */
export function RowContextMenu({ children, onPick, selecting, actions }: Props) {
  return (
    <ContextMenu>
      <ContextMenuTrigger asChild disabled={selecting}>{children}</ContextMenuTrigger>
      <ContextMenuContent>
        <ContextMenuItem onSelect={onPick}><SquareCheck aria-hidden /> Select</ContextMenuItem>
        {actions}
      </ContextMenuContent>
    </ContextMenu>
  );
}
