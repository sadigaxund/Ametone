import { useEffect, useMemo, useState, type ReactNode } from "react";
import type { SelectionContext } from "@/stores/selection";
import type { PhoneRow } from "@/features/library/select/PhoneBar";
import { ArrowRight, Music, Search, Smartphone } from "lucide-react";
import { Button, EmptyState, Input, SegmentedControl } from "my-you-eye";
import { phonePlugin, type PhoneAudio } from "@/api/local/native";
import { NO_FOLDER_PICKER, usePickers } from "@/api/local/pickers";
import { isPhoneLibrary } from "@/api/server";
import { musicFolderPath } from "@/api/local/library";
import { useConfig } from "@/app/configStore";
import { toastFail } from "@/app/toastFail";
import { PhoneAudioRow } from "./PhoneAudioRow";
import { openPhoneFile } from "./phoneImport";
import { openLink } from "../source/actions";
import { looksLikeLink } from "../source/search";

const ALL_KEY = "ametone.phoneSearch.all";

/** The id of the This Phone entry in Import's source picker (a server source never has this id). */
export const PHONE_SOURCE = "@phone";
export const PHONE_INFO = "Music already on this phone, outside your Music Folder. Pick a track to import it.";

export interface PhoneSearch {
  /** The app has the native plugin: This Phone is an entry of the source picker. */
  available: boolean;
  /** The search field, or (without access) the ask for it in the field's place. */
  field: ReactNode;
  /** Music / All Audio and the results; nothing without access. */
  below: ReactNode;
}

/** This Phone as a source in Import's Search card (PHN-29). Without access it asks for it. Music or All Audio is
 *  remembered on this device; switching searches again in place. */
export function usePhoneSearch(active: boolean): PhoneSearch {
  const p = phonePlugin();
  const stuck = usePickers((x) => x.noFolder) && isPhoneLibrary(); // nowhere to copy a found file to
  const [access, setAccess] = useState("");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PhoneAudio[] | null>(null);
  const [busy, setBusy] = useState(false);
  // Asked, and Android said no without a prompt (refused before, or a Samsung Dual App copy): its settings page.
  const [refused, setRefused] = useState(false);
  const [all, setAll] = useState(() => localStorage.getItem(ALL_KEY) === "1");
  useEffect(() => {
    if (!p) return;
    // Again whenever the app comes back on screen: after allowing it in Android's settings, the search shows at once.
    const check = () => void p.audioAccess().then((r) => { setAccess(r.state); if (r.state === "granted") setRefused(false); }).catch(() => setAccess("denied"));
    check();
    const onShow = () => { if (document.visibilityState === "visible") check(); };
    document.addEventListener("visibilitychange", onShow);
    return () => document.removeEventListener("visibilitychange", onShow);
  }, [p]);

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try { await fn(); } catch (e) { toastFail("Could not read the phone's music", "Phone search failed", e); } finally { setBusy(false); }
  };
  // Files already in the Music Folder are in the library: left out of the search.
  const exclude = async () => { const f = await musicFolderPath(); return f ? [f] : []; };
  const search = (everything = all) => run(async () => setResults((await p!.listAudio({ query: query.trim(), exclude: await exclude(), all: everything })).files));
  // A link is no search of the phone: it goes to the source it belongs to.
  const submit = () => {
    if (!looksLikeLink(query.trim())) return void search();
    openLink(query.trim());
    if (useConfig.getState().config?.sources?.length) setQuery("");
  };
  const pickKind = (v: "music" | "all") => {
    const everything = v === "all";
    setAll(everything);
    try { localStorage.setItem(ALL_KEY, everything ? "1" : "0"); } catch { /* this session only */ }
    if (results) void search(everything);
  };
  const allow = () => run(async () => {
    const r = await p!.requestAudioAccess();
    setAccess(r.state);
    setRefused(r.state !== "granted");
    if (r.state === "granted") setResults((await p!.listAudio({ query: "", exclude: await exclude(), all })).files);
  });
  // Several can be picked: each file is a row whose id is its uri; adding them looks again.
  const rows: PhoneRow[] = useMemo(() => (results ?? []).map((r) => ({ ...r, id: r.uri })), [results]);
  if (!p || !active) return { available: !!p, field: null, below: null };

  const ctx: SelectionContext = { kind: "phone", list: rows, inPlaylistId: null, manualPlaylists: [], after: () => void search() };
  if (access !== "granted") {
    return {
      available: true, below: null,
      field: (
        <div className="flex flex-col items-center gap-3 py-1 text-center">
          <p className="m-0 text-sm text-muted">
            {stuck ? `${NO_FOLDER_PICKER} Connect to a server to import music.` : refused
              ? "Android did not let Ametone read your music. Allow Music and Audio in Ametone's app settings, then come back."
              : "Search the songs already on this phone and import them. Android asks once whether Ametone may read them."}
          </p>
          {refused && p.openAppSettings && !stuck ? (
            <Button variant="primary" className="w-full" onClick={() => void p.openAppSettings!().catch(() => undefined)}>Open App Settings</Button>
          ) : (
            <Button variant="primary" className="w-full" loading={busy} disabled={stuck} onClick={() => void allow()}><Search aria-hidden /> Allow Access to Music</Button>
          )}
        </div>
      ),
    };
  }
  return {
    available: true,
    field: (
      <Input
        value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search this phone"
        placeholder="Title, artist, album or file name"
        leading={<Smartphone aria-hidden className="size-4 text-muted" />}
        onKeyDown={(e) => { if (e.key === "Enter") submit(); }}
        trailing={
          <span className="flex">
            <Button type="button" variant="secondary" size="icon-sm" loading={busy} aria-label="Search this phone" onClick={submit}><ArrowRight aria-hidden /></Button>
          </span>
        }
      />
    ),
    below: (
      <>
        <SegmentedControl<"music" | "all">
          size="sm" fullWidth aria-label="What to search" value={all ? "all" : "music"} onValueChange={pickKind}
          options={[{ value: "music", label: "Music" }, { value: "all", label: "All Audio" }]}
        />
        {results && results.length === 0 && <EmptyState icon={<Music aria-hidden />} title="No music found" description={query ? "Nothing matches those words." : all ? "No audio files on this phone." : "No music on this phone. All Audio also lists recordings and other sounds."} />}
        {results && results.length > 0 && (
          <div role="list" aria-label="This phone's music" className="flex min-w-0 flex-col">
            {rows.map((r, i) => <PhoneAudioRow key={r.id} r={r} index={i} ctx={ctx} onSelect={() => void run(() => openPhoneFile(r))} />)}
          </div>
        )}
      </>
    ),
  };
}
