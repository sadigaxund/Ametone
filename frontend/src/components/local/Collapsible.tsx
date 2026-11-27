// Local stand-in until my-you-eye ships Collapsible.
// Upstream: sadigaxund/my-you-eye#61
import { useId, useState, type ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { Button, cn } from "my-you-eye";

export interface CollapsibleProps {
  /** Header content (the whole header is the toggle button). */
  title: ReactNode;
  children: ReactNode;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  disabled?: boolean;
  className?: string;
}

export function Collapsible({
  title, children, open: openProp, defaultOpen = false, onOpenChange, disabled, className,
}: CollapsibleProps) {
  const [inner, setInner] = useState(defaultOpen);
  const open = openProp ?? inner;
  const uid = useId();
  const toggle = () => {
    if (openProp === undefined) setInner(!open);
    onOpenChange?.(!open);
  };
  return (
    <div className={cn("min-w-0", className)}>
      <Button
        id={`${uid}-h`}
        type="button"
        variant="ghost"
        size="sm"
        disabled={disabled}
        aria-expanded={open}
        aria-controls={`${uid}-r`}
        onClick={toggle}
        className="w-full min-w-0 justify-start"
      >
        <ChevronRight
          aria-hidden
          className={cn("size-4 shrink-0 transition-transform duration-[var(--duration-normal)]", open && "rotate-90")}
        />
        <span className="min-w-0 truncate">{title}</span>
      </Button>
      {/* Kept mounted so form state survives; `inert` removes closed content from tab order and the a11y tree. */}
      <div
        id={`${uid}-r`}
        role="region"
        aria-labelledby={`${uid}-h`}
        data-open={open}
        inert={!open}
        className="local-collapsible"
      >
        <div className="min-h-0 overflow-hidden">{children}</div>
      </div>
    </div>
  );
}
