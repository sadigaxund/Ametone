// Local stand-in until my-you-eye ships MediaCard/MediaGrid.
// Upstream: sadigaxund/my-you-eye#59
import { useId, type CSSProperties, type ReactNode } from "react";
import { Card, cn } from "my-you-eye";
import { CoverImage } from "./CoverImage";
import { FOCUS_RING } from "./internal";

export interface MediaCardProps {
  title: string;
  subtitle?: string;
  cover?: string | null;
  fallbackIcon?: ReactNode;
  shape?: "square" | "circle";
  /** Action over the cover (e.g. Play). Appears on hover/focus, always on touch; never triggers `onSelect`. */
  overlayAction?: ReactNode;
  active?: boolean;
  onSelect?: () => void;
  className?: string;
}

export function MediaCard({
  title, subtitle, cover, fallbackIcon, shape = "square", overlayAction, active, onSelect, className,
}: MediaCardProps) {
  const subId = useId();
  const text = <span className="block truncate text-sm font-medium">{title}</span>;
  return (
    <Card
      role="listitem"
      data-active={active || undefined}
      className={cn(
        "group relative min-w-0 p-2 transition-colors",
        onSelect && "hover:bg-surface-hover",
        active && "border-primary",
        className,
      )}
    >
      <div className="relative">
        <CoverImage src={cover} shape={shape} fallback={fallbackIcon} className="w-full" />
        {overlayAction && (
          <div className="absolute bottom-2 right-2 z-10 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100">
            {overlayAction}
          </div>
        )}
      </div>
      <div className="mt-2 min-w-0">
        {onSelect ? (
          // Stretched button: its ::after covers the whole card so the card is one click target.
          <button
            type="button"
            title={title}
            aria-describedby={subtitle ? subId : undefined}
            onClick={onSelect}
            className={cn(
              "block w-full min-w-0 cursor-pointer rounded-ui-sm bg-transparent text-left text-fg after:absolute after:inset-0 after:rounded-ui after:content-['']",
              FOCUS_RING,
            )}
          >
            {text}
          </button>
        ) : (
          text
        )}
        {subtitle && (
          <span id={subId} className="block truncate text-xs text-muted">
            {subtitle}
          </span>
        )}
      </div>
    </Card>
  );
}

export interface MediaGridProps {
  children?: ReactNode;
  /** Shown instead of the grid when there are no children. */
  empty?: ReactNode;
  /** Minimum card width (CSS length). Default `7.375rem`, `6rem` on small screens. */
  minCardWidth?: string;
  className?: string;
}

export function MediaGrid({ children, empty, minCardWidth, className }: MediaGridProps) {
  const isEmpty = !children || (Array.isArray(children) && children.length === 0);
  if (isEmpty && empty) return <>{empty}</>;
  return (
    <div
      role="list"
      style={minCardWidth ? ({ "--media-grid-min": minCardWidth } as CSSProperties) : undefined}
      className={cn(
        "grid gap-3 [--media-grid-min:6rem] sm:[--media-grid-min:7.375rem]",
        "grid-cols-[repeat(auto-fill,minmax(min(var(--media-grid-min),100%),1fr))]",
        className,
      )}
    >
      {children}
    </div>
  );
}
