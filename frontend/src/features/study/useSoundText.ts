import { soundName, useStudyPrefs } from "./prefs";
import { useStudy } from "./session";
import { useStudySound } from "./sound";

const KIND = { radio: "Radio", playlist: "Playlist", ambience: "Ambience", none: "Study" };

/** The two lines about Study's sound, in its panel and on the island. `none`: there is nothing to play or to skip. */
export function useSoundText(): { title: string; sub: string; none: boolean } {
  const p = useStudyPrefs(), s = useStudySound(), rest = useStudy((x) => x.s?.phase === "break");
  const live = s.kind !== "none" && !!s.title;
  const none = p.sound === "none" || (p.sound === "playlist" && !p.playlist);
  const sub = rest && !none && !s.playing && !s.loading ? "Paused for the break" : live ? s.sub : KIND[p.sound];
  return { title: live ? s.title : soundName(p), sub, none };
}
