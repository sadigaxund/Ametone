// The logo as Now Playing: its bars move with the music (Import's preview too) or sway with Background Sound. A tap pauses
// everything playing (three dots), the next resumes it; with nothing loaded it opens the Library.
import { useEffect, useRef } from "react";
import { create } from "zustand";
import { useAmbient, holdAmbient } from "@/features/ambient/engine";
import { band3, music, stepMusic } from "@/features/backdrop/music";
import { hasLive, pauseLive, resumeLive, useLive } from "@/features/backdrop/live";
import { pauseSound, resumeSound, useStudySound } from "@/features/study/sound";
import { useStudy } from "@/features/study/session";
import { togglePlay } from "@/features/player";
import { usePlayer } from "@/stores/playerStore";
import { Logo } from "./Logo";
import { calm } from "./performance";

/** What the logo's tap paused, until the next tap (or until something plays again by other means). */
const usePaused = create<{ paused: { music: boolean; preview: boolean } | null }>(() => ({ paused: null }));

type Mode = "music" | "ambient" | "dots" | "still";
const X = [21.25, 29.25, 37.25];
const STILL = [14, 24, 14];
function target(mode: Mode, i: number, t: number): number {
  if (calm()) return mode === "dots" ? 5.5 : STILL[i]!;
  if (mode === "music") {
    const b = band3(1), j = [music.jolt.low * 0.5, music.jolt.mid * 0.4, music.jolt.high * 0.4];
    return 7 + 19 * Math.min(1, b[i]! + j[i]!);
  }
  if (mode === "ambient") return 10 + 8 * (0.5 + 0.5 * Math.sin(t * 1.4 + i * 1.9));
  return mode === "dots" ? 5.5 : STILL[i]!;
}

export function NowPlayingLogo({ home, homeLabel = "Ametone, go to the Library", className }: { home: string; homeLabel?: string; className?: string }) {
  const track = usePlayer((s) => s.playing);
  const preview = useLive((s) => s.playing);
  const playing = track || preview;
  const loaded = usePlayer((s) => !!s.track);
  const study = useStudySound((s) => s.playing);
  const heard = useAmbient((s) => s.playing);
  const ambient = study || !!heard;
  // In a session the logo speaks for Study alone, the paused track waits for its end.
  const session = useStudy((s) => !!s.s), hushed = useStudySound((s) => s.kind !== "none" && !!s.title);
  const paused = usePaused((s) => s.paused);
  const mode: Mode = playing ? "music" : ambient ? "ambient" : (session ? hushed : paused || loaded) ? "dots" : "still";
  const bars = useRef<(SVGRectElement | null)[]>([]);
  const heights = useRef([...STILL]);

  // Something plays again by other means: the logo's pause is over (Background Sound comes back where it would).
  useEffect(() => {
    if ((playing || ambient) && usePaused.getState().paused) {
      usePaused.setState({ paused: null });
      if (playing) holdAmbient(false);
    }
  }, [playing, ambient]);

  useEffect(() => {
    let raf = 0, last = performance.now(), t = 0;
    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, now - last) / 1000);
      last = now;
      t += dt;
      if (mode === "music" && !calm()) stepMusic();
      let settled = true;
      heights.current.forEach((h, i) => {
        const to = target(mode, i, t), next = calm() ? to : h + (to - h) * Math.min(1, dt * 14);
        if (Math.abs(to - next) > 0.05) settled = false;
        heights.current[i] = next;
        const r = bars.current[i];
        if (r) {
          r.setAttribute("height", next.toFixed(2));
          r.setAttribute("y", (40 - next / 2).toFixed(2));
        }
      });
      // Runs while it moves: music and Background Sound always, the rest until the bars reach their shape.
      if ((!calm() && (mode === "music" || mode === "ambient")) || !settled) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [mode]);

  const onClick = () => {
    if (mode === "music" || mode === "ambient") {
      usePaused.setState({ paused: { music: track, preview } });
      if (study) pauseSound();
      holdAmbient(true); // also keeps it from coming back when the music stops
      if (track) togglePlay();
      if (preview) pauseLive();
    } else if (mode === "dots") {
      const was = usePaused.getState().paused;
      usePaused.setState({ paused: null });
      holdAmbient(false);
      if (session) return resumeSound();
      // What the logo paused comes back; a track paused any other way resumes.
      // The preview comes back if Import still has it; gone (the view closed), the tap resumes the track instead.
      if (was?.preview && hasLive()) resumeLive();
      if (was ? was.music || (was.preview && !hasLive() && loaded) : loaded) togglePlay();
    } else location.hash = home;
  };
  const label = mode === "music" || mode === "ambient" ? "Pause everything" : mode === "dots" ? "Resume" : homeLabel;
  return (
    <button type="button" aria-label={label} title={mode === "still" ? undefined : label} onClick={onClick}
      className={`grid shrink-0 cursor-pointer place-items-center rounded-ui focus-visible:outline-2 focus-visible:outline-ring ${className ?? ""}`}>
      <Logo className="size-full">
        <g fill="#fff">
          {X.map((x, i) => (
            <rect key={x} ref={(el) => { bars.current[i] = el; }} x={x} y={40 - STILL[i]! / 2} width="5.5" height={STILL[i]} rx="2.75" />
          ))}
        </g>
      </Logo>
    </button>
  );
}
