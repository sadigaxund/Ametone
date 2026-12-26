// The download-finished sound, through Background Sound's audio context but not its volume, and only while no track or
// preview plays. It does not depend on Background Sound being on.
import { soundAway, useSounds } from "@/app/sounds";
import { usePlayer } from "@/stores/playerStore";
import { useAmbientPrefs } from "./prefs";
import { audio, buffer } from "./voice";

/** `sample`: picked in Settings, so it plays even over music (a real download never interrupts music). */
export async function playDoneSound(sample = false) {
  const prefs = useAmbientPrefs.getState();
  if (prefs.doneSound === "off" && !sample) return;
  const busy = () => soundAway() || (!sample && (usePlayer.getState().playing || useSounds.getState().on.includes("preview")));
  if (busy()) return;
  const { ctx } = audio();
  if (ctx.state !== "running") {
    // Never sounded yet on this page: a recent click lets it start; without one, stay silent.
    await Promise.race([ctx.resume().catch(() => {}), new Promise((r) => setTimeout(r, 300))]);
    if ((ctx.state as AudioContextState) !== "running") return;
  }
  const b = await buffer("tap").catch(() => null);
  if (!b || busy()) return;
  const src = ctx.createBufferSource();
  src.buffer = b;
  src.connect(ctx.destination); // past the mixes' volume: always at the slider's full level
  src.start();
}
