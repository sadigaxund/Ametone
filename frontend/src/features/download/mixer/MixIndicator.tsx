import { Check, TriangleAlert } from "lucide-react";
import { Tooltip } from "my-you-eye";
import type { MixRender } from "@/stores/mixStatus";

const R = 6;
const C = 2 * Math.PI * R;

/** A ring that fills with `pct` (0-100); `pct` 0 is the hollow "queued" ring. Upstream: sadigaxund/my-you-eye#90 */
function Ring({ pct, className }: { pct: number; className: string }) {
  return (
    <svg viewBox="0 0 16 16" className="size-4" aria-hidden>
      <circle cx="8" cy="8" r={R} fill="none" strokeWidth="2.5" className="stroke-muted/70" />
      {pct > 0 && (
        <circle
          cx="8" cy="8" r={R} fill="none" strokeWidth="2.5" strokeLinecap="butt" className={className}
          strokeDasharray={`${(C * Math.min(100, pct)) / 100} ${C}`} transform="rotate(-90 8 8)"
        />
      )}
    </svg>
  );
}

/** The single trailing status icon of a mix row (R8): check = ready, filling ring = rendering, hollow ring = queued. */
export function MixIndicator({ state, audible }: { state: MixRender | undefined; audible: boolean }) {
  const status = state?.status ?? "idle";
  const pct = Math.floor(state?.percent ?? 0);
  let tip: string;
  let state_: string;
  let icon: React.ReactNode;
  if (status === "done") {
    tip = "Ready: switching to it is instant";
    state_ = "done";
    icon = <Check aria-hidden className="size-4 text-success" />;
  } else if (status === "rendering") {
    tip = audible ? `Rendering the mix you hear: ${pct}%` : `Rendering in the background: ${pct}%`;
    state_ = audible ? "rendering-audible" : "rendering";
    icon = <Ring pct={Math.max(pct, 3)} className={audible ? "stroke-primary" : "stroke-muted"} />;
  } else if (status === "error") {
    tip = "Render failed";
    state_ = "error";
    icon = <TriangleAlert aria-hidden className="size-4 text-danger" />;
  } else {
    tip = status === "queued" ? "Queued, waiting for a free slot" : status === "preparing" ? "Preparing the source" : "Not rendered yet";
    state_ = status === "queued" ? "queued" : "waiting";
    icon = <Ring pct={0} className="" />;
  }
  return (
    <Tooltip content={tip}>
      <span role="img" aria-label={tip} data-indicator={state_} className="inline-flex size-5 shrink-0 items-center justify-center">
        {icon}
      </span>
    </Tooltip>
  );
}
