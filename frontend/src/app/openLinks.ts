// Share links reaching the app (docs/plan.md 26): from Android (the web page's Open in the App, "Open with", the share
// sheet: ametone-android MainActivity hands the address to `window.ametoneOpenLink` and keeps the one it was started
// with for `AmetoneLinks.pending()`), and from Import's link field everywhere. A share link opens its guest page in
// the Library; anything else is not ours.
import { REMOTE_PAGE } from "./appBuild";
import { desktop } from "./desktop";
import { navigate } from "./router";
import { parseShareLink, shareAddress } from "@/features/guest/link";
import { onOwnServer } from "@/features/guest/ownLink";
import { paths } from "@/features/library/route";

/** Can this page talk to another server? The apps, the web client and the desktop app can (its own server's CSP lets
 *  its window reach others, app.py CSP_DESKTOP); a page a server serves to browsers may only reach that server, so
 *  there a link opens as its own web page instead (your own server's go through the Library first: the link may be
 *  your own). */
export const linksInPage = REMOTE_PAGE || !!desktop;

/** Open a share link found in `text` as its guest page. False: no share link in it. */
export function openShareLink(text: string): boolean {
  const l = parseShareLink(text);
  if (!l) return false;
  if (!linksInPage && !onOwnServer(l)) window.location.assign(shareAddress(l));
  else navigate(paths.link(l));
  return true;
}

type Links = { pending?: () => Promise<{ url?: string | null }> };
const native = () => (globalThis as { Capacitor?: { Plugins?: { AmetoneLinks?: Links } } }).Capacitor?.Plugins?.AmetoneLinks;

export function installOpenLinks() {
  (window as { ametoneOpenLink?: (url: string) => boolean }).ametoneOpenLink = openShareLink;
  void native()?.pending?.().then((r) => { if (r?.url) openShareLink(r.url); }).catch(() => {});
}
