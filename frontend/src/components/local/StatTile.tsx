// Local stand-in until my-you-eye ships StatTile.
// Upstream: sadigaxund/my-you-eye#142, #143
// (#142: neutral detail line on StatCard; #143: footer slot aligned across a StatGrid row.)
// Same rows as StatCard at align="start": label with the icon at the end, value, then a change badge or a plain
// detail, and an optional footer pinned to the card's bottom, so a row of tiles shares its lines and its footers.
import type { ReactNode } from "react";
import { Badge, Card, CardContent, cn } from "my-you-eye";

export interface StatTileChange {
  /** Already formatted, without the sign: "3 h 41 m", "61". */
  value: string;
  direction: "up" | "down" | "flat";
  /** Muted words after the badge: "vs last month". */
  label?: string;
}

export interface StatTileProps {
  label: string;
  value: ReactNode;
  icon?: ReactNode;
  /** A change, shown as a soft badge (up: success, down and flat: neutral). Wins over `detail`. */
  change?: StatTileChange | null;
  /** A plain third line ("Best: <b>31 days</b>"); `<b>` reads in the foreground colour. */
  detail?: ReactNode;
  /** Pinned to the bottom: a bar or meter. */
  footer?: ReactNode;
  className?: string;
}

const GLYPH = { up: "↑", down: "↓", flat: "→" } as const;

export function StatTile({ label, value, icon, change, detail, footer, className }: StatTileProps) {
  return (
    <Card className={cn("min-w-0", className)}>
      <CardContent size="md" className="flex h-full min-w-0 flex-col gap-tight">
        <div className="flex min-w-0 items-start justify-between gap-tight">
          <p className="m-0 truncate text-sm text-muted">{label}</p>
          {icon && <span className="flex shrink-0 text-muted [&_svg]:size-4">{icon}</span>}
        </div>
        <p className="m-0 truncate text-2xl font-bold tabular-nums">{value}</p>
        {change ? (
          <p className="m-0 flex min-w-0 items-center gap-tight text-sm">
            {/* The badge keeps its size (one line); the words after it truncate on a narrow card. */}
            <span className="flex shrink-0 whitespace-nowrap">
              <Badge variant={change.direction === "up" ? "success" : "neutral"} tone="soft">{GLYPH[change.direction]} {change.value}</Badge>
            </span>
            {change.label && <span className="truncate text-muted">{change.label}</span>}
          </p>
        ) : detail != null ? (
          <p className="m-0 truncate text-sm text-muted [&_b]:font-semibold [&_b]:text-fg">{detail}</p>
        ) : null}
        {footer && <div className="mt-auto pt-2.5">{footer}</div>}
      </CardContent>
    </Card>
  );
}

/** A thin proportional bar for a tile's footer: one share, or several parts. */
// Replaced by my-you-eye Meter (my-you-eye#138) in the StatCard footer (#143).
export function TileBar({ parts, title }: { parts: { value: number; className: string }[]; title?: string }) {
  return (
    <span className="flex h-1.5 gap-0.5 overflow-hidden rounded-full bg-secondary" title={title}>
      {parts.map((p, i) => <i key={i} className={`block h-full rounded-full ${p.className}`} style={{ width: `${Math.max(0, Math.min(1, p.value)) * 100}%` }} />)}
    </span>
  );
}
