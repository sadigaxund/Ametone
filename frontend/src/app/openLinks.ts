// Share links reaching the app, from Android (`window.ametoneOpenLink`, `AmetoneLinks.pending()`) and Import's link field,
// open their guest page in the Library. Anything else is not handled here.
import { REMOTE_PAGE } from "./appBuild";
import { desktop } from "./desktop";
import { navigate } from "./router";
import { parseShareLink, shareAddress } from "@/features/guest/link";
import { onOwnServer } from "@/features/guest/ownLink";
import { paths } from "@/features/library/route";

/** Can this page talk to another server? The apps, the web client and the desktop app can (app.py CSP_DESKTOP). A page a
 *  server serves to browsers cannot, so there a link opens as its own web page. */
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
