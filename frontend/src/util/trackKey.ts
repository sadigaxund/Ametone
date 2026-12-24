interface Ids { track_id?: string | null; youtube_id: string }

/** What a track is known by on every device and over a restart (its numeric id is the server's own). */
export const trackKey = (t: Ids) => t.track_id || t.youtube_id;
