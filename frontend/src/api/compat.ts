// Client/server compatibility (SRV-34): the range of the server's `api` number this page works with (outside it
// CompatBanner says who needs the update), and `features`, whose absence hides what needs them.
import type { AppConfig } from "./config";

/** The server `api` numbers this page works with. Raise `max` with the server's number when this page is updated
 *  for it; raise `min` only when the page drops what older servers need. */
export const CLIENT_API = { min: 1, max: 1 };

/** Features every server had before the number existed (it sends no `features`; 3.12 and older). */
const BEFORE_NUMBER = ["trash", "pairing", "import-check", "uploads"];

export type Compat = "ok" | "server-old" | "app-old" | "owner-old" | "owner-new";

export function compatOf(c: AppConfig | null): Compat {
  if (!c || (c.library?.mode === "phone" && !c.processing)) return "ok"; // the phone's own library: no server
  const n = typeof c.api === "number" ? c.api : 1; // before the number: API 1
  if (n < CLIENT_API.min) return "server-old";
  if (n > CLIENT_API.max) return "app-old";
  return c.owner_compat === "owner-old" || c.owner_compat === "owner-new" ? c.owner_compat : "ok";
}

/** Does the server have this addition (backend api.FEATURES)? */
export function hasFeature(c: AppConfig | null, name: string): boolean {
  if (!c) return false;
  return (Array.isArray(c.features) ? c.features : BEFORE_NUMBER).includes(name);
}
