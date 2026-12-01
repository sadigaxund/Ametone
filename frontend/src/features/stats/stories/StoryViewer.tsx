import { useEffect, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import type { Story } from "@/api";
import { navigate } from "@/app/router";
import { storyAction, StoryIcon, storyTone } from "./look";
import { openStory } from "./openStory";

/**
 * The daily stories, full screen (story C3): progress segments, the kind line, the story, its button. No close button:
 * swipe down or Back on a phone, Esc or a click on the dimmed area on desktop. Tap right for next, left for back.
 * Closing lands on the Library.
 */
export function StoryViewer({ stories, onClose }: { stories: Story[]; onClose: () => void }) {
  const [i, setI] = useState(0);
  const start = useRef<{ x: number; y: number } | null>(null);
  const s = stories[i]!;
  const close = () => {
    onClose();
    navigate("library");
  };
  const step = (d: number) => {
    const n = i + d;
    if (n >= stories.length) close();
    else setI(Math.max(0, n));
  };
  useEffect(() => {
    history.pushState({ stories: true }, ""); // Back closes the stories
    const onPop = () => onClose();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      if (e.key === "ArrowRight") step(1);
      if (e.key === "ArrowLeft") step(-1);
    };
    window.addEventListener("popstate", onPop);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("popstate", onPop);
      window.removeEventListener("keydown", onKey);
    };
  });
  const action = storyAction(s);
  return (
    <div
      role="dialog" aria-modal="true" aria-label="Your stories"
      className="fixed inset-0 z-[var(--z-overlay)] grid place-items-center bg-bg/80 sm:p-6"
      onClick={(e) => e.target === e.currentTarget && close()}
    >
      <div
        data-tone={storyTone(s)}
        className="story-field relative flex h-dvh w-full flex-col overflow-hidden px-5 pt-[max(1.375rem,env(safe-area-inset-top))] pb-[max(1.375rem,env(safe-area-inset-bottom))] select-none [-webkit-touch-callout:none] sm:h-[min(32.5rem,90dvh)] sm:w-[min(21.25rem,90vw)] sm:rounded-ui-lg"
        onPointerDown={(e) => (start.current = { x: e.clientX, y: e.clientY })}
        onPointerUp={(e) => {
          const st = start.current;
          start.current = null;
          if (!st) return;
          if (e.clientY - st.y > 80) return close(); // swipe down
          if (Math.abs(e.clientX - st.x) > 10 || (e.target as HTMLElement).closest("button")) return;
          const r = e.currentTarget.getBoundingClientRect();
          step(e.clientX - r.left > r.width / 3 ? 1 : -1);
        }}
      >
        <div className="mb-4 flex gap-1" aria-label={`Story ${i + 1} of ${stories.length}`}>
          {stories.map((x, j) => <i key={x.key} className={`block h-0.75 flex-1 rounded-full ${j <= i ? "bg-primary-fg" : "bg-primary-fg/30"}`} />)}
        </div>
        <span className="flex items-center gap-1.5 text-[0.8125rem] font-semibold opacity-90"><StoryIcon name={s.icon} className="size-4" /> {s.kind}</span>
        <StoryIcon name={s.icon} className="pointer-events-none absolute -right-7.5 top-15 size-60 opacity-[0.16]" />
        <p className="story-big m-0 mt-auto text-[32px]/[1.1] font-extrabold tracking-tight">
          {s.hi} <span className="story-rest">{s.rest}</span>
        </p>
        <p className="m-0 mt-2.5 opacity-85">{s.detail}</p>
        {action && s.ids.length > 0 ? (
          <button
            type="button"
            onClick={() => {
              onClose();
              openStory(s);
            }}
            className="mt-5.5 inline-flex h-9.5 cursor-pointer items-center gap-1.5 self-start rounded-full bg-primary-fg px-4 font-semibold text-bg focus-visible:outline-2 focus-visible:outline-ring"
          >
            {action} <ArrowRight aria-hidden className="size-4" />
          </button>
        ) : (
          <span className="mt-5.5 h-9.5" />
        )}
      </div>
    </div>
  );
}
