import { useEffect } from "react";
import { getPlayer, stopPlayback } from "./controller";

/** Creates the preview engine on mount and stops playback when the view unmounts. */
export function usePreviewEngine() {
  useEffect(() => {
    getPlayer();
    return stopPlayback;
  }, []);
}
