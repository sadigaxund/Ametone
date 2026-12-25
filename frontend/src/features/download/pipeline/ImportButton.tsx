import { useEffect, useState } from "react";
import { Check, RotateCcw } from "lucide-react";
import { Button } from "my-you-eye";
import { useSource } from "@/stores/downloadSource";
import { usePipeline } from "@/stores/pipelineStore";

const SHOWN_MS = 4000;

/** What the last Save came to: "saved" shows for 4 s, "failed" until the next press. */
function useOutcome(): "saved" | "failed" | null {
  const saved = usePipeline((s) => !s.failed && (s.success || (s.process === "done" && s.pct >= 100)));
  const failed = usePipeline((s) => s.failed);
  const [gone, setGone] = useState(false);
  const [prev, setPrev] = useState(saved);
  if (prev !== saved) {
    setPrev(saved);
    setGone(false);
  }
  useEffect(() => {
    if (!saved) return;
    const t = setTimeout(() => setGone(true), SHOWN_MS);
    return () => clearTimeout(t);
  }, [saved]);
  return failed ? "failed" : saved && !gone ? "saved" : null;
}

/** Import's Save: it says Save until it is pressed, then fills with "Saving 44%", then "Saved" or "Try Again". All its
 *  labels share one grid cell, so its width never changes. */
export function ImportButton({ className, saving, onClick }: { className: string; saving: boolean; onClick: () => void }) {
  const pct = Math.round(usePipeline((s) => s.savePct));
  const outcome = useOutcome();
  const up = useSource((s) => s.uploadPct); // the picked file is still going up (IMP-66)
  const lookingUp = useSource((s) => s.busy && s.loaded && !s.sourceId && !s.url); // a pasted link (IMP-70)
  const shown = up !== null ? "up" : saving ? "saving" : outcome ?? "idle";
  const labels = [
    { key: "idle", body: <><Check aria-hidden /> Save</> },
    { key: "up", body: `Uploading ${up ?? 100}%` },
    { key: "saving", body: `Saving ${shown === "saving" ? pct : 100}%` },
    { key: "saved", body: <><Check aria-hidden /> Saved</> },
    { key: "failed", body: <><RotateCcw aria-hidden /> Try Again</> },
  ];
  return (
    <Button
      type="button" size="sm" variant="primary" className={`relative overflow-hidden ${className}`} data-save data-state={shown}
      disabled={up !== null || lookingUp} aria-disabled={saving || undefined} aria-live="polite" onClick={() => { if (!saving) onClick(); }}
    >
      {saving && <span aria-hidden className="save-rest" style={{ left: `${pct}%` }} />}
      <span className="relative grid">
        {labels.map((l) => (
          <span key={l.key} aria-hidden={l.key !== shown} className={`col-start-1 row-start-1 flex items-center justify-center gap-inline tabular-nums ${l.key === shown ? "" : "invisible"}`}>
            {l.body}
          </span>
        ))}
      </span>
    </Button>
  );
}
