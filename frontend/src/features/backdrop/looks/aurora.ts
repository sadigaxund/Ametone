// Aurora: the 3D Night Sky (owner, 2026-12-06), drawn per pixel on the graphics card. Curtains stand at different
// distances; each is a sheet from its foot upwards, waving sideways. A pixel's ray hits each sheet once: the light
// fades with height, is streaked by noise along the sheet, and is brighter where you look along a fold. Lows light the
// feet, low-mids raise the curtains, high-mids swing the folds wider, highs shimmer the streaks, each snare sends a
// pulse along the curtains from the middle outwards, and each kick a soft burst of light from the middle out to both
// sides that swells in, travels, widens and fades over about a second, brighter with stronger bass.
// Settings: Curtains (1-6), Position (where they sit), Spread (how far apart they stand).
import type { Rgb } from "../colours";
import { band3, music, type HitKind } from "../musicCore";

const FS = `precision highp float;
uniform vec2 R; uniform float T, N, POS, SPREAD, JL; uniform vec4 L, P, K, KS; uniform vec3 C0, C1, C2, BGc;
float h1(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float nz(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(h1(i), h1(i+vec2(1,0)), f.x), mix(h1(i+vec2(0,1)), h1(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float v = 0., a = .5; for (int i = 0; i < 4; i++){ v += a*nz(p); p *= 2.03; a *= .5; } return v; }
float wave(float x, float c){ return (0.32 + 0.25*L.z) * sin(x*2.2 + T*0.35 + c*1.7) + 0.14 * sin(x*5.3 - T*0.55 + c*0.9); }
float dwave(float x, float c){ return (0.32 + 0.25*L.z) * 2.2*cos(x*2.2 + T*0.35 + c*1.7) + 0.14*5.3*cos(x*5.3 - T*0.55 + c*0.9); }
void main(){
  vec2 uv = (gl_FragCoord.xy - 0.5*R) / R.y;
  const float HZ = -0.62, A = 0.5;
  vec3 d = normalize(vec3(uv.x, uv.y - HZ, 1.0));
  vec3 col = vec3(0.);
  for (int k = 0; k < 6; k++){
    float c = float(k); if (c >= N) break;
    float footY = POS - c * SPREAD;
    float z0 = A / max(0.03, footY - HZ);
    float t = z0 / d.z; vec3 p = d*t;
    for (int it = 0; it < 2; it++){ t = (z0 + 0.35*z0*wave(p.x/z0, c)) / d.z; p = d*t; }
    float sx = p.x / z0;
    float alt = (p.y - A) / z0 - 0.025 * fbm(vec2(sx*3. + c*5., T*0.1));
    float tall = 0.16 + 0.2*L.y + 0.04*c;
    float up = alt >= 0. ? exp(-alt / tall * 2.2) : exp(alt * 70.);
    float streak = 0.3 + 0.7 * fbm(vec2(sx*14. + c*13., T*0.12 + L.w*0.6));
    streak *= 0.85 + 0.15 * nz(vec2(sx*70., T*3.)) * (1. + L.w);
    vec3 n = normalize(vec3(-0.35*dwave(sx, c), 0., 1.));
    float fold = clamp(0.45 / max(0.15, abs(dot(n, d))), 0.5, 2.4);
    float pulse = 0.; for (int j = 0; j < 4; j++){ float a = P[j]; if (a < 0.) continue; float dd = abs(sx) - a * 0.9; pulse += exp(-dd*dd*30.) * exp(-a*1.6); }
    float foot = exp(-max(alt, 0.) * 25.);
    float burst = 0.;
    for (int j = 0; j < 4; j++){ float a = K[j]; if (a < 0.) continue;
      float w = 0.10 + a * 0.12, dd = abs(sx) - a * 0.8;
      burst += KS[j] * exp(-dd*dd / (w*w)) * (1. - exp(-a * 10.)) * exp(-a * 1.4); }
    vec3 cc = mix(C2, C0, smoothstep(0., tall*0.3, alt) * (0.5 + 0.5*mod(c, 2.))); cc = mix(cc, C1, smoothstep(tall*0.3, tall*1.1, alt));
    float glow = up * streak * fold * (0.35 + 0.6*pulse + 0.9*burst) * (1. + (L.x*0.5 + JL*0.15) * foot + 1.2*burst*foot) * (1. - 0.1*c);
    col += cc * glow * 0.75;
  }
  col = 1. - exp(-col * 1.3);
  gl_FragColor = vec4(BGc + col, 1.);
}`;
const VS = "attribute vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }";
const NAMES = ["R", "T", "N", "POS", "SPREAD", "JL", "L", "P", "K", "KS", "C0", "C1", "C2", "BGc"] as const;

