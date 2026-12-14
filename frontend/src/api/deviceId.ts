// This device's id, sent with a sign-in so Signed-In Devices has one entry per device: Android's own in the app, else a
// random one in storage. It never signs anyone in.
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
