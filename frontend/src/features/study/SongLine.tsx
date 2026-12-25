import { SkipBack, SkipForward } from "lucide-react";
import { artistText, trackTitle } from "@/api";
import { TitleMarquee } from "@/features/player/TitleMarquee";
import { previousOrRestart, step } from "@/features/player/playback";
import { usePlayer } from "@/stores/playerStore";
import { soundName, useStudyPrefs } from "./prefs";
import { useStudy } from "./session";
import { stepSound, useStudySound } from "./sound";
import { useStudyIsland } from "./study";

const KIND = { radio: "Radio", playlist: "Playlist", ambience: "Ambience", none: "" };

/** The big view's one line for the sound: back, what plays, next. Your own song while the island would be the player's. */
export function SongLine() {
  const on = useStudy((s) => !!s.s), study = useStudyIsland(), prefs = useStudyPrefs(), s = useStudySound();
  const track = usePlayer((p) => p.track);
  const music = on && !study && !!track;
  const text = music ? [trackTitle(track), artistText(track)] : study && s.title ? [s.title, s.sub] : [soundName(prefs), KIND[prefs.sound]];
  const still = !music && (!on || prefs.sound === "none" || s.title === "No Playlist");
  return (
    <div className="study-song">
      <button type="button" aria-label="Previous" disabled={still} onClick={() => (music ? previousOrRestart() : stepSound(-1))}><SkipBack aria-hidden /></button>
      <TitleMarquee className="study-song-name">{text.filter(Boolean).join(" · ")}</TitleMarquee>
      <button type="button" aria-label="Next" disabled={still} onClick={() => (music ? step(1) : stepSound(1))}><SkipForward aria-hidden /></button>
    </div>
  );
}