export interface AuroraOpts { curtains: number; position: number; spread: number; reaction: number }

/** The sky on its own WebGL canvas; null where WebGL is missing. */
export function nightSky(cv: HTMLCanvasElement | OffscreenCanvas) {
  const gl = cv.getContext("webgl", { antialias: false, premultipliedAlpha: false }) as WebGLRenderingContext | null;
  if (!gl) return null;
  const sh = (type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "shader");
    return s;
  };
  const prog = gl.createProgram()!;
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(prog);
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const a = gl.getAttribLocation(prog, "a");
  gl.enableVertexAttribArray(a);
  gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
  const U = Object.fromEntries(NAMES.map((n) => [n, gl.getUniformLocation(prog, n)])) as Record<(typeof NAMES)[number], WebGLUniformLocation | null>;
  let T = 0;
  const pulses: number[] = [];
  const kicks: { t: number; s: number }[] = [];
  return {
    hit(k: HitKind, reaction: number) {
      if (k === "mid") {
        pulses.push(music.t);
        if (pulses.length > 4) pulses.shift();
      } else if (k === "low") {
        kicks.push({ t: music.t, s: (0.4 + 0.9 * band3(reaction)[0]) * (0.4 + reaction * 0.8) });
        if (kicks.length > 4) kicks.shift();
      }
    },
    draw(dt: number, pal: Rgb[], bg: Rgb, o: AuroraOpts) {
      if (gl.isContextLost()) return;
      const l = music.lvl, r = o.reaction;
      const L = [(l[0]! + l[1]!) / 2, (l[2]! + l[3]! + l[4]!) / 3, (l[5]! + l[6]!) / 2, (l[7]! + l[8]!) / 2].map((v) => v * r);
      T += dt * (0.6 + 0.8 * L[1]! + (music.playing ? music.bpm / 240 : 0));
      const now = music.t, age = (t: number | undefined) => (t == null || !music.playing ? -1 : now - t);
      gl.viewport(0, 0, cv.width, cv.height);
      gl.uniform2f(U.R, cv.width, cv.height);
      gl.uniform1f(U.T, T);
      gl.uniform1f(U.N, o.curtains);
      const spread = 0.03 + o.spread * 0.09;
      gl.uniform1f(U.POS, 0.1 - o.position * 0.5 + ((o.curtains - 1) * spread) / 2);
      gl.uniform1f(U.SPREAD, spread);
      gl.uniform1f(U.JL, music.jolt.low * r);
      gl.uniform4fv(U.L, L);
      gl.uniform4fv(U.P, [0, 1, 2, 3].map((i) => age(pulses[pulses.length - 1 - i])));
      const ks = [0, 1, 2, 3].map((i) => kicks[kicks.length - 1 - i]);
      gl.uniform4fv(U.K, ks.map((k) => age(k?.t)));
      gl.uniform4fv(U.KS, ks.map((k) => k?.s ?? 0));
      const u = (c: Rgb) => c.map((v) => v / 255);
      gl.uniform3fv(U.C0, u(pal[0]!));
      gl.uniform3fv(U.C1, u(pal[1 % pal.length]!));
      gl.uniform3fv(U.C2, u(pal[2 % pal.length]!));
      gl.uniform3fv(U.BGc, u(bg));
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
  };
}
