import { BookOpen, Coffee, Maximize2, Minimize2, SkipBack, SkipForward, Square } from "lucide-react";
import { PlayerButton, PlayerFrame } from "@/features/player/PlayerFrame";
import { RoundPlay } from "@/features/player/RoundPlay";
import { TitleMarquee } from "@/features/player/TitleMarquee";
import { clock } from "./clock";
import { Lengths } from "./Lengths";
import { PicturePanel } from "./PicturePanel";
import { useStudyPrefs } from "./prefs";
import { Rounds } from "./Rounds";
import { leftOf, roundsOf, setFull, skipPhase, stopSession, useStudy } from "./session";
import { stepSound } from "./sound";
import { begin, toggleTimer } from "./study";
import { useSoundText } from "./useSoundText";

/** Study in the players' layout: the time, the sound's name, the rounds and the buttons. `full`: the big view. */
export function Timer({ full = false }: { full?: boolean }) {
  const { s, now } = useStudy();
  const focus = useStudyPrefs((p) => p.focus), rounds = roundsOf(s, useStudyPrefs((p) => p.rounds));
  const { title, sub, none } = useSoundText();
  const pause = s?.phase === "break", last = !!s && !pause && s.round + 1 >= rounds;
  const size = full ? "Leave Full Screen" : "Full Screen";
  return (
    <PlayerFrame
      picture
      close={full ? { label: "Minimize Study", run: () => setFull(false) } : undefined}
      onTop={full ? undefined : () => setFull(true)}
      top={<span role="timer" aria-label={pause ? "Break time left" : "Focus time left"} className="player-time">{clock(s ? leftOf(s, now) : focus * 60_000)}</span>}
      info={
        <div className="flex min-w-0 flex-col gap-0.5" data-study-song="">
          <TitleMarquee className={`font-bold ${full ? "text-xl" : "text-lg"}`}>{title}</TitleMarquee>
          <TitleMarquee className="text-sm text-muted">{sub}</TitleMarquee>
        </div>
      }
      line={<Rounds />}
      row={
        <>
          <PlayerButton label="Stop Session" disabled={!s} onClick={stopSession}><Square aria-hidden className="fill-current" /></PlayerButton>
          <PlayerButton label="Previous" disabled={!s || none} onClick={() => stepSound(-1)}><SkipBack aria-hidden /></PlayerButton>
          <RoundPlay data-keys-first="" playing={!!s?.endsAt} aria-label={!s ? "Start Session" : s.endsAt ? "Pause Session" : "Resume Session"} onClick={s ? toggleTimer : begin} />
          <PlayerButton label="Next" disabled={!s || none} onClick={() => stepSound(1)}><SkipForward aria-hidden /></PlayerButton>
          <PlayerButton label={pause ? "Start Next Round" : "Go to Break"} disabled={!s || last} onClick={skipPhase}>{pause ? <BookOpen aria-hidden /> : <Coffee aria-hidden />}</PlayerButton>
        </>
      }
      left={<><Lengths /><PicturePanel /></>}
      right={<PlayerButton label={size} onClick={() => setFull(!full)}>{full ? <Minimize2 aria-hidden /> : <Maximize2 aria-hidden />}</PlayerButton>}
    />
  );
}
