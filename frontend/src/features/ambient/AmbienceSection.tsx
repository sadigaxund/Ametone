import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { Badge, SegmentedControl, SettingsRow, SettingsSection, Slider, Switch } from "my-you-eye";
import { ChoiceCard } from "@/components/local/ChoiceCard";
import { useMediaQuery } from "@/util/useMediaQuery";
import { OptionSelect } from "@/features/download/effects/OptionSelect";
import { Desc } from "@/features/settings/Desc";
import { playDoneSound } from "./done";
import { pickMix, setAmbientOn, useAmbient } from "./engine";
import { LevelMeter } from "./LevelMeter";
import { mixById, MIXES } from "./mixes";
import { setAmbientPrefs, useAmbientPrefs, type DoneSound, type PlayOrder } from "./prefs";
import { InfoLabel } from "@/features/settings/InfoLabel";

const orderOptions = (short: boolean): { value: PlayOrder; label: string }[] => [{ value: "one", label: "One Mix" }, { value: "turn", label: short ? "In Turn" : "All in Turn" }, { value: "shuffle", label: "Shuffle" }];
const EVERY_OPTIONS = [{ value: "180", label: "3 min" }, { value: "600", label: "10 min" }, { value: "1800", label: "30 min" }];
const DONE_OPTIONS = [{ value: "off", label: "Off" }, { value: "tap", label: "Tap" }] as const satisfies readonly { value: DoneSound; label: string }[];
const IDLE_OPTIONS = [{ value: "0", label: "Never" }, { value: "1800", label: "30 min" }, { value: "3600", label: "1 hour" }, { value: "7200", label: "2 hours" }];

/** One line under the toolbar: what plays, what waits and why. */
function Status() {
  const prefs = useAmbientPrefs();
  const st = useAmbient();
  const name = (id: string | null) => mixById(id)?.name ?? "";
  let text: string;
  if (!prefs.on) text = "Off. Pick a mix to turn it on.";
  else if (st.waiting === "click") text = "Click anywhere on the page to start the sound (browsers ask for one click first).";
  else if (st.waiting === "loading") text = `Loading ${name(st.current)}…`;
  else if (st.idled) text = "Stopped after the idle time. Pick a mix, or play and pause music, to start again.";
  else if (st.held) text = "Paused. Pick a mix to play it.";
  else if (!st.playing) text = `${name(st.current)} waits while music plays.`;
  else text = `Playing ${name(st.playing)}${prefs.order === "one" ? "" : `, ${prefs.order === "turn" ? "the next" : "a random one"} in ${EVERY_OPTIONS.find((o) => Number(o.value) === prefs.every)?.label ?? `${Math.round(prefs.every / 60)} min`}`}.`;
  return <p className="m-0 text-sm text-muted" aria-live="polite">{text}</p>;
}

/**
 * Settings › Ambience (docs/background-design.md): Background Sound while no music plays, off by default. A toolbar
 * (volume, play order, how often the mix changes, the idle limit), then the nine mixes as cards; the playing one is
 * lit and its meter moves. Last, the download-finished sound, which plays through the same audio.
 */
export function AmbienceSection() {
  const prefs = useAmbientPrefs();
  const playing = useAmbient((s) => s.playing);
  const narrow = useMediaQuery("(max-width: 359px)"); // a phone too narrow for "All in Turn" in full
  // The controls box's own width: under 26rem the Play chooser cannot sit beside the names (they would wrap a word a line).
  const box = useRef<HTMLDivElement>(null);
  const [stack, setStack] = useState(false);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setStack(el.clientWidth < 26 * parseFloat(getComputedStyle(document.documentElement).fontSize)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <SettingsSection align="center" title="Ambience" description="This device only.">
      {/* Background Sound and its mixes read as one block, with no lines around the mixes (owner, 2026-12-04). */}
      <div className="!border-b-0 pb-2">
      <SettingsRow label={<InfoLabel info="It gives way when a track starts and comes back after you pause.">Background Sound</InfoLabel>} controlWidth="auto" htmlFor="ambient-on" description={<Desc>Rain and water while no music plays.</Desc>}>
        <Switch id="ambient-on" size="sm" checked={prefs.on} onCheckedChange={setAmbientOn} />
      </SettingsRow>
      <div className={`flex flex-col gap-3 pt-2 ${prefs.on ? "" : "opacity-60"}`}>
        {/* Names on the left, controls flush right (owner, 2026-12-06). When the box is too narrow for the Play
            chooser beside its name (phones), the slider and the chooser take their own full-width line under the name,
            as phone layout A does; the menus stay beside theirs. */}
        <div ref={box} className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 rounded-ui-lg border border-border p-3 text-sm text-muted ${stack ? "gap-y-2" : "gap-y-3"}`}>
          <span className={stack ? "col-span-2" : undefined}>Volume</span>
          <span className={stack ? "col-span-2 mb-1" : "w-full"}>
            <Slider size="sm" aria-label="Volume" min={0} max={1} step={0.01} value={prefs.volume} onValueChange={(volume) => setAmbientPrefs({ volume })} />
          </span>
          <span className={stack ? "col-span-2" : undefined}>Play</span>
          <span className={stack ? "col-span-2 mb-1" : "justify-self-end"}>
            <SegmentedControl<PlayOrder> size="sm" fullWidth={stack} aria-label="Play order" options={orderOptions(narrow)} value={prefs.order} onValueChange={(order) => setAmbientPrefs({ order })} />
          </span>
          <span>Change Every</span>
          <span className="justify-self-end">
            <OptionSelect label="Change every" options={EVERY_OPTIONS} value={String(prefs.every)} disabled={prefs.order === "one"} onChange={(v) => setAmbientPrefs({ every: Number(v) })} />
          </span>
          <span>Stop When Idle For</span>
          <span className="justify-self-end">
            <OptionSelect label="Stop when idle for" options={IDLE_OPTIONS} value={String(prefs.idle)} onChange={(v) => setAmbientPrefs({ idle: Number(v) })} />
          </span>
        </div>
        <Status />
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,15rem),1fr))] gap-3">
          {MIXES.map((m) => {
            const on = playing === m.id;
            return (
              <ChoiceCard
                key={m.id}
                selected={on}
                onSelect={() => pickMix(m.id)}
                aria-label={`${on ? "Pause" : "Play"} ${m.name}`}
                leading={
                  <span className={`grid size-10 shrink-0 place-items-center rounded-full ${on ? "bg-primary text-primary-fg" : "bg-fg/10"}`}>
                    {on ? <Pause aria-hidden className="size-4" /> : <Play aria-hidden className="size-4" />}
                  </span>
                }
                title={m.name}
                badge={<Badge size="sm" variant="primary" tone="soft">{m.tag}</Badge>}
                description={m.line}
                footer={<LevelMeter live={on} />}
              />
            );
          })}
        </div>
      </div>
      </div>
      <SettingsRow label={<InfoLabel info="At full volume, whatever the volume above. Only while no music plays.">Download Finished Sound</InfoLabel>} controlWidth="auto" description={<Desc>A water drop when a download or a kept track finishes.</Desc>}>
        {/* Choosing Tap plays it once, so it can be heard (no separate play button: owner, 2026-12-06). */}
        <span data-short>
        <SegmentedControl<DoneSound>
          size="sm" aria-label="Download finished sound" options={DONE_OPTIONS} value={prefs.doneSound}
          onValueChange={(doneSound) => {
            setAmbientPrefs({ doneSound });
            if (doneSound !== "off") void playDoneSound(true); // let the choice be heard, even over music
          }}
        />
        </span>
      </SettingsRow>
    </SettingsSection>
  );
}
