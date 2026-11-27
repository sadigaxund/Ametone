import { Alert, Button } from "my-you-eye";
import { Hammer } from "lucide-react";
import { EffectRows } from "@/features/download/effects/EffectRows";
import { LabeledSwitch } from "@/features/download/effects/LabeledSwitch";
import type { FxDraft } from "./draft";

const TRIM_ON = [{ value: "on", label: "On" }];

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
      <EffectRows
        disabled={fx.original}
        trimOptions={TRIM_ON}
        value={{
          loudness: fx.normalize ? fx.normalizeI : "",
          eq: fx.eqPreset,
          enhance: fx.enhanceMode,
          intensity: fx.enhanceIntensity,
          trim: fx.trimSilence ? "on" : "",
        }}
        onChange={(key, v) => {
          if (key === "loudness") onChange(v ? { normalize: true, normalizeI: v } : { normalize: false });
          else if (key === "eq") onChange({ eqPreset: v });
          else if (key === "enhance") onChange({ enhanceMode: v });
          else if (key === "intensity") onChange({ enhanceIntensity: v });
          else onChange({ trimSilence: v === "on" });
        }}
      />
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
