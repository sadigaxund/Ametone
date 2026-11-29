import type { ReactNode } from "react";
import { FormGrid } from "my-you-eye";
import { useEffects, type FxGroup } from "@/stores/downloadEffects";

const NAMES: Record<FxGroup, string> = { tone: "Tone", enhance: "Enhance", space: "Space", speed: "Speed", output: "Output" };

/** One tab's body: its controls, dimmed while the group is off (the mark on the tab) or Original is on. */
export function GroupPane({ group, children }: { group: FxGroup; children: ReactNode }) {
  const on = useEffects((s) => s.groupOn[group]);
  const original = useEffects((s) => s.original);
  const off = !on || original;
  return (
    <div className="flex min-w-0 flex-col gap-3">
      {!on && !original && (
        <p className="m-0 text-xs text-muted">
          {NAMES[group]} is off; its settings are kept. Turn it on with the ring next to the tab name.
        </p>
      )}
      <fieldset disabled={off} data-off={off || undefined} className="m-0 min-w-0 border-0 p-0 data-[off]:opacity-30">
        <FormGrid labelWidth="sm">{children}</FormGrid>
      </fieldset>
    </div>
  );
}
