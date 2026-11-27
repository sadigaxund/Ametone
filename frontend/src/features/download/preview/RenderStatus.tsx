import { Loader2 } from "lucide-react";
import { usePreview } from "@/stores/previewStore";

/** "Rendering preview N%" next to the play button while the server renders a mix (R6). */
export function RenderStatus() {
  const label = usePreview((s) => s.renderLabel);
  const rendering = usePreview((s) => s.rendering);
  return (
    <p
      role="status"
      aria-live="polite"
      data-testid="render-status"
      hidden={!rendering}
      className="flex min-w-0 items-center gap-1.5 text-sm text-muted"
    >
      <Loader2 className="size-3.5 shrink-0 animate-spin" aria-hidden />
      <span className="truncate tabular-nums">{label}</span>
    </p>
  );
}
