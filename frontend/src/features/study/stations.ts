// The radio stations: five to start with, then your own.
export interface Station { id: string; name: string; url: string }

export const PRESETS: (Station & { about: string })[] = [
  { id: "loficafe-chilling", name: "LoFi Cafe Chilling", about: "Lofi", url: "https://radio.loficafe.net/listen/chilling/radio.mp3" },
  { id: "laut-lofi-beats", name: "LOFI BEATS", about: "Lofi", url: "https://lofi-beats.stream.laut.fm/lofi-beats" },
  { id: "fluxfm-chillhop", name: "FluxFM Chillhop", about: "Chillhop", url: "https://streams.fluxfm.de/Chillhop/mp3-320/streams.fluxfm.de/" },
  { id: "hunterfm-lofi", name: "Hunter.FM Lo-Fi", about: "Lofi", url: "https://live.hunter.fm/lofi_normal" },
  { id: "nightwave-plaza", name: "Nightwave Plaza", about: "Vaporwave", url: "https://radio.plaza.one/mp3" },
];

/** One of the five, by its id or its address. */
export const isPreset = (s: Station) => PRESETS.some((p) => p.id === s.id || p.url === s.url);
/** What the list shows and Previous and Next go through. */
export const allStations = (own: Station[]): (Station & { about?: string })[] => [...PRESETS, ...own.filter((s) => !isPreset(s))];
