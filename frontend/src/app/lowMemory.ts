// The Android app on a device with little memory (a TV stick), where the look, rain and a library together are too much.
/** Told by the app before the page's scripts run (AmetoneDisplayPlugin): the effects start off, each can be turned on. */
export const LOW_MEMORY = !!(window as { ametoneLowMemory?: boolean }).ametoneLowMemory;

if (LOW_MEMORY) document.documentElement.dataset.lowMemory = "";

/** Once per device: effects saved before it was known to be too small go off, for every account here (accountPrefs.ts). */
function effectsOffOnce() {
  if (localStorage.getItem("ametone.lowMemory")) return;
  for (const k of Object.keys(localStorage)) {
    if (k.endsWith("ametone.rain")) localStorage.removeItem(k);
    if (!k.endsWith("ametone.backdrop")) continue;
    try {
      localStorage.setItem(k, JSON.stringify({ ...(JSON.parse(localStorage.getItem(k) ?? "{}") as object), look: "none" }));
    } catch {
      localStorage.removeItem(k);
    }
  }
  localStorage.setItem("ametone.lowMemory", "1");
}
try {
  if (LOW_MEMORY) effectsOffOnce();
} catch {
  /* storage refused */
}

const KEY = "ametone.starting";
const SETTLED_MS = 20_000;

/** The last start was cut off within its first seconds: this one is without effects, once, so Settings can be reached. */
export const CUT_OFF = LOW_MEMORY && (() => {
  try {
    const was = localStorage.getItem(KEY) !== null;
    if (was) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, "1");
    return was;
  } catch {
    return false;
  }
})();

if (LOW_MEMORY) {
  // Settled, or left by the user: not cut off.
  const settled = () => localStorage.removeItem(KEY);
  setTimeout(settled, SETTLED_MS);
  document.addEventListener("visibilitychange", () => document.hidden && settled());
  window.addEventListener("pagehide", settled);
}
