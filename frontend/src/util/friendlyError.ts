const MAX_LEN = 220;

/**
 * Maps genuine URL-validation / network failures to a hint and caps the length
 * (app.js showError). Everything else is shown as-is so real failures are not masked.
 */
export function friendlyError(raw: unknown): string {
  const msg = String(raw ?? "");
  if (/NetworkError|Failed to fetch|fetch resource/i.test(msg)) return "Connection error — check your network";
  if (
    /non-empty string|Invalid domain|Could not extract video ID|Invalid video ID|Could not parse hostname|Failed to parse URL|not a recognized YouTube/i.test(msg)
  ) {
    return "That link doesn't look right. Check it and try again.";
  }
  const stripped = msg.replace(/^\s*\{?"?detail"?:?\s*"?/i, "").replace(/"?\}?\s*$/, "").trim() || msg;
  return stripped.length > MAX_LEN ? `${stripped.slice(0, MAX_LEN - 3)}…` : stripped;
}
