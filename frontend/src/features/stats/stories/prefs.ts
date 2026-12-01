import { useSyncExternalStore } from "react";

const KEY = "youtify.stories.daily";
const listeners = new Set<() => void>();

/** Daily stories open full screen on the first app open of the day (this device; on by default). */
export function dailyStoriesOn(): boolean {
  try {
    return localStorage.getItem(KEY) !== "off";
  } catch {
    return true;
  }
}

export function setDailyStories(on: boolean) {
  try {
    if (on) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, "off");
  } catch {
    /* storage refused: the choice lasts this session only */
  }
  listeners.forEach((l) => l());
}

export const useDailyStories = () =>
  useSyncExternalStore((cb) => (listeners.add(cb), () => listeners.delete(cb)), dailyStoriesOn, () => true);
