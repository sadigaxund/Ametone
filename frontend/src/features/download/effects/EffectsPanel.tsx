import { Card, CardContent, CardHeader, CardTitle } from "my-you-eye";
import { Sparkles } from "lucide-react";
import { useEffects, type EffectsState } from "@/stores/downloadEffects";
import { onEffectChange, updateSilenceVisualization } from "../preview/controller";
import { MixPanel } from "../mixer/MixPanel";
import { LabeledSwitch } from "./LabeledSwitch";
import { EffectRows, type EffectRowKey } from "./EffectRows";
import { FAST_HINT, SILENCE_THRESHOLDS, TURBO_HINT } from "./options";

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

/** A row pick: "" is Off (flag cleared, last value kept in the store so re-enabling restores it). */
function onRow(key: EffectRowKey, v: string) {
  switch (key) {
    case "loudness": return change(v ? { normalize: true, normalizeI: v } : { normalize: false });
    case "eq": return change(v ? { eqOn: true, eqPreset: v } : { eqOn: false });
    case "enhance": return change({ enhanceMode: v });
    case "intensity": return change({ enhanceIntensity: v });
    case "trim": return trim(v ? { trimSilence: true, silenceThresh: v } : { trimSilence: false });
  }
}

export function EffectsPanel() {
  const fx = useEffects();
  return (
    <Card data-card="effects" className="flex min-w-0 flex-col">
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
      <CardContent className="flex min-w-0 flex-1 flex-col gap-4">
        <EffectRows
          disabled={fx.original}
          trimOptions={SILENCE_THRESHOLDS}
          value={{
            loudness: fx.normalize ? fx.normalizeI : "",
            eq: fx.eqOn ? fx.eqPreset : "",
            enhance: fx.enhanceMode,
            intensity: fx.enhanceIntensity,
            trim: fx.trimSilence ? fx.silenceThresh : "",
          }}
          onChange={onRow}
        />
        <MixPanel />
      </CardContent>
    </Card>
  );
}
