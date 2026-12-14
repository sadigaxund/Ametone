// The logo as Now Playing (docs/plan.md 15.8, mock https://claude.ai/artifact/UpxUCezWZ8enCV9farUxzM): its bars move
// while music plays (lows, mids, highs) or Background Sound plays (a slow sway). It is a global pause button: a tap
// pauses everything playing and the next tap resumes the same. Paused it shows three dots, however the pause came
// (the logo, the player, headphones, the notification: owner, 2026-12-06), and a tap resumes. Only with nothing
// loaded is it the still logo, and a tap goes to the Library. Import's preview counts as music here (docs/plan.md
// 17.1): its bars move with it and a tap pauses it, while the player keeps its own paused track. The state is read from the player and Background Sound stores each time,
// never tracked from events.
import { useEffect, useRef } from "react";
import { create } from "zustand";
import { useAmbient, holdAmbient } from "@/features/ambient/engine";
import { band3, music, stepMusic } from "@/features/backdrop/music";
import { hasLive, pauseLive, resumeLive, useLive } from "@/features/backdrop/live";
import { togglePlay } from "@/features/player";
import { usePlayer } from "@/stores/playerStore";
import { Logo } from "./Logo";

/** What the logo's tap paused, until the next tap (or until something plays again by other means). */
const usePaused = create<{ paused: { music: boolean; preview: boolean } | null }>(() => ({ paused: null }));

type Mode = "music" | "ambient" | "dots" | "still";
const X = [21.25, 29.25, 37.25];
const STILL = [14, 24, 14];
const reduce = typeof window !== "undefined" ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;

function target(mode: Mode, i: number, t: number): number {
  if (reduce?.matches) return mode === "dots" ? 5.5 : STILL[i]!;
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
  const ambient = useAmbient((s) => s.playing);
  const paused = usePaused((s) => s.paused);
  const mode: Mode = playing ? "music" : ambient ? "ambient" : paused || loaded ? "dots" : "still";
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
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      t += dt;
      if (mode === "music") stepMusic();
      let settled = true;
      heights.current.forEach((h, i) => {
        const to = target(mode, i, t), next = reduce?.matches ? to : h + (to - h) * Math.min(1, dt * 14);
        if (Math.abs(to - next) > 0.05) settled = false;
        heights.current[i] = next;
        const r = bars.current[i];
        if (r) {
          r.setAttribute("height", next.toFixed(2));
          r.setAttribute("y", (40 - next / 2).toFixed(2));
        }
      });
      // Runs while it moves: music and Background Sound always, the rest until the bars reach their shape.
      if (mode === "music" || mode === "ambient" || !settled) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [mode]);

  const onClick = () => {
    if (mode === "music" || mode === "ambient") {
      usePaused.setState({ paused: { music: track, preview } });
      holdAmbient(true); // also keeps it from coming back when the music stops
      if (track) togglePlay();
      if (preview) pauseLive();
    } else if (mode === "dots") {
      const was = usePaused.getState().paused;
      usePaused.setState({ paused: null });
      holdAmbient(false);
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
