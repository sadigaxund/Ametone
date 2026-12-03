import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { APP_BUILD } from "./app/appBuild"; // first: marks the page as the app before anything reads it
import "./styles/theme.css";
import "./styles/app.css";
import { App } from "./app/App";
import { ErrorBoundary } from "./app/ErrorBoundary";
import { registerServiceWorker } from "./app/registerSw";
import { takeSharedLink } from "./app/shareTarget";
import { applyStartView } from "./features/library/startView";
import { applyUiScale } from "./app/uiScale";

applyUiScale(); // before the first paint, so the UI never jumps size
if (!APP_BUILD) takeSharedLink(); // a link shared to the installed app opens the Import tab (before the router reads the hash)
applyStartView(); // the Library view chosen in Settings › Display

const root = document.getElementById("root");
if (!root) throw new Error("#root missing");
createRoot(root).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);

if (!APP_BUILD) registerServiceWorker(); // the app keeps its files itself
