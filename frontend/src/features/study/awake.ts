import { APP_BUILD } from "@/app/appBuild";

let el: HTMLAudioElement | null = null;

/** One second of silence as a WAV file. */
function silence(): string {
  const rate = 8000, v = new DataView(new ArrayBuffer(44 + rate * 2));
  const text = (at: number, s: string) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  text(0, "RIFF"); v.setUint32(4, 36 + rate * 2, true); text(8, "WAVEfmt "); v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true); v.setUint16(34, 16, true); text(36, "data"); v.setUint32(40, rate * 2, true);
  return URL.createObjectURL(new Blob([v], { type: "audio/wav" }));
}

/** The Android app plays silence through a break: a phone with its screen off sleeps without sound, and the next round
 *  would begin late. */
export function stayAwake(on: boolean) {
  if (!APP_BUILD || (!on && !el)) return;
  if (!el) {
    el = new Audio(silence());
    el.loop = true;
  }
  if (on && el.paused) void el.play().catch(() => {});
  else if (!on) el.pause();
}
