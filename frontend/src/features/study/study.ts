// Study as a whole: the timer (session.ts) with its sound (sound.ts), and who gives way to whom.
import { confirm } from "@/app/confirm";
import { setSessionGate } from "@/app/sessionGate";
import { addSound, quietFor, reserveSound } from "@/app/sounds";
import { getAudio, soundsHere } from "@/features/player/engine";
import { softPause, softPlay } from "@/features/player/fade";
import { holdIdleStop } from "@/features/player/idleStop";
import { endCard, startCard } from "./card";
import { clock } from "./clock";
import { setStudyPrefs, type SoundKind } from "./prefs";
import { leftOf, onSessionEnd, pauseSession, resumeSession, startSession, stopSession, useStudy } from "./session";
import { startStudySync } from "./syncLog";
import { endSound, hush, pauseSound, resumeSound, startSound, useStudySound } from "./sound";

const inSession = () => !!useStudy.getState().s;
/** The island is Study's, on every tab, from Start to the end. */
export const useStudyIsland = () => useStudy((s) => !!s.s);
export const studyIslandNow = inSession;

let trying = false; // a list is open, and what is tapped in it sounds
const hold = () => reserveSound(trying || inSession());

export function begin() {
  startSession();
  quietFor("study");
  hold();
  startSound();
}

/** Study's sound comes back where the timer or a break had quieted it; after a reload it is not there yet. */
function soundBack() {
  const { wanted, kind } = useStudySound.getState();
  if (wanted || kind === "none") resumeSound();
}

/** The big button: the timer and its sound, together. */
export function toggleTimer() {
  const { s } = useStudy.getState();
  if (!s) return begin();
  if (s.endsAt) {
    pauseSession();
    return hush();
  }
  resumeSession();
  if (s.phase === "focus") soundBack();
}

/** Something else is about to sound during a session. */
function askToEnd(go: () => void) {
  const { s } = useStudy.getState();
  if (!s) return go();
  void confirm({
    title: "End the session?",
    description: `${clock(leftOf(s, Date.now()))} is left in this ${s.phase === "break" ? "break" : "round"}.`,
    confirmLabel: "End Session",
    cancelLabel: "Keep Studying",
  }).then((ok) => {
    if (!ok) return;
    stopSession();
    go();
  });
}

/** Radio, Playlist, Ambience or None in the Sound card. */
export function chooseKind(sound: SoundKind) {
  setStudyPrefs({ sound });
  if (!inSession()) return;
  if (sound === "none") endSound();
  else startSound();
}

// ---- Trying a station or mix while its list is open ----
let musicWas = false;
export function openList() {
  musicWas = soundsHere();
  trying = true;
  hold();
}
export function closeList() {
  trying = false;
  hold();
  const heard = useStudySound.getState().wanted;
  if (inSession()) return;
  endSound();
  endCard();
  if (heard && musicWas && !soundsHere()) softPlay(getAudio());
}

let started = false;
/** Once, from the app shell. */
export function startStudy() {
  if (started) return;
  started = true;
  startStudySync();
  holdIdleStop(inSession);
  setSessionGate({ runs: inSession, ask: askToEnd });
  onSessionEnd(() => { endSound(); endCard(); });
  startCard(toggleTimer);
  useStudy.subscribe((a, b) => {
    if (!a.s !== !b.s) hold();
    if (a.s && b.s && a.s.phase !== b.s.phase) {
      if (a.s.phase === "break") hush();
      else soundBack();
    }
  });
  addSound("study", {
    // The player starts here: in a session one still loading at Start, without one the island's Play while a sound is tried.
    giveWay: () => {
      if (inSession()) softPause(getAudio());
      else if (useStudySound.getState().wanted) pauseSound();
    },
    // Radio and playlists are media elements, which the system pauses itself.
    call: {
      when: () => useStudySound.getState().kind === "ambience",
      pause: hush,
      resume: () => {
        const { s } = useStudy.getState();
        if (useStudySound.getState().wanted && (!s || (s.endsAt && s.phase === "focus"))) resumeSound();
      },
    },
  });
  hold();
}
