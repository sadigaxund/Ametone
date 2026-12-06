import { useEffect, useState } from "react";
import { ArrowRight, FileAudio, Music, Search, Smartphone } from "lucide-react";
import { Button, EmptyState, FormField, Input, MediaRow } from "my-you-eye";
import { phonePlugin, type PhoneAudio } from "@/api/local/native";
import { isPhoneLibrary } from "@/api/server";
import { musicFolderPath } from "@/api/local/library";
import { toastError } from "@/app/toast";
import { DeleteAfterSwitch } from "./DeleteAfterSwitch";
import { openPhoneFile, reviewPhoneFiles } from "./phoneImport";

const time = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;

/**
 * Import in the Android app (docs/plan.md 15.4): the This Phone source (all audio on the phone, searched like a
 * source's results) and the system picker. One file opens in the editor; several go straight into the library.
 */
export function PhoneSourcePanel() {
  const p = phonePlugin();
  const [access, setAccess] = useState("");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PhoneAudio[] | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { void p?.audioAccess().then((r) => setAccess(r.state)).catch(() => setAccess("denied")); }, [p]);

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try { await fn(); } catch (e) { toastError(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); }
  };
  // Files already in the Music Folder are in the library: left out of the search.
  const exclude = async () => { const f = await musicFolderPath(); return f ? [f] : []; };
  const search = () => run(async () => setResults((await p!.listAudio({ query: query.trim(), exclude: await exclude() })).files));
  const allow = () => run(async () => {
    const r = await p!.requestAudioAccess();
    setAccess(r.state);
    if (r.state === "granted") setResults((await p!.listAudio({ query: "", exclude: await exclude() })).files);
  });
  const choose = () => run(async () => {
    const { files } = await p!.pickAudio({ multiple: true });
    if (files.length === 1) await openPhoneFile(files[0]!);
    else if (files.length > 1) await reviewPhoneFiles(files);
  });
  const granted = access === "granted";

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <FormField label="Search This Phone">
        <Input
          value={query} onChange={(e) => setQuery(e.target.value)} disabled={!granted}
          placeholder={granted ? "Title, artist, album or file name" : "Allow access to music first"}
          leading={<Smartphone aria-hidden className="size-4 text-muted" />}
          onKeyDown={(e) => { if (e.key === "Enter" && granted) void search(); }}
          trailing={
            <span className="flex" hidden={!granted}>
              <Button type="button" variant="secondary" size="icon-sm" loading={busy} aria-label="Search this phone" onClick={() => void search()}><ArrowRight aria-hidden /></Button>
            </span>
          }
        />
      </FormField>
      <div className="flex flex-wrap items-center gap-2">
        {!granted && <Button variant="primary" size="sm" loading={busy} onClick={() => void allow()}><Search aria-hidden /> Allow Access to Music</Button>}
        <Button variant="secondary" size="sm" disabled={busy} onClick={() => void choose()}><FileAudio aria-hidden /> Choose Files</Button>
          <DeleteAfterSwitch className="ml-auto" />
      </div>
      {results && results.length === 0 && <EmptyState icon={<Music aria-hidden />} title="No music found" description={query ? "Nothing matches those words." : "No audio files on this phone."} />}
      {results && results.length > 0 && (
        <div role="list" aria-label="This phone's music" className="flex min-w-0 flex-col">
          {results.map((r) => (
            <MediaRow
              key={r.uri} title={r.title || r.name} subtitle={[r.artist, r.where].filter(Boolean).join(" · ")}
              fallbackIcon={<Music aria-hidden />} meta={time(r.duration)} onSelect={() => void run(() => openPhoneFile(r))}
            />
          ))}
        </div>
      )}
      {!results && (
        <p className="m-0 text-sm text-muted">
          {isPhoneLibrary() ? "A file you pick is copied into your Music Folder with the details you give it." : "A file you pick goes to the server with its details and effects."} Several at once go straight into the library.
        </p>
      )}
    </div>
  );
}
