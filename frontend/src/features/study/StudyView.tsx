import { useEffect } from "react";
import { Maximize2 } from "lucide-react";
import { PicturePanel, usePicture } from "./PicturePanel";
import { setFull } from "./session";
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
        <button type="button" aria-label="Full Screen" title="Full Screen" className="study-btn absolute right-4 top-4" onClick={() => setFull(true)}><Maximize2 aria-hidden /></button>
        <PicturePanel />
      </section>
      <div className="grid min-w-0 gap-4 lg:grid-cols-3">
        <SoundCard />
        <TodayCard />
        <WeekCard />
      </div>
    </div>
  );
}
