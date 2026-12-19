import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight, KeyRound, Plus, RefreshCw } from "lucide-react";
import { Button, SettingsRow, SortableHandle, StatusDot, Tooltip } from "my-you-eye";
import { ReorderList } from "@/app/ReorderList";
import { checkServers, getServers, putServers, serversKey, type ServerEntry, type ServerInput } from "@/api";
import { useConfig } from "@/app/configStore";
import { toastError } from "@/app/toast";
import { toastFail } from "@/app/toastFail";
import { InfoLabel } from "./InfoLabel";
import { ServerEditor } from "./ServerEditor";

const keepSecrets = (list: ServerEntry[]): ServerInput[] => list.map((s) => ({ url: s.url, headers: s.headers.map((h) => ({ name: h.name, value: h.value })) }));

/** The library server's addresses, tried from the top, each tested every minute, the one in use highlighted. Click a row
 *  to edit it, drag to reorder. */
export function ServerList() {
  const qc = useQueryClient();
  const load = useConfig((s) => s.load);
  const { data } = useQuery({ queryKey: serversKey, queryFn: getServers, refetchInterval: 30_000 });
  const [editing, setEditing] = useState<string | null>(null); // a url, or "new"
  const [checking, setChecking] = useState(false);
  const list = data?.servers ?? [];
  const locked = !!data?.locked;

  const save = async (next: ServerInput[]) => {
    try {
      qc.setQueryData(serversKey, await putServers(next));
      // Then once the addresses were looked at: their health, and the config everything else goes by (the Library tab,
      // the sign-in row), which the page otherwise loads only at its start.
      void checkServers().then((d) => { qc.setQueryData(serversKey, d); return load(); }).catch(() => {});
      return true;
    } catch (e) {
      toastFail("Could not save the proxies", "Save servers failed", e);
      return false;
    }
  };
  const checkNow = async () => {
    setChecking(true);
    try {
      qc.setQueryData(serversKey, await checkServers());
      await load();
    } catch {
      toastError("Could not check the proxies");
    } finally {
      setChecking(false);
    }
  };
  const move = (from: number, to: number) => {
    const next = [...list];
    const [m] = next.splice(from, 1);
    next.splice(to, 0, m!);
    qc.setQueryData<typeof data>(serversKey, (d) => d && { ...d, servers: next }); // the new order shows with the drop
    void save(keepSecrets(next)).then((ok) => { if (!ok) qc.setQueryData<typeof data>(serversKey, (d) => d && { ...d, servers: list }); });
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
    <Tooltip content="Check Now">
      <Button variant="ghost" size="icon-sm" loading={checking} aria-label="Check Now" onClick={() => void checkNow()}>
        <RefreshCw aria-hidden />
      </Button>
    </Tooltip>
  );
  // One child of the section, so no rule falls between the Servers row and its list.
  return (
    <div className="flex min-w-0 flex-col">
      <SettingsRow
        label={<InfoLabel info={locked ? "Set by the REMOTE_URLS environment variable." : "Other ways to the same server. The first that answers is used."}>Proxies</InfoLabel>}
        controlWidth="auto"
      >
        {check}
      </SettingsRow>
      <div className="flex min-w-0 flex-col gap-2 pb-3">
        <ReorderList
          label="Proxies"
          items={list}
          getKey={(s) => s.url}
          getLabel={(s) => s.url}
          onGrab={() => setEditing(null)}
          onReorder={locked ? () => {} : move}
          className="gap-2"
          renderItem={(s, { handleProps }) =>
            editing === s.url ? editorFor(s) : <Row s={s} handle={locked ? null : <SortableHandle handleProps={handleProps} />} onOpen={locked ? undefined : () => setEditing(s.url)} />
          }
        />
        {editing === "new" && editorFor(null)}
        {!locked && editing !== "new" && (
          <Button type="button" variant="dashed-row" size="row" onClick={() => setEditing("new")}>
            <Plus aria-hidden /> Add Proxy
          </Button>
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
