// The Android app passes the phone's Font Size, applied as my-you-eye's --scale, so text, gaps and boxes grow together.
// Media queries use the initial font size, so the phone layout stays. Not set anywhere else.
const scale = (window as { ametoneFontScale?: number }).ametoneFontScale;
if (typeof scale === "number" && Number.isFinite(scale) && scale > 0 && scale !== 1) {
  document.documentElement.style.setProperty("--scale", String(Math.min(2, Math.max(0.8, scale))));
}
export {};
