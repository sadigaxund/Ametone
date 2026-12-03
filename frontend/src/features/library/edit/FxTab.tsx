import { useEffect } from "react";
import { Alert, Button } from "my-you-eye";
import { Hammer } from "lucide-react";
import { EffectsPanel } from "@/features/download/effects/EffectsPanel";
import type { EffectsState } from "@/stores/downloadEffects";
import { borrowEffects, returnEffects } from "./fxSwap";

interface Props {
  /** The editor's effect settings (the track's saved set until changed here). */
  draft: EffectsState;
  /** The tab closes: its settings as left, so reopening it shows them again. */
  onLeave: (draft: EffectsState) => void;
  rebuilding: boolean;
  /** The server refused: there is no archived original to rebuild from. */
  noOriginal: boolean;
  onRebuild: () => void;
}

/**
 * Effects pane: Import's effects card (Looks, active effects, Tone · Enhance · Space · Speed · Output) holding this
 * track's effects, and Rebuild, which remakes the file from its archived original with them (the same chain Import
 * saves with). No preview here.
 */
export function FxTab({ draft, onLeave, rebuilding, noOriginal, onRebuild }: Props) {
  useEffect(() => {
    borrowEffects(draft);
    return () => onLeave(returnEffects());
    // Borrow once per opening of the tab; the draft comes back through onLeave.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <EffectsPanel />
      {noOriginal && (
        <Alert variant="warning" title="No archived original">
          This track has no archived original, so it cannot be rebuilt. Tracks added by importing or scanning files have none.
        </Alert>
      )}
      <div className="flex justify-end">
        <Button variant="primary" loading={rebuilding} onClick={onRebuild}>
          <Hammer aria-hidden /> Rebuild File
        </Button>
      </div>
    </div>
  );
}
