import { Fragment } from "react";
import { Coffee } from "lucide-react";
import { useStudyPrefs } from "./prefs";
import { leftOf, roundsOf, useStudy } from "./session";

/** The rounds as lines, with a cup for each break between them. */
export function Rounds() {
  const { s, now } = useStudy();
  const n = roundsOf(s, useStudyPrefs((p) => p.rounds));
  const part = s ? 1 - leftOf(s, now) / s.length : 0;
  const fill = (i: number) => (!s || i > s.round ? 0 : i < s.round || s.phase === "break" ? 1 : part);
  return (
    <div role="img" aria-label={s ? `Round ${s.round + 1} of ${n}` : `${n} ${n === 1 ? "round" : "rounds"}`} className="study-rounds">
      {Array.from({ length: n }, (_, i) => (
        <Fragment key={i}>
          {i > 0 && <Coffee aria-hidden data-on={s && (i <= s.round || (s.phase === "break" && i === s.round + 1)) ? "" : undefined} />}
          <span className="study-round"><span style={{ width: `${fill(i) * 100}%` }} /></span>
        </Fragment>
      ))}
    </div>
  );
}
