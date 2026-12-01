import { ArrowRight } from "lucide-react";
import type { Story } from "@/api";
import { storyAction, StoryIcon, storyTone } from "./look";

interface Props {
  story: Story;
  /** small: a mosaic tile (no art, no detail, 3 lines at most); big: the mosaic's lead card or a swipe-row card. */
  size: "big" | "small";
  onOpen: (s: Story) => void;
  className?: string;
}

/** One story in the Stats tab. The highlighted part is white, the rest 72% white; numbers never split from their word. */
export function StoryCard({ story, size, onOpen, className = "" }: Props) {
  const small = size === "small";
  const action = storyAction(story);
  return (
    <article
      data-tone={storyTone(story)}
      className={`story-field relative flex min-w-0 flex-col overflow-hidden rounded-ui-lg ${small ? "p-4" : "p-5"} ${className}`}
    >
      {!small && <StoryIcon name={story.icon} className="pointer-events-none absolute -right-4.5 -bottom-4.5 size-37.5 opacity-[0.18]" />}
      <span className="flex items-center gap-1.5 text-xs font-semibold opacity-80"><StoryIcon name={story.icon} className="size-4" /> {story.kind}</span>
      <p className={`story-big m-0 font-extrabold tracking-tight ${small ? "mt-2 line-clamp-3 text-[17px]/[1.15]" : "mt-2.5 text-[27px]/[1.12]"}`}>
        {small ? story.short_hi : story.hi} <span className="story-rest">{story.rest}</span>
      </p>
      {!small && <p className="m-0 mt-2 text-[0.8125rem] opacity-85">{story.detail}</p>}
      {action && story.ids.length > 0 && (
        <button
          type="button" onClick={() => onOpen(story)}
          className={`mt-auto inline-flex cursor-pointer items-center gap-1.5 self-start rounded-full bg-primary-fg/92 font-semibold text-bg hover:bg-primary-fg focus-visible:outline-2 focus-visible:outline-ring ${small ? "h-7 px-3 text-xs" : "h-8.5 px-3.5 text-[0.8125rem]"}`}
        >
          <span className="max-w-[16ch] truncate">{action}</span> <ArrowRight aria-hidden className="size-4" />
        </button>
      )}
    </article>
  );
}
