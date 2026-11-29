import { Alert } from "my-you-eye";
import { useEffects } from "@/stores/downloadEffects";
import { clipRisk } from "./clipRisk";

/** Shown while Loudness is off and the boosts likely go past full scale. */
export function ClipWarning() {
  const risk = useEffects(clipRisk);
  if (!risk) return null;
  return (
    <Alert variant="warning" size="sm" title="May distort">
      With Loudness off, these boosts go past full scale. The safety limiter squashes the loudest parts, so the music
      loses punch. Turn Loudness on (Output) to keep it.
    </Alert>
  );
}
