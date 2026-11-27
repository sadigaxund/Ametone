import { Alert, Button, Checkbox, FormField, Label } from "my-you-eye";
import { Hammer } from "lucide-react";
import { ENHANCE_INTENSITY, ENHANCE_MODES, EQ_PRESETS, LOUDNESS } from "@/features/download/effects/options";
import { LabeledSwitch } from "@/features/download/effects/LabeledSwitch";
import { OptionSelect } from "@/features/download/effects/OptionSelect";
import type { FxDraft } from "./draft";

const EQ_WITH_NONE = [{ value: "", label: "None" }, ...EQ_PRESETS];

interface Props {
  fx: FxDraft;
  onChange: (p: Partial<FxDraft>) => void;
  rebuilding: boolean;
  /** The server refused: there is no archived original to rebuild from. */
  noOriginal: boolean;
  onRebuild: () => void;
}

/** Effects pane: rebuild the file from its archived original with a new effect set. */
export function FxTab({ fx, onChange, rebuilding, noOriginal, onRebuild }: Props) {
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <fieldset disabled={fx.original} className="grid min-w-0 grid-cols-1 gap-3 border-0 p-0 data-[off]:opacity-40 sm:grid-cols-2" data-off={fx.original || undefined}>
        <FormField label="EQ preset">
          <OptionSelect label="EQ preset" value={fx.eqPreset} options={EQ_WITH_NONE} onChange={(eqPreset) => onChange({ eqPreset })} />
        </FormField>
        <FormField label="Enhance">
          <OptionSelect label="Enhance mode" value={fx.enhanceMode} options={ENHANCE_MODES} onChange={(enhanceMode) => onChange({ enhanceMode })} />
        </FormField>
        <FormField label="Intensity">
          <OptionSelect label="Enhance intensity" value={fx.enhanceIntensity} options={ENHANCE_INTENSITY} onChange={(enhanceIntensity) => onChange({ enhanceIntensity })} />
        </FormField>
        <FormField label="Loudness">
          <OptionSelect label="Loudness target" value={fx.normalizeI} options={LOUDNESS} onChange={(normalizeI) => onChange({ normalizeI })} />
        </FormField>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 sm:col-span-2">
          <span className="flex items-center gap-2">
            <Checkbox id="fx-normalize" size="sm" checked={fx.normalize} onCheckedChange={(c) => onChange({ normalize: c === true })} />
            <Label htmlFor="fx-normalize">Normalize</Label>
          </span>
          <span className="flex items-center gap-2">
            <Checkbox id="fx-trim" size="sm" checked={fx.trimSilence} onCheckedChange={(c) => onChange({ trimSilence: c === true })} />
            <Label htmlFor="fx-trim">Trim silence</Label>
          </span>
        </div>
      </fieldset>
      <LabeledSwitch
        label="Original" checked={fx.original} onChange={(original) => onChange({ original })}
        hint="Rebuild without any effect: the archived original, re-tagged."
      />
      {noOriginal && (
        <Alert variant="warning" title="No archived original">
          This track has no archived original, so it cannot be rebuilt. Tracks added by importing or scanning files have none.
        </Alert>
      )}
      <div className="flex justify-end">
        <Button variant="primary" loading={rebuilding} onClick={onRebuild}>
          <Hammer aria-hidden /> Rebuild file with these effects
        </Button>
      </div>
    </div>
  );
}
