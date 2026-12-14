import { Button } from "my-you-eye";

const APP_ID = "io.github.sadigaxund.ametone";

/** An Android browser (not the app's own WebView): the link it opens is for the Android app. */
const androidBrowser = () => /Android/i.test(navigator.userAgent) && !/\bwv\b/.test(navigator.userAgent);

/** Opens the app on this link, or its Google Play page when it is not installed (an explicit-package intent, so
 *  Android asks no one else). The link goes over as `ametone://open?u=<address>`. */
function intentUrl(): string {
  const play = `https://play.google.com/store/apps/details?id=${APP_ID}`;
  const u = encodeURIComponent(location.origin + location.pathname);
  return `intent://open?u=${u}#Intent;scheme=ametone;package=${APP_ID};S.browser_fallback_url=${encodeURIComponent(play)};end`;
}

/** SHR-27: at the right end of the shared page's header. A page cannot tell whether the app is installed, so it
 *  always shows in an Android browser. */
export function OpenInApp() {
  if (!androidBrowser()) return null;
  return <Button variant="secondary" size="sm" className="ml-auto shrink-0" onClick={() => { location.href = intentUrl(); }}>Open in App</Button>;
}
