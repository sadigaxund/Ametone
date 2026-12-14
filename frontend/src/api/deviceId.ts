// This device's own id, sent with a sign-in so Signed-In Devices keeps one entry per device (owner 2026-12-12). The
// Android app gets it from Android (the same after a reinstall; ametone-android AmetoneDisplayPlugin); browsers and the
// desktop app keep a random one in their storage, so cleared site data or a private window is a new device. It never
// signs anyone in, and nothing is measured to guess a device (no fingerprint).
const KEY = "ametone.device.id";

export function deviceId(): string {
  const native = (window as unknown as { ametoneDeviceId?: string }).ametoneDeviceId;
  if (native) return native;
  try {
    let id = localStorage.getItem(KEY);
    if (!id) {
      // getRandomValues also works on a plain http:// page, where randomUUID does not.
      id = `page-${Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("")}`;
      localStorage.setItem(KEY, id);
    }
    return id;
  } catch {
    return ""; // storage blocked: this sign-in has an entry of its own
  }
}
