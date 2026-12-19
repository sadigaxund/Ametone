// Local stand-in until my-you-eye ships ChoiceCard.
// Upstream: sadigaxund/my-you-eye#189

// The library's card draws the picked border inside the grey one and its tint over the text and the picture.

// A card that is one big button: a leading slot, a title with an optional badge, a description and a footer pinned to the
// bottom. The selected one has the accent border and tint.
import type { ReactNode } from "react";
import { cn } from "my-you-eye";

export interface ChoiceCardProps {
  title: ReactNode;
  /** Beside the title: a Badge. */
  badge?: ReactNode;
  description?: ReactNode;
  /** Before the title: an icon or a round play mark. */
  leading?: ReactNode;
  /** Pinned to the bottom of the card. */
  footer?: ReactNode;
  /** Above everything, edge to edge: a picture or a small preview. */
  media?: ReactNode;
  selected?: boolean;
  onSelect?: () => void;
  "aria-label"?: string;
  className?: string;
}

export function ChoiceCard({ title, badge, description, leading, footer, media, selected, onSelect, className, ...rest }: ChoiceCardProps) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={rest["aria-label"]}
      onClick={onSelect}
      className={cn(
        "flex min-w-0 flex-col gap-2 rounded-ui-lg border bg-surface p-3.5 text-start text-fg transition-colors",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        selected ? "border-primary bg-primary-soft" : "border-border hover:bg-surface-hover",
        className,
      )}
    >
      {media && <span className="-mx-3.5 -mt-3.5 mb-1 block overflow-hidden rounded-t-ui-lg">{media}</span>}
      <span className="flex min-w-0 items-center gap-3">
        {leading}
        <span className="flex min-w-0 items-center gap-2">
          <span className="truncate font-semibold">{title}</span>
          {badge}
        </span>
      </span>
      {description && <span className="text-sm text-muted">{description}</span>}
      {footer && <span className="mt-auto block w-full">{footer}</span>}
    </button>
  );
}
