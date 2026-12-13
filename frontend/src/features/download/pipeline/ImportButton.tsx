import { Check } from "lucide-react";
import { Button } from "my-you-eye";
import { useMediaQuery } from "@/util/useMediaQuery";
import { useSource } from "@/stores/downloadSource";
import { useSaveStatus } from "./SaveStatus";

/**
 * Save: Import's main button (owner 2026-12-14: Save from the start, the same word as when a track is edited; the tab
 * stays Import). On a phone the bar has no room for a status line, so the button says it (owner 2026-12-10): "Save", the
 * percentage while saving (the bar's top edge fills meanwhile), "Saved ✓" or "Failed" for 4 s. Every label sits in
 * the same grid cell and only one is visible, so the button is always as wide as the widest and never changes size;
 * the labels are short enough never to be cut.
 */
export function ImportButton({ className, saving, onClick }: { className: string; saving: boolean; onClick: () => void }) {
  const phone = useMediaQuery("(max-width: 47.99rem)");
  const { state, pct } = useSaveStatus();
  // The file is still on its way up (IMP-66): greyed with the upload's percentage until the server has it.
  const up = useSource((s) => s.uploadPct);
  // A pasted link still being looked up (IMP-70).
  const lookingUp = useSource((s) => s.busy && s.loaded && !s.sourceId && !s.url);
  if (up !== null) {
    return <Button type="button" size="sm" className={className} disabled aria-live="polite"><span className="tabular-nums">{up}%</span></Button>;
  }
  // On a phone, where the bar has no status line, the lookup is a spinner (owner 2026-12-12).
  if (phone && lookingUp) {
    return <Button type="button" size="sm" className={className} loading aria-label="Looking up the link"><Check aria-hidden /> Save</Button>;
  }
  if (!phone) {
    return <Button type="button" size="sm" className={className} loading={saving} onClick={onClick}><Check aria-hidden /> Save</Button>;
  }
  const shown = state === "working" || saving ? "working" : state;
  const labels = [
    { key: "idle", body: <><Check aria-hidden /> Save</> },
    { key: "working", body: shown === "working" ? `${pct}%` : "100%" },
    { key: "saved", body: "Saved ✓" },
    { key: "failed", body: "Failed" },
  ];
  return (
    <Button
      type="button" size="sm" variant={shown === "failed" ? "danger" : "primary"} className={className}
      disabled={saving} aria-live="polite" onClick={onClick}
    >
      <span className="grid">
        {labels.map((l) => (
          <span key={l.key} aria-hidden={l.key !== shown} className={`col-start-1 row-start-1 flex items-center justify-center gap-inline tabular-nums ${l.key === shown ? "" : "invisible"}`}>
            {l.body}
          </span>
        ))}
      </span>
    </Button>
  );
}
