import type { Story } from "@/api";

const SEEN = "ametone.stories.seen";
const ROUND = "ametone.stories.round";
export const PER_DAY = 5;

const today = () => new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD, local

/** A shuffle that is the same all day (seeded by the date), so today's stories stay put. */
function dayOrder<T extends { key: string }>(xs: T[]): T[] {
  let h = 2166136261;
  for (const c of today()) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const rnd = () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)) >>> 0) / 2 ** 32;
  const out = [...xs].sort((a, b) => a.key.localeCompare(b.key));
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** Today's round of stories: five, fixed all day; "More" moves to the next five, each once per round, then starts over. */
export function todaysStories(all: Story[], round: number): Story[] {
  const order = dayOrder(all);
  if (order.length <= PER_DAY) return order;
  const start = (round * PER_DAY) % order.length;
  return Array.from({ length: PER_DAY }, (_, i) => order[(start + i) % order.length]!);
}

export function storedRound(): number {
  const raw = localStorage.getItem(ROUND);
  const [day, n] = (raw ?? "").split(":");
  return day === today() ? Number(n) || 0 : 0;
}
export const saveRound = (n: number) => localStorage.setItem(ROUND, `${today()}:${n}`);

/** The full-screen stories show once a day, on the first app open. */
export const shownToday = () => localStorage.getItem(SEEN) === today();
export const markShown = () => localStorage.setItem(SEEN, today());
