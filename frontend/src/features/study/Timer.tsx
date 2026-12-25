import { BookOpen, Coffee, Minus, Pause, Plus, Square } from "lucide-react";
import { Tooltip } from "my-you-eye";
import { PlayIcon } from "@/features/player/PlayIcon";
import { LIMITS, stepPref, useStudyPrefs } from "./prefs";
import { Rounds } from "./Rounds";
import { leftOf, roundsOf, skipPhase, stopSession, useStudy } from "./session";
import { begin, toggleTimer } from "./study";

const clock = (ms: number) => {
  const s = Math.ceil(ms / 1000);
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};

/** The time, the rounds and the round buttons, the same in the tab and full screen. */
export function Timer() {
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
      <Rounds />
      <div className="study-controls">
        {s && <Tooltip content="Stop Session"><button type="button" className="study-btn" aria-label="Stop Session" onClick={stopSession}><Square aria-hidden className="fill-current" /></button></Tooltip>}
        {s
          ? <button type="button" className="study-btn study-main" data-keys-first aria-label={s.endsAt ? "Pause Session" : "Resume Session"} onClick={toggleTimer}>{s.endsAt ? <Pause aria-hidden className="fill-current" /> : <PlayIcon />}</button>
          : <button type="button" className="study-btn study-main" aria-label="Start Session" onClick={begin}><PlayIcon /></button>}
        {s && <Tooltip content={next}><button type="button" className="study-btn" aria-label={next} disabled={last} onClick={skipPhase}>{s.phase === "break" ? <BookOpen aria-hidden /> : <Coffee aria-hidden />}</button></Tooltip>}
      </div>
    </div>
  );
}
