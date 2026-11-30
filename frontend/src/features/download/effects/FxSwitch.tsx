import { Switch } from "my-you-eye";
import { FxRow } from "./FxRow";

/** An on/off row of the effects grid: the row label names it, the (i) explains it, the switch has no text of its own. */
export function FxSwitch({ label, hint, checked, onChange }: { label: string; hint: string; checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <FxRow label={label} hint={hint} wide>
      <Switch size="sm" aria-label={label} checked={checked} onCheckedChange={onChange} />
    </FxRow>
  );
}
