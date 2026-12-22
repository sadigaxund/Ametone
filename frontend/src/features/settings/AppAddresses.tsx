import { useEffect, useState, type ReactNode } from "react";
import { KeyRound, Plus, RefreshCw, X } from "lucide-react";
import { Button, Input, SettingsRow, SortableHandle, StatusDot, Tooltip } from "my-you-eye";
import { ReorderList } from "@/app/ReorderList";
import { addAddress, moveAddress, pickAddress, removeAddress, useAddresses, type AddressCheck } from "@/api/addresses";
import { serverLink } from "@/api/server";
import { useConfig } from "@/app/configStore";
import { addressNote, resolveAddress } from "@/util/address";
import { getExtraHeaders } from "@/api/extraHeaders";
import type { KeyValueRow } from "my-you-eye";
import { AddressHeaders } from "./AddressHeaders";
import { Desc } from "./Desc";
import { InfoLabel } from "./InfoLabel";
import { ExtraHeaders, saveRowsToDevice } from "./ExtraHeaders";

/** The server's addresses in the Android app, tried from the top, the one in use highlighted. Add checks that the address
 *  leads to this server. */
export function AppAddresses({ title = "Proxies", info = "Other ways to the same server. The first that answers is used.", note, menu }: {
  title?: string; info?: string; note?: string;
  /** After Check Now. */
  menu?: ReactNode;
}) {
  const checks = useAddresses((s) => s.checks);
  const base = useAddresses((s) => s.base) || serverLink().base;
  const [list, setList] = useState(serverLink().addresses);
  const [open, setOpen] = useState<string | null>(null); // whose Extra Headers show
  const [adding, setAdding] = useState(false);
  const [checking, setChecking] = useState(false);
  const publicUrl = useConfig((s) => s.config?.public_url) || "";
  const refresh = () => setList([...serverLink().addresses]);
  useEffect(() => void pickAddress().then(refresh), []);

  const checkNow = async () => {
    setChecking(true);
    await pickAddress();
    refresh();
    setChecking(false);
  };
  return (
    <div className="flex min-w-0 flex-col">
      <SettingsRow
        label={<InfoLabel info={info}>{title}</InfoLabel>}
        controlWidth="auto" description={note && <Desc>{note}</Desc>}
      >
        <span className="flex items-center gap-1">
        <Tooltip content="Check Now">
          <Button variant="ghost" size="icon-sm" loading={checking} aria-label="Check Now" onClick={() => void checkNow()}>
            <RefreshCw aria-hidden />
          </Button>
        </Tooltip>
        {menu}
        </span>
      </SettingsRow>
      <div className="flex min-w-0 flex-col gap-2 pb-3">
        <ReorderList
          label="Proxies"
          items={list}
          getKey={(u) => u}
          getLabel={(u) => u}
          onGrab={() => setOpen(null)}
          onReorder={(from, to) => { moveAddress(from, to); refresh(); }}
          className="gap-2"
          renderItem={(u, { handleProps }) => (
            <Item url={u} open={open === u} onOpen={(on) => setOpen(on ? u : null)} check={checks[u]} inUse={u === base} handle={<SortableHandle handleProps={handleProps} />}
              onRemove={list.length > 1 ? () => { removeAddress(u); refresh(); } : undefined} />
          )}
        />
        {adding ? (
          <AddForm initial={publicUrl && !list.includes(publicUrl) ? publicUrl : ""} onDone={() => { setAdding(false); refresh(); }} />
        ) : (
          <Button type="button" variant="dashed-row" size="row" onClick={() => setAdding(true)}>
            <Plus aria-hidden /> Add Proxy
          </Button>
        )}
      </div>
    </div>
  );
}

/** A row; its key button opens that address's Extra Headers under it. */
function Item({ open, onOpen, ...p }: { open: boolean; onOpen: (on: boolean) => void; url: string; check?: AddressCheck; inUse: boolean; handle: React.ReactNode; onRemove?: () => void }) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <Row {...p} headersOpen={open} onHeaders={() => onOpen(!open)} />
      {open && <AddressHeaders url={p.url} onDone={() => onOpen(false)} />}
    </div>
  );
}

function Row({ url, check, inUse, handle, onRemove, headersOpen, onHeaders }: { headersOpen: boolean; onHeaders: () => void; url: string; check?: AddressCheck; inUse: boolean; handle: React.ReactNode; onRemove?: () => void }) {
  const state = !check || check.ok === null ? "Not checked yet" : check.ok ? `Answers in ${check.ms} ms` : (check.error ?? "Not answering");
  return (
    <div
      className={`flex h-11 min-w-0 select-none items-center gap-2 rounded-ui border ps-1 pe-1 [-webkit-touch-callout:none] ${inUse ? "border-primary bg-primary-soft" : "border-border bg-surface"}`}
      title={`${inUse ? "In use. " : ""}${state}`}
    >
      <span className="flex shrink-0">{handle}</span>
      <StatusDot size="sm" variant={!check || check.ok === null ? "neutral" : check.ok ? "success" : "danger"} aria-label={state} />
      <span className="min-w-0 flex-1 truncate text-sm">{url}</span>
      <span className={`shrink-0 text-xs tabular-nums ${check?.ok === false ? "text-danger" : "text-muted"}`}>
        {!check || check.ok === null ? "" : check.ok ? `${check.ms} ms` : check.error === "Another server" ? "Other" : "Down"}
      </span>
      <Button variant="ghost" size="icon-sm" pressed={headersOpen} onPressedChange={onHeaders} aria-label={`Extra headers of ${url}`}>
        <KeyRound aria-hidden className={Object.keys(getExtraHeaders(url)).length ? "text-primary" : undefined} />
      </Button>
      {onRemove && (
        <Button variant="ghost" size="icon-sm" aria-label={`Remove ${url}`} onClick={onRemove}>
          <X aria-hidden />
        </Button>
      )}
    </div>
  );
}

function AddForm({ initial, onDone }: { initial: string; onDone: () => void }) {
  const [text, setText] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [rows, setRows] = useState<KeyValueRow[]>([]);
  const add = async () => {
    setBusy(true);
    setError("");
    const address = resolveAddress(text);
    saveRowsToDevice(address, rows); // before the check: the server may sit behind a login proxy
    const problem = await addAddress(address);
    setBusy(false);
    if (problem) setError(problem);
    else onDone();
  };
  return (
    <div className="flex min-w-0 flex-col gap-2 rounded-ui border border-border p-2">
      <Input
        size="sm" autoFocus autoComplete="off" inputMode="url" aria-label="New address" placeholder="e.g. music.example.com"
        value={text} onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter") void add(); if (e.key === "Escape") onDone(); }}
      />
      <ExtraHeaders rows={rows} onChange={setRows} />
      <p className={`m-0 min-h-4 text-xs ${error ? "text-danger" : "text-muted"}`}>{error || addressNote(text) || "It is checked first: it must lead to this server."}</p>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={onDone}>Cancel</Button>
        <Button size="sm" loading={busy} disabled={!text.trim()} onClick={() => void add()}>Add Proxy</Button>
      </div>
    </div>
  );
}
