// This device for shared playback: an id per browser tab (two tabs are two devices), a name and a kind. The Android
// and desktop apps have one page each, so their id is kept for good: a page the system reloaded (Android may stop a
// backgrounded app) is still the same device, never "another device" with this device's name.
import { APP_BUILD } from "@/app/appBuild";
import { desktop } from "@/app/desktop";

const NAME_KEY = "ametone.device.name";
const TAB_KEY = "ametone.device.tab";

function makeId(): string {
  return crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

/** Stays the same across reloads of this tab (sessionStorage), new in every other tab; in the apps, for good. */
export function deviceId(): string {
  try {
    const store = APP_BUILD || desktop ? localStorage : sessionStorage;
    let id = store.getItem(TAB_KEY);
    if (!id) store.setItem(TAB_KEY, (id = makeId()));
    return id;
  } catch {
    return (window as unknown as { __ytDev?: string }).__ytDev ??= makeId();
  }
}

export function deviceKind(): "desktop" | "phone" | "browser" {
  if (desktop) return "desktop";
  const mobile = (navigator as unknown as { userAgentData?: { mobile?: boolean } }).userAgentData?.mobile ?? /Android|iPhone|iPad/i.test(navigator.userAgent);
  return mobile ? "phone" : "browser";
}

/** "Desktop App", "Firefox on Android"... unless named in Settings › Display. */
export function defaultName(): string {
  if (desktop) return "Desktop App";
  if (APP_BUILD) return "Android App";
  const ua = navigator.userAgent;
  const browser = /Firefox\//.test(ua) ? "Firefox" : /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "Browser";
  const os = /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iPhone" : /Mac OS/.test(ua) ? "Mac" : /Windows/.test(ua) ? "Windows" : /Linux/.test(ua) ? "Linux" : "";
  return os ? `${browser} on ${os}` : browser;
}

export function deviceName(): string {
  try {
    return localStorage.getItem(NAME_KEY)?.trim() || defaultName();
  } catch {
    return defaultName();
  }
}

export function setDeviceName(name: string) {
  try {
    if (name.trim()) localStorage.setItem(NAME_KEY, name.trim().slice(0, 60));
    else localStorage.removeItem(NAME_KEY);
  } catch {
    /* storage refused */
  }
}
