import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { APP_BUILD } from "./app/appBuild"; // first: marks the page as the app before anything reads it
import "./app/fontScale"; // the phone's Font Size as a zoom of the whole page, before the first paint
import "./styles/fonts.css";
import "./styles/theme.css";
import "./styles/app.css";
import { App } from "./app/App";
import { GUEST } from "./app/guest";
import { GuestApp } from "./features/guest/GuestApp";
import { ErrorBoundary } from "./app/ErrorBoundary";

// A picture shows once it has loaded (app.css hides it until then), so a cover that is not there never flashes the
// browser's broken-image icon before the fallback takes its place (my-you-eye's Image renders the <img> until it
// fails; noted in .dev/port/my-you-eye-notes.md).
document.addEventListener("load", (e) => { if (e.target instanceof HTMLImageElement) e.target.dataset.loaded = ""; }, true);
import { registerServiceWorker } from "./app/registerSw";
import { startOffline } from "./features/offline/sync";
import { takeSharedLink } from "./app/shareTarget";
import { applyStartView } from "./features/library/startView";
import { applyUiScale } from "./app/uiScale";
import { PHONE, serverLink, setServerLink } from "./api/server";
import { phoneDoc } from "./api/local/db";
import { watchAddresses } from "./api/addresses";
import { pushExtraHeaders } from "./api/extraHeaders";
import "./features/player/addressMove";
import { installAndroidBack } from "./app/androidBack";
import { installOpenLinks } from "./app/openLinks";

applyUiScale(); // before the first paint, so the UI never jumps size
// The Android app opens on the phone's own library until a server is connected (docs/plan.md phase 9).
if (APP_BUILD && !serverLink().base) setServerLink({ base: PHONE });
// The app: use the first of the server's addresses that answers (docs/plan.md 17.6).
if (APP_BUILD) pushExtraHeaders(); // before the first request to any address
watchAddresses();
if (APP_BUILD) void phoneDoc(); // the phone's folders and upload links are read synchronously later (docs/plan.md 9c)
if (!APP_BUILD && !GUEST) takeSharedLink(); // a link shared to the installed app opens the Import tab (before the router reads the hash)
if (!GUEST) applyStartView(); // the Library view chosen in Settings › Display

const root = document.getElementById("root");
if (!root) throw new Error("#root missing");
createRoot(root).render(
  <StrictMode>
    <ErrorBoundary>
      {GUEST ? <GuestApp /> : <App />}
    </ErrorBoundary>
  </StrictMode>,
);

if (!APP_BUILD && !GUEST) registerServiceWorker();
// The Android app has no service worker; the offline engine still keeps copies, played by the player itself
// (features/offline/appCopy.ts). It plans nothing in the phone's own library (filesHere).
if (APP_BUILD) startOffline();
if (APP_BUILD) installAndroidBack(); // the native Back asks the page first
if (APP_BUILD) installOpenLinks(); // share links handed over by Android open their guest page
// Waydroid (the Android test box): its WebView draws text inside a backdrop-blurred layer at about half size (fractional
// screen scale 1.125, Mesa GPU), so the blur is off there (app.css). Real phones keep it.
if (/WayDroid/i.test(navigator.userAgent)) document.documentElement.dataset.waydroid = "";
