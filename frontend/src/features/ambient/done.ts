// The download-finished sound (docs/next-round-design.md, "Tap"). It is ambience, not music: it plays through the
// Background Sound audio context but not its volume (the slider is for the mixes, so a quiet mix never hides the drop),
// only while no track or preview plays, and never touches the player or the
// system media controls. Whether Background Sound itself is on does not matter.
import { usePlayer } from "@/stores/playerStore";
import { usePreview } from "@/stores/previewStore";
import { useAmbientPrefs } from "./prefs";
import { audio, buffer } from "./voice";

/** `sample`: picked in Settings, so it plays even over music (a real download never interrupts music). */
export async function playDoneSound(sample = false) {
  const prefs = useAmbientPrefs.getState();
  if (prefs.doneSound === "off" && !sample) return;
  const busy = () => !sample && (usePlayer.getState().playing || usePreview.getState().playing);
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
