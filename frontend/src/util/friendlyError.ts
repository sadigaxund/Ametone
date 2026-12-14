/** A browser's network error as a plain sentence; anything else passes unchanged (TST-01). */
export function friendlyError(raw: unknown): string {
  const msg = String(raw ?? "");
  if (/NetworkError|Failed to fetch|fetch resource/i.test(msg)) return "Connection error, check your network";
  return msg;
}
