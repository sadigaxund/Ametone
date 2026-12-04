import { createElement } from "react";
import { CalendarCheck, Check, CircleCheck, Clock, Disc3, Flame, Heart, HeartCrack, Inbox, Link2, MicVocal, Repeat, SkipForward, Sun, type LucideIcon } from "lucide-react";
import type { Story } from "@/api";

const ICONS: Record<string, LucideIcon> = {
  heart: HeartCrack, clock: Clock, repeat: Repeat, sparkles: Inbox, user: MicVocal, flame: Flame, sun: Sun,
  check: CircleCheck, disc: Disc3, forgotten: HeartCrack, never: Inbox, skipped: SkipForward, finished: CircleCheck,
  cover: Disc3, album: Disc3, year: CalendarCheck, genre: Disc3, unresolved: Check, link: Link2, hearted: Heart,
};

/** A story's or list's icon by name. */
export function StoryIcon({ name, className }: { name: string; className?: string }) {
  return createElement(ICONS[name] ?? Disc3, { "aria-hidden": true, className });
}

/** Each rule keeps its colour field (app.css `.story-field[data-tone]`, chart tokens darkened). */
const TONE: Record<string, number> = { quiet: 0, month: 6, repeat: 4, fresh: 7, artist: 3, streak: 1, part: 5, finished: 2, decade: 8 };
export const storyTone = (s: Story) => TONE[s.key] ?? 0;

/** The button on a story. */
export function storyAction(s: Story): string {
  switch (s.key) {
    case "quiet": return "Play them";
    case "month": return "See the month";
    case "repeat": return "Play it";
    case "fresh": return "Open them";
    case "artist": return `Play ${s.short_hi}`;
    case "finished": return "Open them";
    case "decade": return "Open them";
    default: return "";
  }
}

/** The title of the list a story opens. */
export function storyListTitle(s: Story): string {
  switch (s.key) {
    case "quiet": return "Favourites Gone Quiet";
    case "month": return "This Month";
    case "repeat": return "On Repeat";
    case "fresh": return "Still Unplayed";
    case "artist": return s.hi;
    case "finished": return "Always Finished";
    case "decade": return s.hi.replace(/^The\s/, "");
    default: return s.kind;
  }
}
