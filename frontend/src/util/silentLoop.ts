const SECONDS = 10;

/** The address of a silent WAV. Systems count a sound as media only from 5 s on. */
export function silentLoop(): string {
  const rate = 8000, bytes = rate * SECONDS * 2, v = new DataView(new ArrayBuffer(44 + bytes));
  const text = (at: number, s: string) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  text(0, "RIFF"); v.setUint32(4, 36 + bytes, true); text(8, "WAVEfmt "); v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true); v.setUint16(34, 16, true); text(36, "data"); v.setUint32(40, bytes, true);
  return URL.createObjectURL(new Blob([v], { type: "audio/wav" }));
}
