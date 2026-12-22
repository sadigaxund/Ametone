import { Check } from "lucide-react";

/** An Add To entry that already holds the track: a tick at the row's end, its note as the name screen readers hear. */
export function HeldMark({ note }: { note: string }) {
  return <Check role="img" aria-label={note} className="ml-auto size-4 shrink-0 text-primary" />;
}
