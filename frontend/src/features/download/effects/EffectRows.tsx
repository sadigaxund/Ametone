import { FormField, SegmentedControl, Tooltip } from "my-you-eye";
import { OptionSelect } from "./OptionSelect";
import {
  ENHANCE_HINT, ENHANCE_INTENSITY, ENHANCE_MODES, EQ_PRESETS, LOUDNESS, type Option,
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
const ROW = "sm:col-span-2 sm:grid sm:grid-cols-subgrid sm:items-center";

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
      className="m-0 grid min-w-0 grid-cols-1 gap-x-4 gap-y-3 border-0 p-0 data-[off]:opacity-30 sm:grid-cols-[8rem_minmax(0,1fr)]"
    >
      <FormField label="Loudness" className={ROW}>
        <OptionSelect label="Loudness" value={v.loudness} options={LOUDNESS_OPTS} onChange={(x) => onChange("loudness", x)} />
      </FormField>
      <FormField label="EQ preset" className={ROW}>
        <OptionSelect label="EQ preset" value={v.eq} options={EQ_OPTS} onChange={(x) => onChange("eq", x)} />
      </FormField>
      <FormField label="Enhance" className={ROW}>
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <Tooltip content={ENHANCE_HINT}>
            <span className="min-w-40 flex-1">
              <OptionSelect label="Enhance mode" value={v.enhance} options={ENHANCE_MODES} onChange={(x) => onChange("enhance", x)} />
            </span>
          </Tooltip>
          <SegmentedControl
            size="sm"
            aria-label="Enhance intensity"
            options={ENHANCE_INTENSITY.map((o) => ({ ...o, disabled: v.enhance === "" }))}
            value={v.intensity}
            onValueChange={(x) => onChange("intensity", x)}
          />
        </div>
      </FormField>
      <FormField label="Trim silence" className={ROW}>
        <OptionSelect label="Trim silence" value={v.trim} options={withOff(trimOptions)} onChange={(x) => onChange("trim", x)} />
      </FormField>
    </fieldset>
  );
}
