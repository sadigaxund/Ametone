import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight, KeyRound, Plus, RefreshCw } from "lucide-react";
import { Button, SettingsRow, SortableHandle, SortableList, StatusDot, Tooltip } from "my-you-eye";
import { checkServers, getServers, putServers, serversKey, type ServerEntry, type ServerInput } from "@/api";
import { toastError } from "@/app/toast";
import { Desc } from "./Desc";
import { ServerEditor } from "./ServerEditor";

const keepSecrets = (list: ServerEntry[]): ServerInput[] => list.map((s) => ({ url: s.url, headers: s.headers.map((h) => ({ name: h.name, value: h.value })) }));

/**
 * Library server addresses (Settings rework): tried from the top, every one tested each minute, the one in use
 * highlighted. Click a row to edit it in place (address and its own Extra Headers); drag to reorder.
 */
export function ServerList() {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: serversKey, queryFn: getServers, refetchInterval: 30_000 });
  const [editing, setEditing] = useState<string | null>(null); // a url, or "new"
  const [checking, setChecking] = useState(false);
  const list = data?.servers ?? [];
  const locked = !!data?.locked;

  const save = async (next: ServerInput[]) => {
    try {
      qc.setQueryData(serversKey, await putServers(next));
      setTimeout(() => void qc.invalidateQueries({ queryKey: serversKey }), 1500); // health arrives in the background
      return true;
    } catch (e) {
      toastError(e instanceof Error ? e.message : String(e));
      return false;
    }
  };
  const checkNow = async () => {
    setChecking(true);
    try {
      qc.setQueryData(serversKey, await checkServers());
    } catch {
      toastError("Check failed");
    } finally {
      setChecking(false);
    }
  };
  const move = (from: number, to: number) => {
    const next = [...list];
    const [m] = next.splice(from, 1);
    next.splice(to, 0, m!);
    void save(keepSecrets(next));
  };
  const editorFor = (entry: ServerEntry | null) => (
    <ServerEditor
      entry={entry}
      onCancel={() => setEditing(null)}
      onSave={async (input) => {
        const rest = keepSecrets(list);
        const next = entry ? rest.map((s) => (s.url === entry.url ? input : s)) : [...rest, input];
        return save(next);
      }}
      onRemove={entry ? async () => { if (await save(keepSecrets(list.filter((s) => s.url !== entry.url)))) setEditing(null); } : undefined}
      onDone={() => setEditing(null)}
    />
  );

  const check = (
    <Button variant="ghost" size="sm" loading={checking} onClick={() => void checkNow()}>
      <RefreshCw aria-hidden /> Check Now
    </Button>
  );
  // One child of the section, so no rule falls between the Servers row and its list.
  return (
    <div className="flex min-w-0 flex-col">
      <SettingsRow
        label="Servers" controlWidth="auto"
        description={<Desc>{locked ? "Set by the REMOTE_URLS environment variable." : "Highlighted is in use. Checked every minute."}</Desc>}
      >
        {check}
      </SettingsRow>
      <div className="flex min-w-0 flex-col gap-2 pb-3">
        <SortableList
          label="Server addresses"
          items={list}
          getKey={(s) => s.url}
          getLabel={(s) => s.url}
          onReorder={locked ? () => {} : move}
          className="gap-2"
          renderItem={(s, { handleProps }) =>
            editing === s.url ? editorFor(s) : <Row s={s} handle={locked ? null : <SortableHandle handleProps={handleProps} />} onOpen={locked ? undefined : () => setEditing(s.url)} />
          }
        />
        {editing === "new" && editorFor(null)}
        {!locked && editing !== "new" && (
          // Dashed "add another" look: no such Button variant yet (sadigaxund/my-you-eye#141).
          <button
            type="button" onClick={() => setEditing("new")}
            className="flex h-8 min-w-0 cursor-pointer items-center justify-center gap-2 rounded-ui border border-dashed border-border text-sm text-muted hover:bg-surface-hover hover:text-fg focus-visible:outline-2 focus-visible:outline-ring"
          >
            <Plus aria-hidden className="size-4" /> Add Server
          </button>
        )}
      </div>
    </div>
  );
}

function Row({ s, handle, onOpen }: { s: ServerEntry; handle: React.ReactNode; onOpen?: () => void }) {
  const state = s.ok === null ? "Not checked yet" : s.ok ? `Answers in ${s.ms} ms` : (s.error ?? "Not answering");
  const tip = `${s.in_use ? "In use. " : s.ok ? "Used if the ones above do not answer. " : ""}${state}`;
  return (
    <div
      className={`flex h-11 min-w-0 select-none items-center gap-2 rounded-ui border ps-1 pe-2 [-webkit-touch-callout:none] ${
        s.in_use ? "border-primary bg-primary-soft" : "border-border bg-surface"
      }`}
      title={tip}
    >
      {handle && <span className="flex shrink-0">{handle}</span>}
      <StatusDot size="sm" variant={s.ok === null ? "neutral" : s.ok ? "success" : "danger"} aria-label={state} />
      <button type="button" disabled={!onOpen} onClick={onOpen} className="flex h-full min-w-0 flex-1 cursor-pointer items-center gap-2 text-start text-sm disabled:cursor-default">
        <span className="min-w-0 flex-1 truncate">{s.url}</span>
        {s.headers.some((h) => h.set) && (
          <Tooltip content="Extra headers set">
            <KeyRound aria-label="Extra headers set" className="size-4 shrink-0 text-muted" />
          </Tooltip>
        )}
        <span className={`shrink-0 text-xs tabular-nums ${s.ok === false ? "text-danger" : "text-muted"}`}>
          {s.ok === null ? "" : s.ok ? `${s.ms} ms` : "Down"}
        </span>
        {onOpen && <ChevronRight aria-hidden className="size-4 shrink-0 text-muted" />}
      </button>
    </div>
  );
}
