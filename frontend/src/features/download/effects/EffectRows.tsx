import { FormField, FormGrid, SegmentedControl } from "my-you-eye";
import { OptionSelect } from "./OptionSelect";
import {
  ENHANCE_INTENSITY, ENHANCE_MODES, EQ_PRESETS, LOUDNESS, type Option,
} from "./options";

/** One string per row; "" means Off. Shared by the Download panel and the library Effects tab. */
export interface EffectRowsValue {
  loudness: string;
  eq: string;
  enhance: string;
  intensity: string;
  trim: string;
}
export type EffectRowKey = keyof EffectRowsValue;

const OFF: Option = { value: "", label: "Off" };
const withOff = (o: Option[]) => [OFF, ...o];
const LOUDNESS_OPTS = withOff(LOUDNESS);
const EQ_OPTS = withOff(EQ_PRESETS);

interface Props {
  value: EffectRowsValue;
  onChange: (key: EffectRowKey, value: string) => void;
  /** Choices for the Trim silence row (Off is added). */
  trimOptions: Option[];
  disabled?: boolean;
}

/** The four effect rows on one two-column grid: label column, control column. Off is the first option of each. */
export function EffectRows({ value: v, onChange, trimOptions, disabled }: Props) {
  return (
    <fieldset
      disabled={disabled}
      data-off={disabled || undefined}
      className="m-0 min-w-0 border-0 p-0 data-[off]:opacity-30"
    >
      <FormGrid labelWidth="sm">
      <FormField label="Loudness" layout="inline">
        <OptionSelect label="Loudness" value={v.loudness} options={LOUDNESS_OPTS} onChange={(x) => onChange("loudness", x)} />
      </FormField>
      <FormField label="EQ Preset" layout="inline">
        <OptionSelect label="EQ Preset" value={v.eq} options={EQ_OPTS} onChange={(x) => onChange("eq", x)} />
      </FormField>
      <FormField label="Enhance" layout="inline">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="min-w-40 flex-1">
            <OptionSelect label="Enhance Mode" value={v.enhance} options={ENHANCE_MODES} onChange={(x) => onChange("enhance", x)} />
          </span>
          <SegmentedControl
            size="sm"
            aria-label="Enhance intensity"
            options={ENHANCE_INTENSITY.map((o) => ({ ...o, disabled: v.enhance === "" }))}
            value={v.intensity}
            onValueChange={(x) => onChange("intensity", x)}
          />
        </div>
      </FormField>
      <FormField label="Trim Silence" layout="inline">
        <OptionSelect label="Trim Silence" value={v.trim} options={withOff(trimOptions)} onChange={(x) => onChange("trim", x)} />
      </FormField>
      </FormGrid>
    </fieldset>
  );
}
