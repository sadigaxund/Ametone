import { useEffect } from "react";
import { getEngine, stopPlayback } from "./controller";

/** Creates the preview engine on mount and stops playback when the view unmounts. */
export function usePreviewEngine() {
  useEffect(() => {
    getEngine();
    return stopPlayback;
  }, []);
}
