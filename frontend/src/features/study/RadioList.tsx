import { useEffect, useState } from "react";
import { Input } from "my-you-eye";
import { ListRow } from "./ListRow";
import { setStudyPrefs, useStudyPrefs } from "./prefs";
import { searchStations, type Found } from "./radio";
import { pickSound } from "./sound";
import { allStations, isPreset, PRESETS, type Station } from "./stations";

const TYPING_MS = 400;

/** The five stations, yours after them, and a search in the open Radio Browser list. A tap plays a station and picks it. */
export function RadioList() {
  const { station, stations } = useStudyPrefs();
  const [text, setText] = useState("");
  const [found, setFound] = useState<{ for: string; rows: Found[] | null }>({ for: "", rows: [] });
  const q = text.trim();
  useEffect(() => {
    if (q.length < 2) return;
    const stop = new AbortController();
    const t = setTimeout(() => {
      searchStations(q, stop.signal)
        .then((rows) => setFound({ for: q, rows }))
        .catch(() => { if (!stop.signal.aborted) setFound({ for: q, rows: null }); });
    }, TYPING_MS);
    return () => { clearTimeout(t); stop.abort(); };
  }, [q]);
  const pick = (s: Station) => pickSound({ station: { id: s.id, name: s.name, url: s.url } });
  const remove = (s: Station) => setStudyPrefs({ stations: stations.filter((x) => x.id !== s.id), ...(station.id === s.id ? { station: PRESETS[0]! } : {}) });
  const searching = q.length >= 2, waiting = searching && found.for !== q;
  const rows = searching ? (found.rows ?? []) : allStations(stations);
  const note = waiting && !rows.length ? "Searching"
    : searching && !waiting && !found.rows ? "The station list can't be reached"
    : searching && !waiting && !rows.length ? "No station found" : "";
  return (
    <>
      <Input aria-label="Search stations" placeholder="Search stations" value={text} onChange={(e) => setText(e.target.value)} />
      <ul aria-label={searching ? "Stations found" : "Stations"} className="m-0 mt-2 h-64 list-none overflow-y-auto p-0">
        {note && <li className="px-2.5 py-2 text-sm text-muted" aria-live="polite">{note}</li>}
        {rows.map((s) => <ListRow key={s.id} name={s.name} about={"about" in s ? s.about : undefined} on={station.id === s.id} onPick={() => pick(s)} onRemove={searching || isPreset(s) ? undefined : () => remove(s)} />)}
      </ul>
    </>
  );
}
