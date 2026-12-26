import { SegmentedControl, SettingsRow, SettingsSection, Switch } from "my-you-eye";
import { CROSSFADE_CHOICES, setCrossfade, useCrossfade } from "@/features/player/crossfadePrefs";
import { prepareCrossfade } from "@/features/player/crossfade";
import { IDLE_CHOICES, setIdleStop, useIdleStop } from "@/features/player/idleStop";
import { setSeparate, useCanSeparate, useSeparate } from "@/features/player/separate";
import { Desc } from "./Desc";
import { InfoLabel } from "./InfoLabel";
import { KeepPlayingRow } from "./KeepPlayingRow";

const OPTIONS = CROSSFADE_CHOICES.map((s) => ({ value: String(s), label: s ? `${s} s` : "Off" }));
const IDLE = IDLE_CHOICES.map((h) => ({ value: String(h), label: h ? `${h} h` : "Off" }));

const SEPARATE = "Gives this device its own player. Use it when several people share one account, for example on a TV at home or in a car: each plays their own music and nobody gets cut off. Playlists and Favorites stay shared, and listening still counts in your stats. Your other devices can control it: pick it in their Play On list.";

/** Settings › Playback: Crossfade as chips, full width under the label on a phone, and Play Separately. */
export function PlaybackSection() {
  const seconds = useCrossfade((s) => s.seconds);
  const separate = useSeparate((s) => s.on);
  const canSeparate = useCanSeparate();
  const hours = useIdleStop((s) => s.hours);
  return (
    <SettingsSection align="center" controlSize="auto" title="Playback" description="This device only.">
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
      <SettingsRow
        label={<InfoLabel info="For when you fall asleep without a sleep timer. Any touch, key, headset press or press from another device starts the count again. At the end the music fades out over 30 seconds and the page goes black. The first touch only wakes the page.">Stop When Idle For</InfoLabel>}
        controlWidth="auto"
        description={<Desc>{hours ? "Then the music fades out and stops." : "Off: the music plays on."}</Desc>}
      >
        <SegmentedControl size="sm" aria-label="Stop when idle for" options={IDLE} value={String(hours)} onValueChange={(v) => setIdleStop(Number(v))} />
      </SettingsRow>
      <KeepPlayingRow />
      {canSeparate && (
        <SettingsRow label={<InfoLabel info={SEPARATE}>Standalone</InfoLabel>} controlWidth="auto">
          <Switch aria-label="Standalone" size="sm" checked={separate} onCheckedChange={setSeparate} />
        </SettingsRow>
      )}
    </SettingsSection>
  );
}
