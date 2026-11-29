import type { ReactNode } from "react";
import { FormGrid } from "my-you-eye";
import { useEffects, type FxGroup } from "@/stores/downloadEffects";
import { setGroup } from "./fxActions";
import { groupHasSettings } from "./pills";
import { LabeledSwitch } from "./LabeledSwitch";

const NAMES: Record<FxGroup, string> = { tone: "Tone", enhance: "Enhance", space: "Space", speed: "Speed", output: "Output" };

/** One tab's body: the group switch (keeps values), then its controls (dimmed while off or Original). */
export function GroupPane({ group, children }: { group: FxGroup; children: ReactNode }) {
  const on = useEffects((s) => s.groupOn[group]);
  const original = useEffects((s) => s.original);
  const has = useEffects((s) => groupHasSettings(s, group));
  const off = !on || original;
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <LabeledSwitch
        label={has ? `${NAMES[group]} is ${on ? "on" : "off"}` : `Nothing set in ${NAMES[group]}`}
        hint={has ? "Off keeps your settings but plays without them" : undefined}
        checked={on && has}
        disabled={!has}
        onChange={(v) => setGroup(group, v)}
      />
      <fieldset disabled={off} data-off={off || undefined} className="m-0 min-w-0 border-0 p-0 data-[off]:opacity-30">
        <FormGrid labelWidth="sm">{children}</FormGrid>
      </fieldset>
    </div>
  );
}
