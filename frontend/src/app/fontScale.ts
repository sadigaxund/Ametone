// The Android app passes the phone's Font Size (ametone-android AmetoneDisplayPlugin, with the WebView's own
// text-only zoom off). Applied as my-you-eye's --scale (the root font size), so text, gaps, icons and boxes grow
// together and nothing is cut short: on a 412 px phone at 130% the page lays out as a 317 px one. Media queries use
// the initial font size, so the phone layout stays the phone layout. Anywhere else this is not set and changes nothing.
const scale = (window as { ametoneFontScale?: number }).ametoneFontScale;
if (typeof scale === "number" && Number.isFinite(scale) && scale > 0 && scale !== 1) {
  document.documentElement.style.setProperty("--scale", String(Math.min(2, Math.max(0.8, scale))));
}
export {};
