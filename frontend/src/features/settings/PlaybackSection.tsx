import { SegmentedControl, SettingsRow, SettingsSection } from "my-you-eye";
import { CROSSFADE_CHOICES, setCrossfade, useCrossfade } from "@/features/player/crossfadePrefs";
import { prepareCrossfade } from "@/features/player/crossfade";
import { Desc } from "./Desc";
import { InfoLabel } from "./InfoLabel";

const OPTIONS = CROSSFADE_CHOICES.map((s) => ({ value: String(s), label: s ? `${s} s` : "Off" }));

/**
 * Settings › Playback (owner 2026-12-09, mock C https://claude.ai/artifact/ThwmGZHjCQoCa4ad8BjfQ5): Crossfade as preset
 * chips, Off · 2 · 5 · 8 · 12 s; on a phone they take the full width under the label, as the share durations do.
 */
export function PlaybackSection() {
  const seconds = useCrossfade((s) => s.seconds);
  return (
    <SettingsSection align="center" title="Playback" description="This device only.">
      <SettingsRow
        label={<InfoLabel info="Only while the app is on screen. Behind a locked screen or another app, the next track starts after this one ends, as with Off.">Crossfade</InfoLabel>}
        controlWidth="auto"
        description={<Desc>{seconds ? "The next track fades in as this one ends." : "Off: each track ends, then the next starts."}</Desc>}
      >
        <SegmentedControl
          size="sm" aria-label="Crossfade length" options={OPTIONS} value={String(seconds)}
          onValueChange={(v) => {
            setCrossfade(Number(v));
            if (Number(v)) prepareCrossfade(); // the click lets the audio output open (browsers need one)
          }}
        />
      </SettingsRow>
    </SettingsSection>
  );
}
