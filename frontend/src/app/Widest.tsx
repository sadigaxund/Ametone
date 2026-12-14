import type { ReactNode } from "react";

/** Shows `children` at the width of the widest of `labels`, so a menu's trigger keeps one width whatever is picked.
 *  Upstream: sadigaxund/my-you-eye#168. */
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
