import { useState } from "react";
import { addressNote, resolveAddress } from "@/util/address";
import { Trash2 } from "lucide-react";
import { Button, Input, StatusDot } from "my-you-eye";
import { testServer, type ServerCheck, type ServerEntry, type ServerInput } from "@/api";
import { InfoLabel } from "./InfoLabel";

interface Props {
  /** The address being edited, or null for Add Server. */
  entry: ServerEntry | null;
  /** Store the list with this entry; true when stored. */
  onSave: (input: ServerInput) => Promise<boolean>;
  onRemove?: () => void;
  onCancel: () => void;
  /** Saved and it answered: close. */
  onDone: () => void;
}

/**
 * One server opened in place: the address, then that server's own Cloudflare Access pair (optional), and the test
 * result with Remove / Cancel / Save & Test right under the fields. Esc cancels.
 */
export function ServerEditor({ entry, onSave, onRemove, onCancel, onDone }: Props) {
  const [url, setUrl] = useState(entry?.url ?? "");
  const [id, setId] = useState(entry?.access_id ?? "");
  const [secret, setSecret] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ServerCheck | null>(null);

  const input = (): ServerInput => ({
    url: resolveAddress(url),
    access_id: id.trim(),
    // Nothing typed keeps the stored secret; clearing the ID clears both.
    access_secret: secret ? secret : id.trim() ? undefined : "",
  });

  const saveAndTest = async () => {
    setBusy(true);
    try {
      const value = input();
      const check = await testServer(value).catch((e: unknown) => ({ ok: false, ms: null, error: e instanceof Error ? e.message : String(e) }));
      setResult(check);
      if ((await onSave(value)) && check.ok) setTimeout(onDone, 900);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="flex min-w-0 flex-col gap-3 rounded-ui border border-primary bg-surface p-3"
      onKeyDown={(e) => {
        if (e.key === "Escape") onCancel();
        if (e.key === "Enter" && !busy && url.trim()) void saveAndTest();
      }}
    >
      <label className="flex min-w-0 flex-col gap-1 text-xs text-muted">
        Address
        <Input size="sm" autoFocus={!entry} value={url} placeholder="e.g. music.example.com" onChange={(e) => setUrl(e.target.value)} autoComplete="off" />
        {addressNote(url) && <span>{addressNote(url)}</span>}
      </label>
      <div className="flex min-w-0 flex-col gap-1">
        {/* Titled with "(Optional)" and its meaning behind the (i) (owner, 2026-12-06): the side note read as a label
            of the secret field. */}
        <div className="flex min-w-0 items-center text-xs text-muted">
          <InfoLabel info="Only when this server sits behind Cloudflare Access: the service token's Client ID and Client Secret, sent with every request to this address only. Leave both empty otherwise.">
            Cloudflare Access (Optional)
          </InfoLabel>
        </div>
        <div className="grid min-w-0 gap-2 sm:grid-cols-2">
          <Input size="sm" aria-label="Access client ID" placeholder="Client ID" value={id} onChange={(e) => setId(e.target.value)} autoComplete="off" />
          <Input
            size="sm" type="password" aria-label="Access client secret" autoComplete="new-password"
            placeholder={entry?.has_secret ? "Saved" : "Client Secret"} value={secret} onChange={(e) => setSecret(e.target.value)}
          />
        </div>
      </div>
      <div className="flex min-w-0 flex-wrap items-center justify-end gap-2">
        <span className="flex min-w-0 basis-full items-center gap-2 text-xs sm:me-auto sm:basis-auto" aria-live="polite">
          {result ? (
            <>
              <StatusDot size="sm" variant={result.ok ? "success" : "danger"} />
              <span className={result.ok ? "text-success" : "text-danger"}>{result.ok ? `Answered in ${result.ms} ms` : result.error}</span>
            </>
          ) : (
            <span className="text-muted">{entry ? "" : "Not tested yet"}</span>
          )}
        </span>
        {/* A red-text ghost button when my-you-eye has a ghost danger tone (my-you-eye#140). */}
        {onRemove && (
          <Button variant="ghost" size="sm" aria-label="Remove this server" onClick={onRemove}>
            <Trash2 aria-hidden /> <span className="max-sm:hidden">Remove</span>
          </Button>
        )}
        <Button variant="secondary" size="sm" onClick={onCancel}>Cancel</Button>
        <Button variant="primary" size="sm" loading={busy} disabled={!url.trim()} onClick={() => void saveAndTest()}>Save &amp; Test</Button>
      </div>
    </div>
  );
}
