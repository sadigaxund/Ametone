import { Minus, Plus } from "lucide-react";
import { Button } from "my-you-eye";
import { LIMITS, stepPref, useStudyPrefs } from "./prefs";

/** A name, and its number between a minus and a plus. */
export function StepRow({ k, label, show }: { k: keyof typeof LIMITS; label: string; show: (n: number) => string }) {
  const n = useStudyPrefs((s) => s[k]);
  const [min, max] = LIMITS[k];
  return (
    <div className="flex min-h-10 items-center justify-between gap-4 text-sm">
      <span>{label}</span>
      <span className="flex items-center gap-1">
        <Button type="button" variant="ghost-soft" shape="round" size="icon-sm" aria-label={`Less ${label}`} disabled={n <= min} onClick={() => stepPref(k, -1)}><Minus aria-hidden /></Button>
        <output className="w-20 text-center font-semibold tabular-nums">{show(n)}</output>
        <Button type="button" variant="ghost-soft" shape="round" size="icon-sm" aria-label={`More ${label}`} disabled={n >= max} onClick={() => stepPref(k, 1)}><Plus aria-hidden /></Button>
      </span>
    </div>
  );
}
