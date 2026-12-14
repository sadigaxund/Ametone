// A Shared list's background for its guests (docs/plan.md 15.6): the look or picture and the rest of the Display the owner
// chose for this link.
// Applied for this visit only: nothing is written to the guest's own settings.
import type { ShareBg } from "@/api";
import { serverFetch } from "@/api/server";
import { guestPath } from "@/app/guest";
import { showImage } from "@/features/backdrop/deviceImage";
import { AMOUNT, MUSIC_LOOKS, useBackdrop } from "@/features/backdrop/prefs";
import { showRain } from "@/app/rain";

export async function applyShareBackground(bg: ShareBg | undefined) {
  if (!bg) return; // an older server: the default Fog
  const picture = bg.look === "image" && bg.image;
  const d = useBackdrop.getState();
  const pick = <K extends keyof ShareBg>(k: K, fallback: NonNullable<ShareBg[K]>) => (bg[k] ?? fallback) as NonNullable<ShareBg[K]>;
  // The owner's Display for this link (unset rows keep the page's defaults); setState only, so nothing is stored.
  // Each look's Amount and Reaction within the page's own ranges (prefs.ts AMOUNT); unset ones keep the defaults.
  const amount = { ...d.amount }, reaction = { ...d.reaction };
  for (const k of MUSIC_LOOKS) {
    const a = bg.amount?.[k], r = bg.reaction?.[k];
    if (typeof a === "number" && Number.isFinite(a)) amount[k] = Math.min(AMOUNT[k].max, Math.max(AMOUNT[k].min, a));
    if (typeof r === "number" && Number.isFinite(r)) reaction[k] = Math.min(1, Math.max(0, r));
  }
  useBackdrop.setState({
    look: bg.look === "image" && !bg.image ? "fog" : bg.look,
    waves: pick("waves", "eased"), ridgeTrue: pick("ridgeTrue", false), ridgeMirror: pick("ridgeMirror", false),
    barsMirrored: pick("barsMirrored", false), barsHeight: pick("barsHeight", 0.3),
    auroraPosition: pick("auroraPosition", 0.5), auroraSpread: pick("auroraSpread", 0.5), amount, reaction,
    ripples: pick("ripples", true),
    // A link made before 2026-12-14 may still say "image": Native since then.
    accent: bg.accent && bg.accent !== "image" ? bg.accent : "rain", accentHue: pick("accentHue", d.accentHue),
    image: {
      ...d.image, fit: pick("fit", "fill"), focusX: pick("focusX", 50), focusY: pick("focusY", 50), zoom: pick("zoom", 1),
      blur: pick("blur", 0), dim: pick("dim", 0.2), readability: pick("readability", "band"), bandStart: pick("bandStart", 0.55),
      bandEase: pick("bandEase", 0.6), bandRound: pick("bandRound", 0.3), bandDark: pick("bandDark", 0.75),
    },
  });
  showRain(pick("rain", "steady"));
  if (picture) {
    try {
      const r = await serverFetch(guestPath(`/api/background?v=${encodeURIComponent(picture.v)}`));
      if (r.ok) showImage(await r.blob(), { has: true, ...picture });
    } catch {
      /* no picture: the look stays, without it */
    }
  }
}
