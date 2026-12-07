// Extra headers per server address in the app and the web client (docs/plan.md section 24, SET-39): kept on this
// device, sent with every request the page makes to that address; in the Android app the native AmetoneHeaders plugin
// adds them to the requests the WebView makes itself (audio, covers, the event stream). Values never leave the device.

const KEY = "ametone.extraHeaders";

type Store = Record<string, Record<string, string>>;
type Native = { set(o: { origin: string; headers: Record<string, string> }): Promise<unknown> };

const native = () => (globalThis as { Capacitor?: { Plugins?: { AmetoneHeaders?: Native } } }).Capacitor?.Plugins?.AmetoneHeaders;

/** scheme://host[:port] of an address ("" when it is not one). */
export function originOf(address: string): string {
  try {
    return new URL(address).origin;
  } catch {
    return "";
  }
}

function read(): Store {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "{}") as Store;
    return v && typeof v === "object" ? v : {};
  } catch {
    return {};
  }
}

/** The headers kept for an address (name to value). */
export const getExtraHeaders = (address: string): Record<string, string> => read()[originOf(address)] ?? {};

/** Headers to add to a request to `url` (its address's own; none for another). */
export const extraHeadersFor = (url: string): Record<string, string> => getExtraHeaders(url);

/** Keep this set for an address (empty removes it) and hand it to the native layer when there is one. */
export function setExtraHeaders(address: string, headers: Record<string, string>) {
  const origin = originOf(address);
  if (!origin) return;
  const all = read();
  if (Object.keys(headers).length) all[origin] = headers;
  else delete all[origin];
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    /* storage refused: this session only */
  }
  void native()?.set({ origin, headers }).catch(() => {});
}

/** At app start: hand every stored set to the native layer (it keeps them itself; this is cheap and repairs a reset). */
export function pushExtraHeaders() {
  const plugin = native();
  if (!plugin) return;
  for (const [origin, headers] of Object.entries(read())) void plugin.set({ origin, headers }).catch(() => {});
}
