// Removing mixes also stops their server-side renders (R9): a render runs to completion otherwise.
import { previewCancel } from "@/api";
import { useMixer, type Snapshot } from "@/stores/mixerStore";
import { getEngine } from "../preview/controller";
import { previewUrlFrom } from "../preview/fx";
import { cancelRender, renderBusy, renderTarget } from "../preview/render";

/** Stop whatever the player is doing with `url` (it is about to vanish), then cancel its render. */
function release(s: Snapshot) {
  const url = previewUrlFrom(s.params);
  const eng = getEngine();
  if (renderBusy() && eng.currentSrc === url) {
    eng.stopPlayback(); // the streamed/loaded element would die with the render
    eng.forgetSource();
  } else if (renderTarget() === url) {
    cancelRender(); // only waiting for it: drop the pending handoff
  }
  void previewCancel(url).catch(() => {});
}

export function removeMix(id: number) {
  const s = useMixer.getState().snapshots.find((x) => x.id === id);
  if (!s) return;
  release(s);
  useMixer.getState().remove(id);
}

export function clearMixes() {
  const mixer = useMixer.getState();
  mixer.snapshots.forEach(release);
  mixer.clear();
}
