// What the system hands to the app. The desktop: an audio file. Android (`window.ametoneOpenLink`, `ametoneOpenFile`, `AmetoneLinks.pending()`): share links open
// their guest page, also from Import's link field, any other link shared to the app opens in Import (takeLink.ts), and
// an audio file plays (openedFile.ts).
import { REMOTE_PAGE } from "./appBuild";
import { desktop } from "./desktop";
import { navigate } from "./router";
import { parseShareLink, shareAddress } from "@/features/guest/link";
import { onOwnServer } from "@/features/guest/ownLink";
import { takeFile } from "@/features/player/openedFile";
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

type Links = { pending?: () => Promise<{ url?: string | null; text?: string | null; file?: string | null }> };
const native = () => (globalThis as { Capacitor?: { Plugins?: { AmetoneLinks?: Links } } }).Capacitor?.Plugins?.AmetoneLinks;

export function installOpenLinks() {
  if (desktop) {
    desktop.onFile?.(() => takeFile("desktop"));
    void desktop.fileWaiting?.().then((yes) => yes && takeFile("desktop"));
    return;
  }
  const w = window as { ametoneOpenLink?: (url: string) => boolean; ametoneOpenText?: (text: string) => boolean; ametoneOpenFile?: (uri: string) => boolean };
  w.ametoneOpenLink = openShareLink;
  const text = (t: string) => void import("./takeLink").then((m) => m.takeSharedText(t));
  w.ametoneOpenText = (t) => { text(t); return true; };
  w.ametoneOpenFile = (uri) => { takeFile(uri); return true; };
  void native()?.pending?.().then((r) => { if (r?.url) openShareLink(r.url); if (r?.text) text(r.text); if (r?.file) takeFile(r.file); }).catch(() => {});
}
