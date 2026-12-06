// Shared by the backdrop looks (docs/plan.md 15.8, mock https://claude.ai/artifact/UpxUCezWZ8enCV9farUxzM).
import type { Rgb } from "../colours";
import type { HitKind } from "../music";

/** One frame's inputs. `amount`: the look's count (clouds, curtains, beams, lines, bars); `reaction` 0-1. */
export interface Scene {
  x: CanvasRenderingContext2D;
  w: number;
  h: number;
  /** Seconds since the backdrop started (0 under reduce motion). */
  t: number;
  dt: number;
  pal: Rgb[];
  bg: Rgb;
  amount: number;
  reaction: number;
}

/** A look: draws a frame; `hit` hears kicks / lows, snares / mids and hats / highs as the player passes them. */
export interface LookDrawer {
  draw(s: Scene): void;
  hit?(k: HitKind, s: Pick<Scene, "w" | "h" | "amount" | "reaction">): void;
  reset?(): void;
}

export const rgba = (c: Rgb, a: number) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
export const noise2 = (a: number, b: number) => Math.sin(a * 1.7 + Math.sin(b * 1.3)) * 0.5 + Math.sin(b * 2.3 + Math.sin(a * 0.9)) * 0.5;
