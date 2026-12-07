import { useEffect, useState } from "react";
import { Plus, RefreshCw, X } from "lucide-react";
import { Button, Input, SettingsRow, SortableHandle, SortableList, StatusDot } from "my-you-eye";
import { addAddress, moveAddress, pickAddress, removeAddress, useAddresses, type AddressCheck } from "@/api/addresses";
import { serverLink } from "@/api/server";
import { useConfig } from "@/app/configStore";
import { addressNote, resolveAddress } from "@/util/address";
import { Desc } from "./Desc";

/**
 * The server's addresses in the Android app (docs/plan.md 17.6): tried from the top, the one in use highlighted, the
 * same look as the desktop's Servers list (ServerList.tsx). Add checks that the address leads to this server.
 */
export function AppAddresses() {
  const checks = useAddresses((s) => s.checks);
  const base = useAddresses((s) => s.base) || serverLink().base;
  const [list, setList] = useState(serverLink().addresses);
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
        label="Server Addresses" controlWidth="auto"
        description={<Desc>Tried from the top; highlighted is in use. Add the server's other address (at home, or its public one) and the app switches when one stops answering.</Desc>}
      >
        <Button variant="ghost" size="sm" loading={checking} onClick={() => void checkNow()}>
          <RefreshCw aria-hidden /> Check Now
        </Button>
      </SettingsRow>
      <div className="flex min-w-0 flex-col gap-2 pb-3">
        <SortableList
          label="Server addresses"
          items={list}
          getKey={(u) => u}
          getLabel={(u) => u}
          onReorder={(from, to) => { moveAddress(from, to); refresh(); }}
          className="gap-2"
          renderItem={(u, { handleProps }) => (
            <Row url={u} check={checks[u]} inUse={u === base} handle={<SortableHandle handleProps={handleProps} />}
              onRemove={list.length > 1 ? () => { removeAddress(u); refresh(); } : undefined} />
          )}
        />
        {adding ? (
          <AddForm initial={publicUrl && !list.includes(publicUrl) ? publicUrl : ""} onDone={() => { setAdding(false); refresh(); }} />
        ) : (
          // Dashed "add another" look: no such Button variant yet (sadigaxund/my-you-eye#141).
          <button
            type="button" onClick={() => setAdding(true)}
            className="flex h-8 min-w-0 cursor-pointer items-center justify-center gap-2 rounded-ui border border-dashed border-border text-sm text-muted hover:bg-surface-hover hover:text-fg focus-visible:outline-2 focus-visible:outline-ring"
          >
            <Plus aria-hidden className="size-4" /> Add Address
          </button>
        )}
      </div>
    </div>
  );
}

function Row({ url, check, inUse, handle, onRemove }: { url: string; check?: AddressCheck; inUse: boolean; handle: React.ReactNode; onRemove?: () => void }) {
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
  const add = async () => {
    setBusy(true);
    setError("");
    const problem = await addAddress(resolveAddress(text));
    setBusy(false);
    if (problem) setError(problem);
    else onDone();
  };
  return (
    <div className="flex min-w-0 flex-col gap-2 rounded-ui border border-border p-2">
      <Input
        size="sm" autoFocus autoComplete="off" inputMode="url" aria-label="New address" placeholder="music.example.com or 192.168.1.20:8000"
        value={text} onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter") void add(); if (e.key === "Escape") onDone(); }}
      />
      <p className={`m-0 min-h-4 text-xs ${error ? "text-danger" : "text-muted"}`}>{error || addressNote(text) || "It is checked first: it must lead to this server."}</p>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={onDone}>Cancel</Button>
        <Button size="sm" loading={busy} disabled={!text.trim()} onClick={() => void add()}>Add Address</Button>
      </div>
    </div>
  );
}
