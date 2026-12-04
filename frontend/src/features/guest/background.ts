// A Shared list's background for its guests (docs/plan.md 15.6): the look or picture and the Background Sound the
// owner chose for this link. Applied for this visit only: nothing is written to the guest's own settings.
import type { ShareBg } from "@/api";
import { serverFetch } from "@/api/server";
import { guestPath } from "@/app/guest";
import { startAmbient } from "@/features/ambient/engine";
import { useAmbientPrefs } from "@/features/ambient/prefs";
import { showImage } from "@/features/backdrop/deviceImage";
import { useBackdrop } from "@/features/backdrop/prefs";

export async function applyShareBackground(bg: ShareBg | undefined) {
  if (!bg) return; // an older server: the default Fog, no sound
  const picture = bg.look === "image" && bg.image;
  useBackdrop.setState({ look: bg.look === "image" && !bg.image ? "fog" : bg.look, accent: "image" });
  if (bg.sound) {
    useAmbientPrefs.setState({ on: true, mix: bg.sound, order: "one" });
    startAmbient(); // sounds after the guest's first click or key (browsers allow nothing earlier)
  }
  if (picture) {
    try {
      const r = await serverFetch(guestPath(`/api/background?v=${encodeURIComponent(picture.v)}`));
      if (r.ok) showImage(await r.blob(), { has: true, ...picture });
    } catch {
      /* no picture: the look stays, without it */
    }
  }
}
