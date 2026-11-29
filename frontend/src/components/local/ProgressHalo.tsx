// Local stand-in until my-you-eye ships a halo mode for ProgressRing.
// Upstream: sadigaxund/my-you-eye#pending (see .dev/port/my-you-eye-notes.md, ProgressRing row; not filed).
// A thin ring drawn around its child, emptying clockwise from the top as `value` goes 100 -> 0. Takes no layout space.
import type { ReactNode } from "react";

export function ProgressHalo({ value, children }: { value: number | null; children: ReactNode }) {
  const v = value == null ? null : Math.max(0, Math.min(100, value));
  return (
    <span className="relative inline-flex">
      {children}
      {v != null && (
        <svg aria-hidden viewBox="0 0 36 36" className="pointer-events-none absolute -inset-1 size-[calc(100%+0.5rem)] -rotate-90">
          <circle cx="18" cy="18" r="16.5" fill="none" strokeWidth="1.5" className="stroke-border" />
          <circle
            cx="18" cy="18" r="16.5" fill="none" strokeWidth="1.5" strokeLinecap="round" pathLength={100}
            strokeDasharray={`${v} 100`} className="stroke-primary transition-[stroke-dasharray] duration-[var(--duration-slow)]"
          />
        </svg>
      )}
    </span>
  );
}
