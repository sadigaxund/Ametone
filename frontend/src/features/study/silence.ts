// A computer's media entry (GNOME, the media keys) lives only while an audio element plays, and only for sounds of more
// than 5 s. A session plays silence on one, so that its entry stays in a silent break and with None.
import { APP_BUILD } from "@/app/appBuild";

const SECONDS = 10;
const ON_COMPUTER = !APP_BUILD && !/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
let el: HTMLAudioElement | null = null;

function silence(): string {
  const rate = 8000, bytes = rate * SECONDS * 2, v = new DataView(new ArrayBuffer(44 + bytes));
  const text = (at: number, s: string) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  text(0, "RIFF"); v.setUint32(4, 36 + bytes, true); text(8, "WAVEfmt "); v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true); v.setUint16(34, 16, true); text(36, "data"); v.setUint32(40, bytes, true);
  return URL.createObjectURL(new Blob([v], { type: "audio/wav" }));
}

/** `null`: the session is over, and the entry goes. */
export function playSilence(on: boolean | null) {
  if (!ON_COMPUTER || (!on && !el)) return;
  if (!el) {
    el = new Audio(silence());
    el.loop = true;
  }
  if (on) {
    if (el.paused) void el.play().catch(() => {});
    return;
  }
  el.pause();
  if (on === null) {
    el.removeAttribute("src");
    el.load();
    el = null;
  }
}
