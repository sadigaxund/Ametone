// Server addresses typed without a scheme (address fields: sign-in, servers, Public Address).

const LOCAL = /^(localhost|\d{1,3}(\.\d{1,3}){3}|\[[0-9a-f:]+\]|[^.]+|.+\.(local|lan|home|internal))$/i;

/**
 * The address to use for what was typed: kept as typed when it has a scheme; otherwise https://, except for a bare
 * IP address, localhost, a one-word name or a .local / .lan / .home / .internal name (home servers rarely have
 * https), which get http://. Trailing slashes go. "" stays "".
 */
export function resolveAddress(typed: string): string {
  const t = typed.trim().replace(/\/+$/, "");
  if (!t || /^[a-z][a-z0-9+.-]*:\/\//i.test(t)) return t;
  const host = t.split(/[/?#]/)[0]!.replace(/:\d+$/, "");
  return `${LOCAL.test(host) ? "http" : "https"}://${t}`;
}

/** The line under an address field when the address used differs from what was typed. */
export function addressNote(typed: string): string {
  const r = resolveAddress(typed);
  return r && r !== typed.trim().replace(/\/+$/, "") ? `Uses ${r}` : "";
}
