// The last Stats report on this device (owner 2026-12-11, VIS-25): a first open shows it at once and the server's
// fresh one replaces it. Kept per server and account, so it never shows for another; stories are for one day, so an
// older day's are left out.
import type { Stats, StatsRange } from "@/api";
import { serverHome } from "@/api/server";
import { useConfig } from "@/app/configStore";

const KEY = "ametone.stats.last";

interface Kept {
  who: string;
  day: string;
  reports: Partial<Record<StatsRange, Stats>>;
}

const today = () => new Date().toLocaleDateString("en-CA");

/** Whose report this is: the server and the signed-in account (the owner's, for a library on another server). */
function who(): string | null {
  const c = useConfig.getState().config;
  if (!c) return null;
  const auth = c.library?.mode === "remote" ? c.owner_auth : c.auth;
  return `${c.server_id ?? serverHome()}|${auth?.enabled ? (auth.user?.id ?? "") : ""}`;
}

function read(): Kept | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Kept) : null;
  } catch {
    return null;
  }
}

/** The last report for `range` on this device, or undefined (another server or account, or none yet). */
export function lastReport(range: StatsRange): Stats | undefined {
  const w = who(), kept = read();
  const r = w && kept?.who === w ? kept.reports[range] : undefined;
  if (!r || !kept) return undefined;
  return kept.day === today() ? r : { ...r, stories: [] };
}

/** Remember the server's report for the next first open. */
export function keepReport(range: StatsRange, data: Stats) {
  const w = who();
  if (!w) return;
  const kept = read();
  const day = today();
  // Another server, account or day starts over: only reports of the same day and owner are kept together.
  const reports = kept && kept.who === w && kept.day === day ? kept.reports : {};
  try {
    localStorage.setItem(KEY, JSON.stringify({ who: w, day, reports: { ...reports, [range]: data } } satisfies Kept));
  } catch {
    /* storage full or off: the next first open waits for the server, as before */
  }
}
