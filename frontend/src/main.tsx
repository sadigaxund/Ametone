import { StrictMode } from "react";
import "./legacyKeys"; // first: copies saved settings to their new names before anything reads them
import { createRoot } from "react-dom/client";
import "./styles/theme.css";
import "./styles/app.css";
import { App } from "./app/App";
import { ErrorBoundary } from "./app/ErrorBoundary";
import { registerServiceWorker } from "./app/registerSw";
import { takeSharedLink } from "./app/shareTarget";
import { applyStartView } from "./features/library/startView";
import { applyUiScale } from "./app/uiScale";

applyUiScale(); // before the first paint, so the UI never jumps size
takeSharedLink(); // a link shared to the installed app opens the Download tab (before the router reads the hash)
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

registerServiceWorker();
