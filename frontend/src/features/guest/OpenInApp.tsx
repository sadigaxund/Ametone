import { useState } from "react";
import { X } from "lucide-react";
import { Button, Tooltip } from "my-you-eye";
import { Logo } from "@/app/Logo";

const APP_ID = "io.github.sadigaxund.ametone";
const HIDDEN = "ametone.open-in-app.hidden";

/** An Android browser (not the app's own WebView): the only place the strip shows (A1, owner 2026-12-09). */
const androidBrowser = () => /Android/i.test(navigator.userAgent) && !/\bwv\b/.test(navigator.userAgent);

/** Opens the app on this link, or its Google Play page when it is not installed (an explicit-package intent, so
 *  Android asks no one else). The link goes over as `ametone://open?u=<address>`. */
function intentUrl(): string {
  const play = `https://play.google.com/store/apps/details?id=${APP_ID}`;
  const u = encodeURIComponent(location.origin + location.pathname);
  return `intent://open?u=${u}#Intent;scheme=ametone;package=${APP_ID};S.browser_fallback_url=${encodeURIComponent(play)};end`;
}

/** A1: a strip across the top of the shared page on Android: Ametone, Open, and × hides it for this visit. A page
 *  cannot tell whether the app is installed, so it always shows there (docs/plan.md 26). */
export function OpenInApp() {
  const [hidden, setHidden] = useState(() => !androidBrowser() || sessionStorage.getItem(HIDDEN) === "1");
  if (hidden) return null;
  const hide = () => {
    sessionStorage.setItem(HIDDEN, "1");
    setHidden(true);
  };
  return (
    <div className="mb-4 flex items-center gap-3 rounded-ui border border-border bg-surface-opaque py-2 pl-3 pr-1.5">
      <Logo className="size-8 shrink-0" />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold">Ametone</span>
        <span className="block truncate text-xs text-muted">Listen in the app, with your own player</span>
      </span>
      <Button variant="secondary" size="sm" onClick={() => { location.href = intentUrl(); }}>Open</Button>
      <Tooltip content="Hide">
        <Button variant="ghost" size="icon-sm" aria-label="Hide" onClick={hide}><X aria-hidden /></Button>
      </Tooltip>
    </div>
  );
}
