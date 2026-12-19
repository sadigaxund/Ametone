import type { CSSProperties } from "react";
import { ChoiceCard, ScrollArea } from "my-you-eye";
import { setBackdrop, type Look } from "@/features/backdrop/prefs";
import { useImageUrl } from "@/features/backdrop/deviceImage";

/** A still sketch of each look, in theme colours (the real one moves behind the page). */
const P = (pct: number) => `color-mix(in oklab, var(--color-primary) ${pct}%, transparent)`;
export const SKETCH: Record<Look, CSSProperties> = {
  fog: { background: `radial-gradient(60% 70% at 25% 60%, ${P(45)}, transparent 70%), radial-gradient(50% 60% at 80% 25%, ${P(25)}, transparent 70%), var(--color-bg)` },
  fireflies: { background: `radial-gradient(circle at 25% 40%, ${P(60)} 0 6%, transparent 18%), radial-gradient(circle at 70% 65%, ${P(45)} 0 5%, transparent 16%), radial-gradient(circle at 60% 22%, ${P(35)} 0 4%, transparent 12%), var(--color-bg)` },
  aurora: { background: `linear-gradient(172deg, transparent 30%, ${P(45)} 38%, transparent 46%), linear-gradient(176deg, transparent 50%, ${P(22)} 56%, transparent 63%), var(--color-bg)` },
  motes: { background: `radial-gradient(circle at 18% 30%, color-mix(in oklab, var(--color-fg) 55%, transparent) 0 1.5px, transparent 2px), radial-gradient(circle at 34% 70%, color-mix(in oklab, var(--color-fg) 40%, transparent) 0 1.5px, transparent 2px), radial-gradient(circle at 52% 22%, color-mix(in oklab, var(--color-fg) 70%, transparent) 0 1.5px, transparent 2px), radial-gradient(circle at 61% 55%, color-mix(in oklab, var(--color-fg) 80%, transparent) 0 1.5px, transparent 2px), radial-gradient(circle at 70% 80%, color-mix(in oklab, var(--color-fg) 45%, transparent) 0 1.5px, transparent 2px), radial-gradient(circle at 84% 35%, color-mix(in oklab, var(--color-fg) 50%, transparent) 0 1.5px, transparent 2px), radial-gradient(circle at 44% 48%, color-mix(in oklab, var(--color-fg) 75%, transparent) 0 1.5px, transparent 2px), radial-gradient(circle at 90% 68%, color-mix(in oklab, var(--color-fg) 35%, transparent) 0 1.5px, transparent 2px), radial-gradient(circle at 8% 62%, color-mix(in oklab, var(--color-fg) 40%, transparent) 0 1.5px, transparent 2px), linear-gradient(115deg, transparent 35%, ${P(22)} 50%, transparent 65%), var(--color-bg)` },
  waves: { background: `repeating-linear-gradient(176deg, transparent 0 9px, ${P(30)} 9px 10px), var(--color-bg)` },
  bars: { background: `linear-gradient(to top, ${P(50)} 0 100%) 6% 100% / 9% 38% no-repeat, linear-gradient(to top, ${P(50)} 0 100%) 19% 100% / 9% 62% no-repeat, linear-gradient(to top, ${P(45)} 0 100%) 32% 100% / 9% 48% no-repeat, linear-gradient(to top, ${P(40)} 0 100%) 45% 100% / 9% 30% no-repeat, linear-gradient(to top, ${P(35)} 0 100%) 58% 100% / 9% 40% no-repeat, linear-gradient(to top, ${P(30)} 0 100%) 71% 100% / 9% 22% no-repeat, linear-gradient(to top, ${P(25)} 0 100%) 84% 100% / 9% 16% no-repeat, linear-gradient(to top, ${P(20)} 0 100%) 97% 100% / 9% 10% no-repeat, var(--color-bg)` },
  // Your image: its own picture when there is one (set in LookPicker), else a frame suggesting a photo.
  image: { background: `linear-gradient(160deg, ${P(35)}, transparent 55%), linear-gradient(20deg, color-mix(in oklab, var(--color-fg) 18%, transparent), transparent 50%), var(--color-bg)` },
  none: { background: "var(--color-bg)" },
};

const LOOKS: { id: Look; name: string; line: string }[] = [
  { id: "fog", name: "Fog", line: "Mist that flows, lit from behind by the music" },
  { id: "fireflies", name: "Fireflies", line: "Soft lights that wander" },
  { id: "aurora", name: "Aurora", line: "Curtains of light in a night sky" },
  { id: "motes", name: "Beams", line: "Light beams with dust and sparkles" },
  { id: "waves", name: "Waves", line: "Lines that follow the music" },
  { id: "bars", name: "Bars", line: "The music as bars along the bottom" },
  { id: "image", name: "Image", line: "A picture of your own" },
  { id: "none", name: "None", line: "Plain" },
];

/** Settings › Display › Background: the looks as small picture cards. */
export function LookPicker({ value }: { value: Look }) {
  const small = useImageUrl(8);
  const own = small ? { backgroundImage: `url("${small}")`, backgroundSize: "cover", backgroundPosition: "center" } : null;
  return (
    // One row: the cards share the width when they fit, else the row scrolls sideways with faded edges.
    <ScrollArea orientation="horizontal" fade>
      <div className="grid auto-cols-[minmax(7rem,1fr)] grid-flow-col gap-3 pb-3 pt-3" role="group" aria-label="Background">
        {LOOKS.map((l) => (
          <ChoiceCard
            key={l.id} radius="lg" padding={3.5} mediaGap="md" hover="surface" titleWeight="semibold"
            selected={value === l.id}
            onSelectedChange={() => setBackdrop({ look: l.id })}
            // The picture carries the card; the line about it is its tooltip and label (the chosen look's options
            // show below the row anyway).
            media={<span className="block h-24" style={l.id === "image" && own ? own : SKETCH[l.id]} title={l.line} />}
            title={l.name}
            aria-label={`${l.name}: ${l.line}`}
          />
        ))}
      </div>
    </ScrollArea>
  );
}
