import { useRef, useState, useLayoutEffect } from "react";
import { Pause, Play } from "lucide-react";
import { Badge, ChoiceCard, LevelMeter, ScrollArea, SegmentedControl, SettingsRow, SettingsSection, Slider, Switch } from "my-you-eye";
import { useMediaQuery } from "@/util/useMediaQuery";
import { OptionSelect } from "@/features/download/effects/OptionSelect";
import { Desc } from "@/features/settings/Desc";
import { playDoneSound } from "./done";
import { pickMix, setAmbientOn, useAmbient } from "./engine";
import { mixById, MIXES } from "./mixes";
import { setAmbientPrefs, useAmbientPrefs, type DoneSound, type PlayOrder } from "./prefs";
import { InfoLabel } from "@/features/settings/InfoLabel";
import { analyserNode } from "./voice";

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

/** Settings › Ambience: Background Sound while no music plays, off by default: volume, order, how often the mix changes,
 *  the idle limit, the mixes as cards, and the download-finished sound. */
export function AmbienceSection() {
  const prefs = useAmbientPrefs();
  const playing = useAmbient((s) => s.playing);
  const narrow = useMediaQuery("(max-width: 359px)"); // a phone too narrow for "All in Turn" in full
  // The controls box's own width: under 26rem the Play chooser cannot sit beside the names (they would wrap a word a line).
  const box = useRef<HTMLDivElement>(null);
  const [stack, setStack] = useState(false);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setStack(el.clientWidth < 26 * parseFloat(getComputedStyle(document.documentElement).fontSize));
    measure(); // before the first frame, so a narrow card never shows the side-by-side form first
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <SettingsSection align="center" controlSize="auto" title="Ambience" description="This device only.">
      {/* Background Sound and its mixes read as one block, with no lines around the mixes. */}
      <div className="!border-b-0 pb-2">
      <SettingsRow label={<InfoLabel info="It stops when you play music and comes back when you pause.">Background Sound</InfoLabel>} controlWidth="auto" htmlFor="ambient-on" description={<Desc>Rain and water while no music plays.</Desc>}>
        <Switch id="ambient-on" size="sm" checked={prefs.on} onCheckedChange={setAmbientOn} />
      </SettingsRow>
      <div className="flex min-w-0 flex-col gap-3 pt-2">
        {/* Names on the left, controls on the right. In a narrow box the slider and the Play chooser take a line of their own
            under their names. */}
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
        <ScrollArea orientation="horizontal" fade className="min-w-0">
        <div className="flex gap-3 pb-3">
          {MIXES.map((m) => {
            const on = playing === m.id;
            return (
              <div key={m.id} className="flex w-68 shrink-0">
              <ChoiceCard
                className="w-full" radius="lg" padding={3.5} hover="surface" titleWeight="semibold" badgePlacement="title"
                selected={on}
                onSelectedChange={() => pickMix(m.id)}
                aria-label={`${on ? "Pause" : "Play"} ${m.name}`}
                leading={
                  <span data-mix-mark="" className={`mr-1 grid size-10 shrink-0 place-items-center rounded-full ${on ? "bg-primary text-primary-fg" : "bg-fg/10"}`}>
                    {on ? <Pause aria-hidden className="size-4" /> : <Play aria-hidden className="size-4" />}
                  </span>
                }
                title={m.name}
                badge={<span className="flex"><Badge size="sm" variant="primary" tone="soft">{m.tag}</Badge></span>}
                description={m.line}
                footer={
                  <LevelMeter
                    className="-mt-2"
                    live={on} source={analyserNode} bars={26} height="1.25rem" barRadius="ui-sm" restLevel={0.08} restTone="faint" restMode="floor"
                    intensity="soft" mapping="linear" startBin={2} curve={1} gain={255 / 220}
                  />
                }
              />
              </div>
            );
          })}
        </div>
        </ScrollArea>
      </div>
      </div>
      <SettingsRow label={<InfoLabel info="At full volume, whatever the volume above. Only while no music plays.">Completion Sound</InfoLabel>} controlWidth="auto" description={<Desc>A water drop when an import or download is done.</Desc>}>
        {/* Choosing Tap plays it once, so it can be heard (no separate play button). */}
        <span data-short>
        <SegmentedControl<DoneSound>
          size="sm" aria-label="Completion sound" options={DONE_OPTIONS} value={prefs.doneSound}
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
