import { SegmentedControl, SettingsRow, Slider, Switch } from "my-you-eye";
import { AMOUNT, setBackdrop, useBackdrop, type MusicLook } from "@/features/backdrop/prefs";
import type { WaveKind } from "@/features/backdrop/looks/waves";
import { Desc } from "./Desc";
import { InfoLabel } from "./InfoLabel";

const WAVE_OPTIONS: { value: WaveKind; label: string }[] = [
  { value: "eased", label: "Eased" },
  { value: "ridgeline", label: "Ridgeline" },
  { value: "swell", label: "Swell" },
];
const WAVE_INFO =
  "Eased: a line per band, kicked by its hits. Ridgeline: each line is the whole sound at one moment, rising like a mountain range. " +
  "Swell: one sea lifted by the loudness, a crest on every kick.";
const pct = (v: number) => `${Math.round(v * 100)}%`;

/** Settings › Display: the chosen look's own rows (docs/plan.md 15.8): its Amount and Reaction, and what only it has. */
export function LookRows({ look }: { look: MusicLook }) {
  const p = useBackdrop();
  const a = AMOUNT[look];
  const setAmount = (v: number) => setBackdrop({ amount: { ...p.amount, [look]: v } });
  return (
    <>
      {look === "waves" && (
        <SettingsRow label={<InfoLabel info={WAVE_INFO}>Kind</InfoLabel>} description={<Desc>How the lines move.</Desc>}>
          <SegmentedControl<WaveKind> fullWidth size="sm" aria-label="Kind of waves" options={WAVE_OPTIONS} value={p.waves} onValueChange={(waves) => setBackdrop({ waves })} />
        </SettingsRow>
      )}
      {look === "waves" && p.waves === "ridgeline" && (
        <>
          <SettingsRow label={<InfoLabel info="Each ridge measured like the bars, on one scale: the real shape of the sound (bass hills on the left, highs only when they are there). Off: each band against its own range, livelier.">True Shape</InfoLabel>} controlWidth="auto" htmlFor="ridge-true" description={<Desc>Measured like the bars.</Desc>}>
            <Switch id="ridge-true" size="sm" checked={p.ridgeTrue} onCheckedChange={(ridgeTrue) => setBackdrop({ ridgeTrue })} />
          </SettingsRow>
          <SettingsRow label={<InfoLabel info="Lows at both edges, the highs meeting in the middle.">Mirrored</InfoLabel>} controlWidth="auto" htmlFor="ridge-mirror" description={<Desc>Two halves.</Desc>}>
            <Switch id="ridge-mirror" size="sm" checked={p.ridgeMirror} onCheckedChange={(ridgeMirror) => setBackdrop({ ridgeMirror })} />
          </SettingsRow>
        </>
      )}
      {look !== "fog" && (
        <SettingsRow label={a.name} description={<Desc>How many.</Desc>}>
          {look === "fireflies" ? (
            <SegmentedControl<"3" | "6"> fullWidth size="sm" aria-label="Lights" options={[{ value: "3", label: "3" }, { value: "6", label: "6" }]} value={String(p.amount.fireflies) as "3" | "6"} onValueChange={(v) => setAmount(Number(v))} />
          ) : (
            <Slider size="sm" aria-label={a.name} min={a.min} max={a.max} step={a.step} value={p.amount[look]} onValueChange={setAmount} />
          )}
        </SettingsRow>
      )}
      <SettingsRow label={<InfoLabel info="How strongly it moves with the music while a track plays. Off at 0.">Reaction</InfoLabel>} description={<Desc>To the music.</Desc>}>
        <Slider size="sm" aria-label="Reaction" min={0} max={1} step={0.05} value={p.reaction[look]} formatValue={pct} onValueChange={(v) => setBackdrop({ reaction: { ...p.reaction, [look]: v } })} />
      </SettingsRow>
      {look === "aurora" && (
        <>
          <SettingsRow label="Position" description={<Desc>Where the curtains sit.</Desc>}>
            <Slider size="sm" aria-label="Position" min={0} max={1} step={0.05} value={p.auroraPosition} formatValue={pct} onValueChange={(auroraPosition) => setBackdrop({ auroraPosition })} />
          </SettingsRow>
          <SettingsRow label="Spread" description={<Desc>How far apart they stand.</Desc>}>
            <Slider size="sm" aria-label="Spread" min={0} max={1} step={0.05} value={p.auroraSpread} formatValue={pct} onValueChange={(auroraSpread) => setBackdrop({ auroraSpread })} />
          </SettingsRow>
        </>
      )}
      {look === "bars" && (
        <>
          <SettingsRow label="Height" description={<Desc>How high the tallest bar reaches.</Desc>}>
            <Slider size="sm" aria-label="Height" min={0.1} max={0.6} step={0.05} value={p.barsHeight} formatValue={pct} onValueChange={(barsHeight) => setBackdrop({ barsHeight })} />
          </SettingsRow>
          <SettingsRow label={<InfoLabel info="Lows at both edges, the highs meeting in the middle.">Mirrored</InfoLabel>} controlWidth="auto" htmlFor="bars-mirrored" description={<Desc>Two halves.</Desc>}>
            <Switch id="bars-mirrored" size="sm" checked={p.barsMirrored} onCheckedChange={(barsMirrored) => setBackdrop({ barsMirrored })} />
          </SettingsRow>
        </>
      )}
    </>
  );
}
