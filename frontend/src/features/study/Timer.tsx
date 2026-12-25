import type { ReactNode } from "react";
import { BookOpen, Coffee, Minus, Plus, Square } from "lucide-react";
import { Tooltip } from "my-you-eye";
import { RoundPlay } from "@/features/player/RoundPlay";
import { LIMITS, stepPref, useStudyPrefs } from "./prefs";
import { Rounds } from "./Rounds";
import { leftOf, roundsOf, skipPhase, stopSession, useStudy } from "./session";
import { begin, toggleTimer } from "./study";

const clock = (ms: number) => {
  const s = Math.ceil(ms / 1000);
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};

/** The time in the middle of the picture; along the bottom `children` (the big view's sound), the rounds and the buttons. */
export function Timer({ children }: { children?: ReactNode }) {
  const { s, now } = useStudy();
  const focus = useStudyPrefs((p) => p.focus), rounds = roundsOf(s, useStudyPrefs((p) => p.rounds));
  const [min, max] = LIMITS.focus;
  const last = !!s && s.phase === "focus" && s.round + 1 >= rounds;
  const next = s?.phase === "break" ? "Start Next Round" : "Go to Break";
  return (
    <div className="study-timer">
      <div className="study-time">
        {!s && <button type="button" className="study-btn" aria-label="Fewer Minutes" disabled={focus <= min} onClick={() => stepPref("focus", -1)}><Minus aria-hidden /></button>}
        <span role="timer" aria-label={s?.phase === "break" ? "Break time left" : "Focus time left"}>{clock(s ? leftOf(s, now) : focus * 60_000)}</span>
        {!s && <button type="button" className="study-btn" aria-label="More Minutes" disabled={focus >= max} onClick={() => stepPref("focus", 1)}><Plus aria-hidden /></button>}
      </div>
      <div className="study-low">
        {children}
        <Rounds />
        <div className="study-controls">
          {s && <Tooltip content="Stop Session"><button type="button" className="study-btn" aria-label="Stop Session" onClick={stopSession}><Square aria-hidden className="fill-current" /></button></Tooltip>}
          {s
            ? <RoundPlay data-keys-first="" playing={!!s.endsAt} aria-label={s.endsAt ? "Pause Session" : "Resume Session"} onClick={toggleTimer} />
            : <RoundPlay aria-label="Start Session" onClick={begin} />}
          {s && <Tooltip content={next}><button type="button" className="study-btn" aria-label={next} disabled={last} onClick={skipPhase}>{s.phase === "break" ? <BookOpen aria-hidden /> : <Coffee aria-hidden />}</button></Tooltip>}
        </div>
      </div>
    </div>
  );
}
