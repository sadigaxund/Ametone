import type { ReactNode } from "react";
import { Tooltip } from "my-you-eye";

const canHover = () => typeof window !== "undefined" && window.matchMedia("(hover: hover)").matches;

/**
 * A Tooltip only where there is hover. On a phone a tap focuses the button, and when a menu it opened closes, focus
 * returns and my-you-eye's Tooltip opens on that focus (noted in .dev/port/my-you-eye-notes.md). The label is still
 * the button's aria-label.
 */
export function HoverTooltip({ content, children }: { content: string; children: ReactNode }) {
  return canHover() ? <Tooltip content={content}>{children}</Tooltip> : <>{children}</>;
}
