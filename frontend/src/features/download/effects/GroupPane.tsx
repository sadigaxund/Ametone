import type { ReactNode } from "react";
import { FormGrid } from "my-you-eye";
import { useEffects, type FxGroup } from "@/stores/downloadEffects";
import { groupHasSettings } from "./pills";
import { ClipWarning } from "./ClipWarning";

const NAMES: Record<FxGroup, string> = { tone: "Tone", enhance: "Enhance", space: "Space", speed: "Speed", output: "Output" };

/** One tab's body: its controls, dimmed while the group is off (the mark on the tab) or Original is on. */
export function GroupPane({ group, children }: { group: FxGroup; children: ReactNode }) {
  const on = useEffects((s) => s.groupOn[group]);
  const original = useEffects((s) => s.original);
  // Off only counts while something is set: with nothing set there is no mark on the tab to turn it back on.
  const has = useEffects((s) => groupHasSettings(s, group));
  const off = (!on && has) || original;
  return (
    <div className="flex min-w-0 flex-col gap-3">
      {!on && has && !original && (
        <p className="m-0 text-xs text-muted">
          {NAMES[group]} is off; its settings are kept. Turn it on with the ring next to the tab name.
        </p>
      )}
      {(group === "tone" || group === "output") && <ClipWarning />}
      <fieldset disabled={off} data-off={off || undefined} className="m-0 min-w-0 border-0 p-0 data-[off]:opacity-30">
        <FormGrid labelWidth="sm">{children}</FormGrid>
      </fieldset>
    </div>
  );
}
