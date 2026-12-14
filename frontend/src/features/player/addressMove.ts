// The playing track follows the server to another of its addresses (docs/plan.md 17.6): its address is moved over at
// the same position, and the address checker waits for a quiet moment before moving up while music plays.
import { onAddressSwitch, setAddressBusy } from "@/api/addresses";
import { setSource } from "./output";
import { rebase } from "@/api/server";
import { usePlayer } from "@/stores/playerStore";
import { getAudio } from "./engine";

setAddressBusy(() => usePlayer.getState().playing);

onAddressSwitch(() => {
  const el = getAudio();
  const src = el.getAttribute("src") || "";
  const next = rebase(src);
  if (!src || next === src) return;
  const at = el.currentTime, play = !el.paused;
  setSource(el, next);
  el.addEventListener(
    "loadedmetadata",
    () => {
      try {
        el.currentTime = at;
      } catch {
        /* the start, then */
      }
      if (play) void el.play().catch(() => {});
    },
    { once: true },
  );
});
