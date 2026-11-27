import { useId } from "react";
import { Label, Switch, Tooltip } from "my-you-eye";

interface Props {
  label: string;
  checked: boolean;
  onChange: (on: boolean) => void;
  /** One short fact shown as a tooltip (max ~60 chars). */
  hint?: string;
}

/** Immediate on/off setting: Switch + visible label (+ tooltip). */
export function LabeledSwitch({ label, checked, onChange, hint }: Props) {
  const id = useId();
  const text = <Label htmlFor={id}>{label}</Label>;
  return (
    <div className="flex items-center gap-2">
      <Switch id={id} size="sm" checked={checked} onCheckedChange={onChange} />
      {hint ? <Tooltip content={hint}>{text}</Tooltip> : text}
    </div>
  );
}
