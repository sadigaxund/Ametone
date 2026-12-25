// Radio stations from the open Radio Browser list, asked by the page itself. Nothing but the typed words is sent.
import type { Station } from "./stations";

const HOSTS = ["de1", "de2", "fi1", "all"];
const LIMIT = 40;
const WAIT_MS = 6000;

export interface Found extends Station { about: string }
interface Row { stationuuid: string; name: string; url_resolved: string; hls: number; codec?: string; bitrate?: number; country?: string; votes?: number; homepage?: string }

/** SomaFM does not allow other apps. */
const allowed = (r: Row) => !/soma\s*fm/i.test(`${r.name} ${r.url_resolved} ${r.homepage ?? ""}`);

let good = 0; // the host that answered last
async function ask(query: string, signal: AbortSignal): Promise<Row[]> {
  let last: unknown;
  for (let i = 0; i < HOSTS.length; i++) {
    const at = (good + i) % HOSTS.length;
    try {
      const r = await fetch(`https://${HOSTS[at]}.api.radio-browser.info/json/stations/search?${query}`, { signal: AbortSignal.any([signal, AbortSignal.timeout(WAIT_MS)]), referrerPolicy: "no-referrer", credentials: "omit" });
      if (!r.ok) throw new Error(String(r.status));
      good = at;
      return (await r.json()) as Row[];
    } catch (e) {
      if (signal.aborted) throw e;
      last = e;
    }
  }
  throw last;
}

/** Stations by name or by kind of music ("lofi"), the most liked first. */
export async function searchStations(text: string, signal: AbortSignal): Promise<Found[]> {
  const q = (field: string) => new URLSearchParams({ [field]: text.trim(), hidebroken: "true", is_https: "true", order: "votes", reverse: "true", limit: String(LIMIT) }).toString();
  const rows = (await Promise.all([ask(q("name"), signal), ask(q("tag"), signal)])).flat();
  const seen = new Set<string>();
  return rows
    .filter((r) => !r.hls && r.name?.trim() && r.url_resolved?.startsWith("https://") && allowed(r) && !seen.has(r.url_resolved) && seen.add(r.url_resolved))
    .sort((a, b) => (b.votes ?? 0) - (a.votes ?? 0))
    .slice(0, LIMIT)
    .map((r) => ({ id: r.stationuuid, name: r.name.trim(), url: r.url_resolved, about: [r.country, r.bitrate ? `${r.bitrate} kbps` : ""].filter(Boolean).join(" · ") }));
}
