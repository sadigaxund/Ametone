// Local stand-in until my-you-eye's Progress ships a thin size and multi-segment fills.
// Upstream: sadigaxund/my-you-eye#83
import { cn } from "my-you-eye";

export interface ProgressSegment {
  /** 0-100 within this segment. */
  value: number;
  tone: "primary" | "success";
}

interface Props {
  /** Segments share the line equally, left to right. */
  segments: ProgressSegment[];
  "aria-label": string;
  className?: string;
}

const TONE = { primary: "bg-primary", success: "bg-success" } as const;

/** Thin (2px) progress line, built for a container's top edge. */
export function ProgressLine({ segments, className, ...rest }: Props) {
  const total = segments.reduce((n, s) => n + Math.min(100, Math.max(0, s.value)), 0) / segments.length;
  return (
    <div
      role="progressbar"
      aria-label={rest["aria-label"]}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(total)}
      className={cn("flex h-0.5 w-full bg-secondary", className)}
    >
      {segments.map((s, i) => (
        <div key={i} className="h-full min-w-0 flex-1 overflow-hidden">
          <div
            className={cn("h-full transition-[width] duration-[var(--duration-slow)] ease-[var(--ease-standard)]", TONE[s.tone])}
            style={{ width: `${Math.min(100, Math.max(0, s.value))}%` }}
          />
        </div>
      ))}
    </div>
  );
}
