import type { ReactNode } from "react";

/**
 * Shows `children` at the width of the widest of `labels`: every label sits invisible in the same grid cell, so a
 * menu's trigger keeps one width whatever is picked, with no gap that looks off-centre (owner, 2026-12-06).
 * Workaround for a library gap: my-you-eye's Select has no "as wide as its longest option". Upstream: sadigaxund/my-you-eye#168.
 */
export function Widest({ labels, children }: { labels: readonly string[]; children: ReactNode }) {
  return (
    <span className="grid min-w-0 text-left">
      {labels.map((l, i) => (
        <span key={i} aria-hidden className="invisible col-start-1 row-start-1 truncate">{l}</span>
      ))}
      <span className="col-start-1 row-start-1 min-w-0 truncate">{children}</span>
    </span>
  );
}
