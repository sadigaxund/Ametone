// Search Details for one song: the words, the match, what the button at the bottom takes over, detail by detail.
import { useState } from "react";
import { Check, ChevronDown, Search as Glass, SearchX } from "lucide-react";
import { Button, DialogFooter, EmptyState, Input, ProgressRing, Skeleton } from "my-you-eye";
import type { DetailsFound, FillMode, FoundSong, SongAsked, SongChoices } from "@/api";
import { fmtDuration } from "@/util/format";
import { ModeList, OptionList, Two } from "./Choices";
import { Cover, DetailRows, RowsLoading } from "./DetailRows";
import { rememberName, useTagNames } from "./names";
import { choose, rowsOf, withMode, type DetailRow, type Mine } from "./plan";
import { TAB_BOX } from "./tall";
import { useSearch, wordsOf } from "./useSearch";

interface Props {
  song: SongAsked;
  mine: Mine;
  /** "Use" in the editor and in a song opened from several, "Save" for a library song. */
  verb: "Use" | "Save";
  /** What the list of several chose, and what was chosen for this song. */
  mode?: FillMode;
  picks?: SongChoices;
  had?: DetailsFound;
  /** The editor's song: its search stays when the window closes. */
  keep?: string;
  onTake: (rows: DetailRow[], mine: Mine, picks: SongChoices, found: DetailsFound) => Promise<unknown> | void;
  onCancel: () => void;
}

const under = (m: FoundSong) => [m.artists.join(", "), m.album, m.length ? fmtDuration(m.length) : ""].filter(Boolean).join(" · ");

function Match({ found, busy, onPick }: { found: DetailsFound | null; busy: boolean; onPick: (m: FoundSong) => void }) {
  const m = found?.match;
  const look = "flex min-w-0 items-center gap-3 rounded-ui bg-secondary px-3 py-2.5 text-fg";
  if (busy && !m) {
    return (
      <div className={look} aria-hidden>
        <Skeleton shape="rect" className="size-11 shrink-0 rounded-ui-sm" />
        <span className="flex flex-1 flex-col gap-2 py-1"><Skeleton shape="rect" className="h-3 w-36 rounded-ui-sm" /><Skeleton shape="rect" className="h-3 w-52 max-w-full rounded-ui-sm" /></span>
      </div>
    );
  }
  if (!m) return null;
  return (
    <OptionList
      label="Other Matches"
      options={found!.matches.map((x) => ({ key: x.id, a: x.note ? `${x.title} (${x.note})` : x.title, b: under(x), on: x.id === m.id, onSelect: () => x.id !== m.id && onPick(x) }))}
      trigger={
        <button type="button" data-match className={`focus-ring cursor-pointer ${look}`}>
          <Cover src={found!.answers.Cover?.[0]?.thumb} /><Two strong a={m.title} b={under(m)} /><ChevronDown aria-hidden className="size-4 shrink-0 text-muted" />
        </button>
      }
    />
  );
}

export function SearchTab({ song, mine, verb, mode = "fill", picks: first = {}, had, keep, onTake, onCancel }: Props) {
  const { phase, done, found, mineCover, text, picks, run, set } = useSearch(song, had, first, keep);
  const setPicks = (to: (p: SongChoices) => SongChoices) => set((s) => ({ picks: to(s.picks) }));
  const [saving, setSaving] = useState(false);
  const { names, keys } = useTagNames();
  const busy = phase === "busy", nothing = phase === "done" && !Object.keys(found?.answers ?? {}).length;
  const own = mineCover && song.track ? { ...mine, cover: mineCover } : mine;
  const rows = rowsOf(found, own, mode, picks, names, keys);
  const n = rows.filter((r) => r.on).length;
  const search = (more: Partial<SongAsked> = {}) => { setPicks((p) => ({ mode: p.mode })); void run(song, more); };
  const go = () => { if (text.trim()) search(text.trim() === wordsOf(song) && song.title.trim() ? {} : { q: text.trim() }); };
  const take = async () => {
    setSaving(true);
    try { await onTake(rows, own, picks, found!); } finally { setSaving(false); }
  };
  const failed = found?.failed.length ?? 0;
  return (
    <div className={TAB_BOX}>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3">
        <form onSubmit={(e) => { e.preventDefault(); go(); }}>
          <Input
            size="md" value={text} placeholder="Title and artist" aria-label="Search for" autoFocus={phase === "blank"} enterKeyHint="search" onChange={(e) => set({ text: e.target.value })}
            trailing={<Button type="submit" variant="ghost" size="icon-sm" aria-label="Search" disabled={!text.trim()}><Glass aria-hidden /></Button>}
          />
        </form>
        {phase === "blank" || nothing ? (
          <div className="grid min-h-0 flex-1 place-items-center">
            {phase === "blank"
              ? <EmptyState icon={<Glass aria-hidden />} title="Which Song Is It?" description="This track has no title yet. Type a title, and the artist if you know it." />
              : found?.why === "No source answered"
                ? <EmptyState icon={<SearchX aria-hidden />} title="No Source Answered" description="They may be busy, or the server has no internet. Search again in a while." />
                : <EmptyState icon={<SearchX aria-hidden />} title="Nothing Found" description="No source knows a song by these words. Change them and search again." />}
          </div>
        ) : (
          <>
            <Match found={found} busy={busy} onPick={(match) => search({ match })} />
            <div className="flex h-10 shrink-0 items-center gap-2.5 rounded-ui bg-secondary pl-3 pr-2 text-sm tabular-nums" aria-live="polite">
              {busy ? <ProgressRing value={(done / 3) * 100} size="sm" label="Searching" /> : <Check aria-hidden className="size-[1.125rem] shrink-0 text-success" />}
              <span className="truncate">{busy ? `${done} of 3 sources` : failed ? `${3 - failed} of 3 sources answered` : "3 sources"}</span>
              <ModeList mode={picks.mode ?? mode} disabled={busy} onChange={(m) => setPicks((p) => withMode(p, m))} />
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain" style={{ maskImage: "linear-gradient(to bottom, #000 calc(100% - 1.5rem), transparent)" }}>
              {busy && !found ? <RowsLoading /> : (
                <DetailRows
                  rows={rows} busy={busy} keys={keys} onChoose={(f, c) => setPicks((p) => choose(p, f, c))}
                  onName={(f, name) => { rememberName(f, name); setPicks((p) => choose(p, f, { name })); }}
                />
              )}
            </div>
          </>
        )}
      </div>
      <DialogFooter className="mt-4 shrink-0 flex-row items-center justify-end">
        <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>
        <Button type="button" variant="primary" disabled={!n} loading={saving} onClick={() => void take()}>{verb}{n ? ` ${n}` : ""}</Button>
      </DialogFooter>
    </div>
  );
}
