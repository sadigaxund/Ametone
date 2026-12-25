// The time studied, on this device: seconds and finished rounds per day, and seconds per hour of the day.
import { create } from "zustand";

interface Day { s: number; r: number; h: Record<number, number> }
type Log = Record<string, Day>;

const KEY = "ametone.study.log";
const KEEP_DAYS = 400;
const DAY = 86_400_000;
const BEST_OVER_DAYS = 30;
const BEST_FROM_S = 3600; // an hour studied before a best time is named

const two = (n: number) => String(n).padStart(2, "0");
export const dayKey = (at: Date | number) => {
  const d = new Date(at);
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
};
/** Noon of the day `back` days ago: safe from clock changes. */
const noon = (back: number) => {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - back, 12);
};

function read(): Log {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "{}") as Log;
  } catch {
    return {};
  }
}

export const useStudyLog = create<{ days: Log }>(() => ({ days: read() }));

function change(at: number, fn: (d: Day) => Day) {
  const k = dayKey(at), days = useStudyLog.getState().days;
  const next = { ...days, [k]: fn(days[k] ?? { s: 0, r: 0, h: {} }) };
  const oldest = dayKey(Date.now() - KEEP_DAYS * DAY);
  for (const d of Object.keys(next)) if (d < oldest) delete next[d];
  useStudyLog.setState({ days: next });
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* this session only */
  }
}

/** Studied from one moment to another, split where an hour (and so a day) ends. */
export function addTime(from: number, to: number) {
  while (from < to) {
    const hour = new Date(from);
    hour.setMinutes(60, 0, 0);
    const end = Math.min(to, hour.getTime()), s = (end - from) / 1000, h = new Date(from).getHours();
    change(from, (d) => ({ ...d, s: d.s + s, h: { ...d.h, [h]: (d.h[h] ?? 0) + s } }));
    from = end;
  }
}
export const addRound = (at: number) => change(at, (d) => ({ ...d, r: d.r + 1 }));

export const today = (days: Log): Day => days[dayKey(Date.now())] ?? { s: 0, r: 0, h: {} };

/** Days in a row with a minute or more; today counts once there is one. */
export function streak(days: Log): number {
  const did = (back: number) => (days[dayKey(noon(back))]?.s ?? 0) >= 60;
  let n = did(0) ? 1 : 0;
  for (let b = 1; did(b); b++) n++;
  return n;
}

/** The two hours in a row with the most time over the last 30 days, or null while there is too little to say. */
export function bestHour(days: Log): number | null {
  const h = Array<number>(24).fill(0), from = dayKey(noon(BEST_OVER_DAYS - 1));
  for (const [k, d] of Object.entries(days)) if (k >= from) for (const [i, s] of Object.entries(d.h)) h[Number(i)]! += s;
  if (h.reduce((a, b) => a + b, 0) < BEST_FROM_S) return null;
  const pair = h.map((s, i) => s + h[(i + 1) % 24]!);
  return pair.indexOf(Math.max(...pair));
}

/** Seconds per day of this week, Monday first. */
export function week(days: Log): { s: number; today: boolean; day: Date }[] {
  const now = (new Date().getDay() + 6) % 7;
  return Array.from({ length: 7 }, (_, i) => {
    const day = noon(now - i);
    return { s: days[dayKey(day)]?.s ?? 0, today: i === now, day };
  });
}
