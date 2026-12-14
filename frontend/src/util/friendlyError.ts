/**
 * Toasts show our own sentences only (docs/spec TST-01), so this is just the network mapper: a browser's
 * "failed to fetch" becomes a plain sentence. Anything else passes unchanged and is never raw error text.
 */
export function friendlyError(raw: unknown): string {
  const msg = String(raw ?? "");
  if (/NetworkError|Failed to fetch|fetch resource/i.test(msg)) return "Connection error, check your network";
  return msg;
}
