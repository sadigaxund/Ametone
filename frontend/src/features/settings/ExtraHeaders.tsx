import { HeaderListEditor, type HeaderRow } from "@/components/local/HeaderListEditor";
import { getExtraHeaders, setExtraHeaders } from "@/api/extraHeaders";
import type { ServerEntry, ServerInput } from "@/api";
import { InfoLabel } from "./InfoLabel";

const SECRET = /secret|token|key|password|auth/i;
export const isSecretHeader = (name: string) => SECRET.test(name);

const PRESETS = [{ label: "Cloudflare Access", names: ["CF-Access-Client-Id", "CF-Access-Client-Secret"] }];

/** The label with its (i), then the list: one look for the desktop editor, the app's address list and its connect screen. */
export function ExtraHeaders({ rows, onChange }: { rows: HeaderRow[]; onChange: (rows: HeaderRow[]) => void }) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex min-w-0 items-center text-xs text-muted">
        <InfoLabel info="Sent with every request to this address only, for a server behind a login proxy such as Cloudflare Access. Kept on this device.">
          Extra Headers (Optional)
        </InfoLabel>
      </div>
      <HeaderListEditor rows={rows} onChange={onChange} presets={PRESETS} isSecret={isSecretHeader} addLabel="Header" />
    </div>
  );
}

/** The backend's stored headers of an address as rows (a secret one comes back without its value). */
export const rowsFromEntry = (entry: ServerEntry | null): HeaderRow[] =>
  (entry?.headers ?? []).map((h) => ({ name: h.name, value: h.value ?? "", saved: h.value === null && h.set }));

/** Rows as the backend takes them: a saved, untouched secret is null (keep); nameless or empty rows are left out. */
export function headersInput(rows: HeaderRow[]): ServerInput["headers"] {
  return rows
    .filter((r) => r.name.trim() && (r.value || r.saved))
    .map((r) => ({ name: r.name.trim(), value: r.value || null }));
}

/** This device's stored headers of an address as rows (app and web client): secrets show as saved, never their value. */
export const rowsFromDevice = (address: string): HeaderRow[] =>
  Object.entries(getExtraHeaders(address)).map(([name, value]) =>
    isSecretHeader(name) ? { name, value: "", saved: true } : { name, value });

/** Store rows for an address on this device; an empty secret keeps the stored value of that name. */
export function saveRowsToDevice(address: string, rows: HeaderRow[]) {
  const old = getExtraHeaders(address);
  const next: Record<string, string> = {};
  for (const r of rows) {
    const name = r.name.trim();
    const value = r.value || (r.saved ? old[name] : "") || "";
    if (name && value) next[name] = value;
  }
  setExtraHeaders(address, next);
}
