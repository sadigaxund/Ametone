import { useEffect } from "react";
import { usePicture } from "./PicturePanel";
import { SoundCard } from "./SoundCard";
import { syncStudy } from "./syncLog";
import { TodayCard, WeekCard } from "./TimeCards";
import { Timer } from "./Timer";

/** `#/study`: the timer over a picture, then Sound, Today and This Week. */
export function StudyView() {
  const url = usePicture();
  useEffect(() => void syncStudy(), []);
  return (
    <div className="study-page">
      <h1 className="sr-only">Study</h1>
      <section aria-label="Timer" className="study-picture study-scene" style={{ backgroundImage: `url("${url}")` }}>
        <Timer />
      </section>
      <div className="grid min-w-0 gap-4 lg:grid-cols-3">
        <SoundCard />
        <TodayCard />
        <WeekCard />
      </div>
    </div>
  );
}
