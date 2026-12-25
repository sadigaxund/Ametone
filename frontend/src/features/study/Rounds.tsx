import { Fragment } from "react";
import { Coffee } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "my-you-eye";
import { useStudyPrefs } from "./prefs";
import { leftOf, roundsOf, useStudy } from "./session";
import { StepRow } from "./StepRow";

/** The rounds as lines with a cup for each break between them; a tap opens their lengths. */
export function Rounds() {
  const { s, now } = useStudy();
  const n = roundsOf(s, useStudyPrefs((p) => p.rounds));
  const part = s ? 1 - leftOf(s, now) / s.length : 0;
  const fill = (i: number) => (!s || i > s.round ? 0 : i < s.round || s.phase === "break" ? 1 : part);
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" aria-label={`${s ? `Round ${s.round + 1} of ${n}` : `${n} ${n === 1 ? "round" : "rounds"}`}: change lengths`} className="study-rounds">
          {Array.from({ length: n }, (_, i) => (
            <Fragment key={i}>
              {i > 0 && <Coffee aria-hidden data-on={s && (i <= s.round || (s.phase === "break" && i === s.round + 1)) ? "" : undefined} />}
              <span className="study-round"><span style={{ width: `${fill(i) * 100}%` }} /></span>
            </Fragment>
          ))}
        </button>
      </PopoverTrigger>
      <PopoverContent align="center" className="w-72 max-w-[calc(100vw-2rem)]">
        <StepRow k="focus" label="Focus" show={(m) => `${m} min`} />
        <StepRow k="rest" label="Break" show={(m) => `${m} min`} />
        <StepRow k="rounds" label="Rounds" show={String} />
        {s && <p className="m-0 mt-2 text-xs text-muted">New lengths count from the next round.</p>}
      </PopoverContent>
    </Popover>
  );
}
