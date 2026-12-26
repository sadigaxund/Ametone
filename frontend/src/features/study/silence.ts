// A computer's media entry (GNOME, the media keys) lives only while an audio element plays, and only for sounds of more
// than 5 s. A session plays silence on one, so that its entry stays in a silent break and with None.
import { APP_BUILD } from "@/app/appBuild";
import { silentLoop } from "@/util/silentLoop";

const ON_COMPUTER = !APP_BUILD && !/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
let el: HTMLAudioElement | null = null;

/** `null`: the session is over, and the entry goes. */
export function playSilence(on: boolean | null) {
  if (!ON_COMPUTER || (!on && !el)) return;
  if (!el) {
    el = new Audio(silentLoop());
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
