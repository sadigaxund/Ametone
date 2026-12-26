// A track's last saves, newest first; an arrow brings an old value back (LIB-76).
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Check, History, Undo2 } from "lucide-react";
import { Button, DialogFooter, EmptyState, Image, Skeleton, Tooltip } from "my-you-eye";
import { mediaUrl, trackHistory, type HistoryEntry } from "@/api";
import { useFxPresets } from "@/stores/fxPresets";
import { FIELD_NAMES, fieldName, textOf, whenText, type HistoryChange } from "./historyText";
import { TAB_BOX } from "./tall";

interface Props {
  /** The library track; none for a song that is not in the library yet. */
  id?: number;
  /** Is the value back already? */
  isNow: (c: HistoryChange) => boolean;
  /** Can this kind be brought back here? The cut and the effects only in the editor. */
  can: (c: HistoryChange) => boolean;
  /** In the editor a value goes into the card at once; else it waits for Save. */
  onBack: (cs: HistoryChange[]) => void;
  /** The footer of a library song's window. */
  save?: { n: number; run: () => Promise<unknown>; cancel: () => void };
}

const sameDay = (e: HistoryEntry) => `${e.at}${e.who}`;

function Value({ c, side, old }: { c: HistoryChange; side: "old" | "new"; old?: boolean }) {
  const { doc } = useFxPresets();
  const v = c[side], look = `min-w-0 truncate ${old ? "text-muted" : "font-medium"}`;
  if (c.field === "cover") {
    return v ? <Image src={mediaUrl(`/covers/${String(v)}?s=96`)} alt={old ? "Before" : "After"} aspect="square" radius="sm" className="size-8 shrink-0" /> : <span className={look}>{old ? "None" : "New Picture"}</span>;
  }
  return <span className={look}>{textOf(c.field, v, doc)}</span>;
}

export function HistoryTab({ id, isNow, can, onBack, save }: Props) {
  const { data, isPending, isError } = useQuery({ queryKey: ["details", "history", id], queryFn: () => trackHistory(id!), enabled: id !== undefined, gcTime: 0, staleTime: 0 });
  const [saving, setSaving] = useState(false);
  const arrow = (label: string, cs: HistoryChange[]) => {
    const able = cs.filter(can), done = able.length > 0 && able.every(isNow);
    const button = (
      <Button type="button" variant="ghost" size="icon-sm" aria-label={label} disabled={!able.length || done} className="shrink-0" onClick={() => onBack(able.filter((c) => !isNow(c)))}>
        {done ? <Check aria-hidden /> : <Undo2 aria-hidden />}
      </Button>
    );
    return able.length ? button : <Tooltip content="Only in the editor"><span className="shrink-0">{button}</span></Tooltip>;
  };
  return (
    <div className={TAB_BOX}>
      <div className="min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain">
        {id !== undefined && isPending ? (
          <div className="flex flex-col gap-4 pt-2">{[1, 2, 3].map((k) => <Skeleton key={k} shape="rect" className="h-4 w-48 rounded-ui-sm" />)}</div>
        ) : !data?.length ? (
          <div className="grid h-full place-items-center">
            <EmptyState icon={<History aria-hidden />} title={isError ? "Could Not Load the History" : "No Edits Yet"} description={isError ? "The server did not answer. Close this and try again." : "The last 10 saves of a library track show up here, with what each one changed."} />
          </div>
        ) : data.map((e, i) => (
          <section key={`${i}${sameDay(e)}`} aria-label={whenText(e.at)} className="pb-1">
            <div className="flex h-9 items-center gap-2 border-b border-border pl-3 text-sm">
              <b className="shrink-0 font-semibold">{whenText(e.at)}</b><span className="min-w-0 flex-1 truncate text-xs text-muted">{e.who}</span>
              {arrow("Bring back everything from before this save", e.what)}
            </div>
            <ul className="m-0 list-none p-0 pt-1">
              {e.what.map((c) => (
                <li key={c.field} data-history={c.field} className="flex min-h-9 items-center gap-2 pl-3 text-sm">
                  <span className="w-16 shrink-0 truncate text-xs text-muted @md:w-24">{fieldName(c.field)}</span>
                  <span className="flex min-w-0 flex-1 items-center gap-2">
                    <Value c={c} side="old" old /><ArrowRight aria-hidden className="size-3.5 shrink-0 text-muted" /><Value c={c} side="new" />
                  </span>
                  {arrow(`Bring back the ${FIELD_NAMES[c.field] ?? fieldName(c.field)} from before`, [c])}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      {save && (
        <DialogFooter className="mt-4 shrink-0 flex-row items-center justify-end">
          <Button type="button" variant="ghost" onClick={save.cancel}>Cancel</Button>
          <Button type="button" variant="primary" disabled={!save.n} loading={saving} onClick={() => { setSaving(true); void save.run().finally(() => setSaving(false)); }}>Save{save.n ? ` ${save.n}` : ""}</Button>
        </DialogFooter>
      )}
    </div>
  );
}
