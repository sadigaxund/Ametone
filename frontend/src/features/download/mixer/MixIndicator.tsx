import { Check, TriangleAlert } from "lucide-react";
import { ProgressRing, Tooltip } from "my-you-eye";
import type { MixRender } from "@/stores/mixStatus";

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
    icon = <ProgressRing size="xs" value={Math.max(pct, 3)} variant={audible ? "default" : "muted"} />;
  } else if (status === "error") {
    tip = "Render failed";
    state_ = "error";
    icon = <TriangleAlert aria-hidden className="size-4 text-danger" />;
  } else {
    tip = status === "queued" ? "Queued, waiting for a free slot" : status === "preparing" ? "Preparing the source" : "Not rendered yet";
    state_ = status === "queued" ? "queued" : "waiting";
    icon = <ProgressRing size="xs" value={0} variant="muted" />;
  }
  return (
    <Tooltip content={tip}>
      <span role="img" aria-label={tip} data-indicator={state_} className="inline-flex size-5 shrink-0 items-center justify-center">
        {icon}
      </span>
    </Tooltip>
  );
}
