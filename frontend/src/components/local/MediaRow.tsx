// Local stand-in until my-you-eye ships MediaRow.
// Upstream: sadigaxund/my-you-eye#58
import type { ReactNode } from "react";
import { AudioLines } from "lucide-react";
import { cn } from "my-you-eye";
import { CoverImage } from "./CoverImage";
import { FOCUS_RING } from "./internal";

export interface MediaRowProps {
  title: string;
  subtitle?: string;
  cover?: string | null;
  fallbackIcon?: ReactNode;
  coverShape?: "square" | "circle";
  /** Leading index/position number. */
  index?: number;
  /** Secondary text at the end of the main area (duration, count...). */
  meta?: ReactNode;
  /** Controls at the end of the row; clicking them never triggers `onSelect`. */
  actions?: ReactNode;
  active?: boolean;
  /** Shows an activity glyph on the cover (current item is playing). */
  playing?: boolean;
  size?: "sm" | "md";
  /** Whole-row click target. Without it the row is static. */
  onSelect?: () => void;
  className?: string;
  /** Tooltip for the main area. */
  hint?: string;
}

const COVER = { sm: "size-9", md: "size-12" } as const;

export function MediaRow({
  title, subtitle, cover, fallbackIcon, coverShape = "square", index, meta, actions, active, playing,
  size = "md", onSelect, className, hint,
}: MediaRowProps) {
  const body = (
    <>
      {index !== undefined && (
        <span className="w-6 shrink-0 text-center text-xs tabular-nums text-muted">{index}</span>
      )}
      <span className={cn("relative shrink-0", COVER[size])}>
        <CoverImage src={cover} shape={coverShape} fallback={fallbackIcon} className="size-full" />
        {playing && (
          <span
            aria-hidden
            className="absolute inset-0 flex items-center justify-center rounded-ui-sm bg-[color-mix(in_oklab,var(--color-bg)_65%,transparent)] text-primary"
          >
            <AudioLines className="size-1/2" />
          </span>
        )}
      </span>
      <span className="flex min-w-0 flex-1 flex-col text-left">
        <span className={cn("truncate text-sm font-medium", active && "text-primary")}>{title}</span>
        {subtitle && <span className="truncate text-xs text-muted">{subtitle}</span>}
      </span>
      {meta != null && <span className="shrink-0 text-xs tabular-nums text-muted">{meta}</span>}
    </>
  );
  const main = "flex min-w-0 flex-1 items-center gap-3 rounded-ui bg-transparent p-1.5 text-fg";
  return (
    <div
      data-active={active || undefined}
      className={cn(
        "flex min-w-0 items-center rounded-ui border border-transparent pr-1 transition-colors",
        onSelect && "hover:bg-surface-hover",
        active && "border-primary bg-[color-mix(in_oklab,var(--color-primary)_12%,transparent)]",
        className,
      )}
    >
      {onSelect ? (
        <button
          type="button"
          title={hint ?? title}
          aria-current={active ? "true" : undefined}
          onClick={onSelect}
          className={cn(main, "cursor-pointer", FOCUS_RING)}
        >
          {body}
        </button>
      ) : (
        <div className={main}>{body}</div>
      )}
      {actions && <div className="flex shrink-0 items-center gap-1">{actions}</div>}
    </div>
  );
}
