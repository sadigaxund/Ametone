// Sample content for the dev kit page.
export const LONG = "Unbroken".repeat(28).slice(0, 220);
export const ARTISTS = [
  "Daft Punk", "Justice", "Kavinsky", "Mr. Oizo", "Röyksopp", "Boards of Canada", "Four Tet", "Caribou",
  "Bonobo", "Jon Hopkins", "Burial", "Aphex Twin", "Floating Points", "Jamie xx", "Kaytranada",
];
export const GENRES = [
  "Ambient", "Electronic", "House", "Techno", "Synthwave", "Downtempo", "Trip Hop", "IDM", "Dub", "Garage",
  "Jazz", "Soul", "Funk", "Disco", "Classical", "Soundtrack", "Lo-fi", "Drum and Bass", "Breakbeat", "Trance",
  "Psychedelic Rock", "Post-Rock", "Shoegaze", "Dream Pop",
];
export const KEYS = ["Emotion", "Mood", "Language", "BPM", "Key", "Rating", "Composer", "Instrument", "Occasion", "Energy"];

/** Fake network: resolves after 200 ms with case-insensitive substring matches. */
export const fakeSuggest = (pool: string[]) => (q: string) =>
  new Promise<string[]>((resolve) => {
    window.setTimeout(() => resolve(pool.filter((p) => p.toLowerCase().includes(q.trim().toLowerCase()))), 200);
  });

export interface Track {
  id: string;
  title: string;
  artist: string;
  cover: string | null;
  duration: string;
}
export const TRACKS: Track[] = [
  { id: "t1", title: "Around the World", artist: "Daft Punk", cover: "/icon-192.png?c=1", duration: "7:09" },
  { id: "t2", title: "Nightcall", artist: "Kavinsky", cover: "/icon-rounded-192.png?c=2", duration: "4:18" },
  { id: "t3", title: "Cheerleader (Felix Jaehn Remix)", artist: "OMI, Felix Jaehn", cover: null, duration: "3:00" },
  { id: "t4", title: "Missing cover file", artist: "Broken image URL", cover: "/does-not-exist.jpg", duration: "2:41" },
  { id: "t5", title: LONG, artist: LONG, cover: "/icon-192.png?c=5", duration: "59:59" },
  { id: "t6", title: "Teardrop", artist: "Massive Attack", cover: "/icon-rounded-192.png?c=6", duration: "5:30" },
];
export const fmt = (s: number) => {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = Math.floor(s % 60);
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}` : `${m}:${String(sec).padStart(2, "0")}`;
};
