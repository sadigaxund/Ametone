import { useEffect, useState } from "react";
import { getStats, type Story } from "@/api";
import { useServerSaveMode } from "@/app/configStore";
import { useOpenedFile } from "@/features/player/openedFile";
import { dailyStoriesOn } from "./stories/prefs";
import { markShown, shownToday, storedRound, todaysStories } from "./stories/daily";
import { StoryViewer } from "./stories/StoryViewer";

/** On the first app open of the day, today's stories full screen (only when there are any, and not over a file the app was opened with). */
export function DailyStories() {
  const library = useServerSaveMode();
  const [stories, setStories] = useState<Story[] | null>(null);
  useEffect(() => {
    if (!library || useOpenedFile.getState().any || shownToday() || !dailyStoriesOn()) return;
    let live = true;
    getStats("month")
      .then((s) => {
        if (!live || useOpenedFile.getState().any || s.stories.length === 0) return;
        markShown();
        setStories(todaysStories(s.stories, storedRound()));
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [library]);
  if (!stories) return null;
  return <StoryViewer stories={stories} onClose={() => setStories(null)} />;
}
