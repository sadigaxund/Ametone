import { SegmentedControl, SettingsRow, SettingsSection, Switch } from "my-you-eye";
import { CROSSFADE_CHOICES, setCrossfade, useCrossfade } from "@/features/player/crossfadePrefs";
import { prepareCrossfade } from "@/features/player/crossfade";
import { setSeparate, useCanSeparate, useSeparate } from "@/features/player/separate";
import { Desc } from "./Desc";
import { InfoLabel } from "./InfoLabel";

const OPTIONS = CROSSFADE_CHOICES.map((s) => ({ value: String(s), label: s ? `${s} s` : "Off" }));

const SEPARATE = "Gives this device its own player. Use it when several people share one account, for example on a TV at home or in a car: each plays their own music and nobody gets cut off. Playlists and Favorites stay shared, and listening still counts in your stats. Your other devices can send it music from their Play On list.";

/** Settings › Playback: Crossfade as chips, full width under the label on a phone, and Play Separately. */
export function PlaybackSection() {
  const seconds = useCrossfade((s) => s.seconds);
  const separate = useSeparate((s) => s.on);
  const canSeparate = useCanSeparate();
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
      {canSeparate && (
        <SettingsRow label={<InfoLabel info={SEPARATE}>Play Separately</InfoLabel>} controlWidth="auto" htmlFor="play-separately">
          <Switch id="play-separately" size="sm" checked={separate} onCheckedChange={setSeparate} />
        </SettingsRow>
      )}
    </SettingsSection>
  );
}
