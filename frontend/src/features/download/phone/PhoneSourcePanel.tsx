import { useEffect, useMemo, useState } from "react";
import type { SelectionContext } from "@/stores/selection";
import type { PhoneRow } from "@/features/library/select/otherActions";
import { ArrowRight, FileAudio, Music, Search, Smartphone } from "lucide-react";
import { Button, EmptyState, Input, SegmentedControl } from "my-you-eye";
import { phonePlugin, type PhoneAudio } from "@/api/local/native";
import { isPhoneLibrary } from "@/api/server";
import { musicFolderPath } from "@/api/local/library";
import { toastError } from "@/app/toast";
import { DeleteAfterSwitch } from "./DeleteAfterSwitch";
import { PhoneAudioRow } from "./PhoneAudioRow";
import { ImportCard } from "../source/ImportCard";
import { SourceSearchCard } from "../source/SourceSearchCard";
import { useConfig } from "@/app/configStore";
import { openPhoneFile, reviewPhoneFiles } from "./phoneImport";

const ALL_KEY = "ametone.phoneSearch.all";

/**
 * Import in the Android app (docs/plan.md 15.4), the cards of mock A (owner, 2026-12-06), in the computer's order
 * (owner, 2026-12-08): Search (This Phone: all audio on the phone, searched like a source's results; without
 * access it asks for it instead of showing a disabled field), then Files (the system picker, Delete After Import). One file opens in the editor; several ask: Add as They Are or Review One by One.
 */
export function PhoneSourcePanel() {
  const p = phonePlugin();
  const [access, setAccess] = useState("");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PhoneAudio[] | null>(null);
  const [busy, setBusy] = useState(false);
  // Asked, and Android said no without a prompt (refused before, or a Samsung Dual App copy): its settings page.
  const [refused, setRefused] = useState(false);
  // Music (Android's music, without recordings) or All Audio (owner, 2026-12-08); remembered on this device.
  const [all, setAll] = useState(() => localStorage.getItem(ALL_KEY) === "1");
  useEffect(() => {
    // Again whenever the app comes back on screen: after allowing it in Android's settings, the search shows at once.
    const check = () => void p?.audioAccess().then((r) => { setAccess(r.state); if (r.state === "granted") setRefused(false); }).catch(() => setAccess("denied"));
    check();
    const onShow = () => { if (document.visibilityState === "visible") check(); };
    document.addEventListener("visibilitychange", onShow);
    return () => document.removeEventListener("visibilitychange", onShow);
  }, [p]);

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try { await fn(); } catch (e) { toastError(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); }
  };
  // Files already in the Music Folder are in the library: left out of the search.
  const exclude = async () => { const f = await musicFolderPath(); return f ? [f] : []; };
  const search = (everything = all) => run(async () => setResults((await p!.listAudio({ query: query.trim(), exclude: await exclude(), all: everything })).files));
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
  const choose = () => run(async () => {
    const { files } = await p!.pickAudio({ multiple: true });
    if (files.length === 1) await openPhoneFile(files[0]!);
    else if (files.length > 1) await reviewPhoneFiles(files);
  });
  const granted = access === "granted";
  // Several can be picked (mock S1): each file is a row whose id is its uri; adding them looks again.
  const rows: PhoneRow[] = useMemo(() => (results ?? []).map((r) => ({ ...r, id: r.uri })), [results]);
  const ctx: SelectionContext = { kind: "phone", list: rows, inPlaylistId: null, manualPlaylists: [], after: () => void search() };
  // The server's sources have their own Search card above (owner, 2026-12-08): this one is named for the phone.
  const serverSearch = useConfig((s) => !!s.config?.sources?.length);
  const filesInfo = isPhoneLibrary()
    ? "A file you pick is copied into your Music Folder with the details you give it. Several at once: add them as they are, or review them one by one."
    : "A file you pick goes to the server with its details and effects. Several at once: add them as they are, or review them one by one.";
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <SourceSearchCard />
      <ImportCard title={serverSearch ? "This Phone" : "Search"} label="Search this phone" info="Music already on this phone, outside your Music Folder. Pick a track to import it.">
        {!granted ? (
          <div className="flex flex-col items-center gap-3 py-1 text-center">
            <p className="m-0 text-sm text-muted">
              {refused
                ? "Android did not let Ametone read your music. Allow Music and Audio in Ametone's app settings, then come back."
                : "Search the songs already on this phone (Downloads, other apps' folders) and import them. Android asks once whether Ametone may read them."}
            </p>
            {refused && p?.openAppSettings ? (
              <Button variant="primary" className="w-full" onClick={() => void p.openAppSettings!().catch(() => undefined)}>Open App Settings</Button>
            ) : (
              <Button variant="primary" className="w-full" loading={busy} onClick={() => void allow()}><Search aria-hidden /> Allow Access to Music</Button>
            )}
          </div>
        ) : (
          <>
            <Input
              value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search this phone"
              placeholder="Title, artist, album or file name"
              leading={<Smartphone aria-hidden className="size-4 text-muted" />}
              onKeyDown={(e) => { if (e.key === "Enter") void search(); }}
              trailing={
                <span className="flex">
                  <Button type="button" variant="secondary" size="icon-sm" loading={busy} aria-label="Search this phone" onClick={() => void search()}><ArrowRight aria-hidden /></Button>
                </span>
              }
            />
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
        )}
      </ImportCard>
      <ImportCard title="Files" info={filesInfo}>
        <Button variant="secondary" className="w-full" disabled={busy} onClick={() => void choose()}><FileAudio aria-hidden /> Choose Files</Button>
        <DeleteAfterSwitch className="w-full justify-between" />
      </ImportCard>
    </div>
  );
}
