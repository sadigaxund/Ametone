import type { ReactNode } from "react";
import { Info } from "lucide-react";
import { Tooltip } from "my-you-eye";

/** A setting's name with an (i) that holds the longer explanation (settings rule D2: one short line in view). */
export function InfoLabel({ children, info }: { children: ReactNode; info: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      {children}
      <Tooltip content={info}>
        <span tabIndex={0} role="img" aria-label={info} className="inline-flex text-muted"><Info aria-hidden className="size-3.5" /></span>
      </Tooltip>
    </span>
  );
}
