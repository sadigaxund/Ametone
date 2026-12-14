// A library track without an analysis is measured as it plays, like Import's preview (live.ts), where the player runs
// through the shared output. On plain elements (phones, Firefox) logo and backdrop stay calm.
import { getAudio } from "@/features/player/engine";
import { outputMeter } from "@/features/player/output";
import { usePlayer } from "@/stores/playerStore";
import { hasLive, setLiveSource, type LiveSource } from "./live";
import { loadAnalysis } from "./music";

const RETRY_MS = 10_000;
let started = false;
let metered = false;
let key = "";
let has = false;
let at = 0;

const quiet = (analyser: AnalyserNode): LiveSource => ({ analyser, quiet: true, pause: () => {}, resume: () => {} });

function check() {
  const { track, playing } = usePlayer.getState();
  const k = track ? `${track.id}@${track.updated_at}` : "";
  if (k !== key) {
    key = k;
    has = false;
    at = 0;
  }
  if (track && !has && playing && performance.now() - at > RETRY_MS) {
    at = performance.now();
    const mine = k;
    void loadAnalysis(track, true).then((a) => {
      if (key !== mine) return;
      has = !!a;
      if (a) feed();
    });
  }
  feed();
}

function feed() {
  const { track, playing } = usePlayer.getState();
  const want = !!track && playing && !has && !getAudio().paused && !hasLive(); // Import's preview, when it plays, is the live source
  const an = want ? outputMeter() : null;
  if (an) {
    metered = true;
    setLiveSource(quiet(an), true);
  } else if (metered && !hasLive()) {
    metered = false;
    setLiveSource(null, false);
  }
}

/** Start once per page. */
export function startPlayerLive() {
  if (started) return;
  started = true;
  usePlayer.subscribe(check);
  setInterval(check, 3000); // the retries, and the output arriving after the first Play
}
