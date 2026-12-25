import { useRef, useState } from "react";
import { RefreshCw, Sparkles } from "lucide-react";
import { Button } from "my-you-eye";
import type { Story } from "@/api";
import { useIsMobile } from "@/util/useMediaQuery";
import { PER_DAY, saveRound, storedRound, todaysStories } from "./daily";
import { openStory } from "./openStory";
import { StoryCard } from "./StoryCard";

const MOSAIC = ["", "grid-cols-1", "grid-cols-[1.4fr_1fr]", "grid-cols-[1.4fr_1fr]", "grid-cols-[1.4fr_1fr_1fr]", "grid-cols-[1.4fr_1fr_1fr]"];

/** Today's stories: a mosaic on desktop (one big, four small), a swipe row with dots on a phone; "More" under them. */
export function StoryGallery({ stories }: { stories: Story[] }) {
  const mobile = useIsMobile();
  const [round, setRound] = useState(storedRound);
  const [at, setAt] = useState(0);
  const row = useRef<HTMLDivElement>(null);
  if (stories.length === 0) {
    return (
      <p className="m-0 flex items-center gap-2 text-sm text-muted">
        <Sparkles aria-hidden className="size-4 shrink-0" />
        Stories show up here after a few days of listening.
      </p>
    );
  }
  const shown = todaysStories(stories, round);
  const more = () => {
    const next = round + 1;
    saveRound(next);
    setRound(next);
    row.current?.scrollTo({ left: 0 });
    setAt(0);
  };
  return (
    <section aria-label="Your stories" className="flex min-w-0 flex-col gap-2.5">
      {mobile ? (
        <div
          ref={row}
          // A single story has nothing to peek in from the right: it sits centred instead of hugging the left edge.
          className={`hide-scrollbar -mx-3 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-3 px-3 ${shown.length === 1 ? "justify-center" : ""}`}
          onScroll={(e) => setAt(Math.round(e.currentTarget.scrollLeft / 312))}
        >
          {shown.map((s) => <StoryCard key={s.key} story={s} size="big" onOpen={openStory} className="h-75 w-75 shrink-0 snap-start" />)}
        </div>
      ) : (
        // One big and four small; with fewer stories the small ones fill the space (never an empty cell).
        <div className={`grid grid-flow-col grid-rows-[9.375rem_9.375rem] gap-3 ${MOSAIC[Math.min(shown.length, 5)]}`}>
          {shown.map((s, i) => (
            <StoryCard
              key={s.key} story={s} size={i === 0 ? "big" : "small"} onOpen={openStory}
              className={i === 0 || (i === shown.length - 1 && i % 2 === 1) ? "row-span-2" : ""}
            />
          ))}
        </div>
      )}
      <div className="flex min-w-0 items-center">
        <span className="flex-1" />
        {mobile && shown.length > 1 && (
          <span className="flex gap-1.5" aria-hidden>
            {shown.map((s, i) => <i key={s.key} className={`block h-1.5 rounded-full ${i === at ? "w-4.5 bg-primary" : "w-1.5 bg-fg/20"}`} />)}
          </span>
        )}
        <span className="flex flex-1 justify-end">
          {stories.length > PER_DAY && (
            <Button variant="secondary" size="sm" className="stats-more" onClick={more}><RefreshCw aria-hidden /> More</Button>
          )}
        </span>
      </div>
    </section>
  );
}
