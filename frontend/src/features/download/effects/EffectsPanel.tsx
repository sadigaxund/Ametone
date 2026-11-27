import { Checkbox, Card, CardContent, CardHeader, CardTitle, FormField, Tooltip } from "my-you-eye";
import { Sparkles } from "lucide-react";
import { useEffects, type EffectsState } from "@/stores/downloadEffects";
import { onEffectChange, updateSilenceVisualization } from "../preview/controller";
import { MixPanel } from "../mixer/MixPanel";
import { LabeledSwitch } from "./LabeledSwitch";
import { OptionSelect } from "./OptionSelect";
import {
  ENHANCE_HINT, ENHANCE_INTENSITY, ENHANCE_MODES, EQ_PRESETS, FAST_HINT, LOUDNESS, SILENCE_THRESHOLDS, TURBO_HINT,
} from "./options";

/** Set a control, then re-render the preview when playback is live (onEffectChange). */
function change(p: Partial<EffectsState>) {
  useEffects.getState().patch(p);
  onEffectChange();
}

function setOriginal(on: boolean) {
  // Original clears every effect (and Trim Silence, without refreshing the overlays).
  useEffects.getState().patch(
    on ? { original: true, normalize: false, eqOn: false, enhanceMode: "", trimSilence: false } : { original: false },
  );
  onEffectChange();
}

function trim(p: Partial<EffectsState>) {
  useEffects.getState().patch(p);
  void updateSilenceVisualization();
}

export function EffectsPanel() {
  const fx = useEffects();
  return (
    <Card className="min-w-0">
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <CardTitle className="flex items-center gap-2">
          <Sparkles aria-hidden className="size-4" />
          Audio effects
        </CardTitle>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <LabeledSwitch
            label="Fast preview" hint={FAST_HINT} checked={fx.fastPreview}
            onChange={(on) => {
              fx.setFastPreview(on);
              onEffectChange(); // quality changed: the current render no longer matches
            }}
          />
          <LabeledSwitch label="Turbo" hint={TURBO_HINT} checked={fx.turbo} onChange={fx.setTurbo} />
          <LabeledSwitch label="Original" checked={fx.original} onChange={setOriginal} />
        </div>
      </CardHeader>
      <CardContent className="flex min-w-0 flex-col gap-4">
        <fieldset disabled={fx.original} className="grid min-w-0 grid-cols-1 gap-3 data-[off]:opacity-30 sm:grid-cols-2" data-off={fx.original || undefined}>
          <FormField label="Loudness normalization">
            <div className="flex min-w-0 items-center gap-2">
              <Checkbox size="sm" aria-label="Enable loudness normalization" checked={fx.normalize} onCheckedChange={(c) => change({ normalize: c === true })} />
              <OptionSelect label="Loudness target" value={fx.normalizeI} options={LOUDNESS} onChange={(v) => change({ normalizeI: v })} />
            </div>
          </FormField>
          <FormField label="EQ preset">
            <div className="flex min-w-0 items-center gap-2">
              <Checkbox size="sm" aria-label="Enable EQ" checked={fx.eqOn} onCheckedChange={(c) => change({ eqOn: c === true })} />
              <OptionSelect label="EQ preset" value={fx.eqPreset} options={EQ_PRESETS} onChange={(v) => change({ eqPreset: v })} />
            </div>
          </FormField>
          <FormField label="Enhance">
            <div className="flex min-w-0 items-center gap-2">
              <Tooltip content={ENHANCE_HINT}>
                <span className="min-w-0 flex-1">
                  <OptionSelect label="Enhance mode" value={fx.enhanceMode} options={ENHANCE_MODES} onChange={(v) => change({ enhanceMode: v })} />
                </span>
              </Tooltip>
              <span className="w-24 min-w-0 shrink-0">
                <OptionSelect label="Enhance intensity" value={fx.enhanceIntensity} options={ENHANCE_INTENSITY} onChange={(v) => change({ enhanceIntensity: v })} />
              </span>
            </div>
          </FormField>
          <FormField label="Trim silence">
            <div className="flex min-w-0 items-center gap-2">
              <Checkbox size="sm" aria-label="Trim silence on export" checked={fx.trimSilence} onCheckedChange={(c) => trim({ trimSilence: c === true })} />
              <OptionSelect label="Silence threshold" value={fx.silenceThresh} options={SILENCE_THRESHOLDS} onChange={(v) => trim({ silenceThresh: v })} />
            </div>
          </FormField>
        </fieldset>
        <MixPanel />
      </CardContent>
    </Card>
  );
}
