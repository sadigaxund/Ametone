import { useId } from "react";
import { Label, Switch, Tooltip } from "my-you-eye";

interface Props {
  label: string;
  checked: boolean;
  onChange: (on: boolean) => void;
  /** One short fact shown as a tooltip (max ~60 chars). */
  hint?: string;
  disabled?: boolean;
}

/** Immediate on/off setting: Switch + visible label (+ tooltip). */
export function LabeledSwitch({ label, checked, onChange, hint, disabled }: Props) {
  const id = useId();
  const text = <Label htmlFor={id}>{label}</Label>;
  return (
    <div className="flex items-center gap-2">
      <Switch id={id} size="sm" checked={checked} disabled={disabled} onCheckedChange={onChange} />
      {hint ? <Tooltip content={hint}>{text}</Tooltip> : text}
    </div>
  );
}
