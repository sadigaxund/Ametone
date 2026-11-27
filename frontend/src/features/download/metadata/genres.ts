/** Built-in genre suggestions; user-entered genres are remembered separately (history.ts). */
export const GENRE_SEED: string[] = [
  // Pop / rock / urban
  "Pop", "Rock", "Hip-Hop", "Rap", "R&B", "Soul", "Funk", "Disco", "Blues", "Country", "Folk",
  "Americana", "Bluegrass", "Singer-Songwriter", "Alternative", "Indie", "Indie Pop", "Indie Rock",
  "Punk", "Pop Punk", "Emo", "Hardcore", "Grunge", "Shoegaze", "Post-Rock", "Math Rock",
  "Progressive Rock", "Psychedelic", "Garage Rock", "Surf", "Metal", "Heavy Metal", "Metalcore",
  "Death Metal", "Black Metal", "Doom Metal", "Nu Metal", "Gospel", "Choir", "A Cappella",
  // Electronic / dance
  "Electronic", "EDM", "Dance", "House", "Deep House", "Tech House", "Progressive House",
  "Techno", "Trance", "Dubstep", "Drum & Bass", "Garage", "UK Garage", "Breakbeat", "Hardstyle",
  "Future Bass", "Trap", "Drill", "Phonk", "Synthwave", "Vaporwave", "Chillwave", "Chillout",
  "Chillhop", "Lo-Fi", "Lo-Fi Hip-Hop", "Ambient", "Downtempo", "New Age", "IDM",
  // Jazz family
  "Jazz", "Smooth Jazz", "Bebop", "Swing", "Big Band", "Fusion", "Bossa Nova", "Boogie",
  // World / regional
  "Latin", "Reggaeton", "Salsa", "Bachata", "Cumbia", "Tango", "Flamenco", "Reggae", "Ska",
  "Dancehall", "Afrobeat", "Afrobeats", "Amapiano", "K-Pop", "J-Pop", "C-Pop", "City Pop",
  "Anime", "Bollywood", "Arabic", "Turkish", "Celtic", "World",
  // Classical & instrumental
  "Classical", "Baroque", "Romantic", "Medieval", "Renaissance", "Impressionist", "Modern",
  "Contemporary", "Minimalism", "Neoclassical", "Orchestra", "Concerto", "Symphony", "Sonata",
  "Suite", "Partita", "Rondo", "Theme and Variations", "Fugue", "Prelude", "Etude", "Nocturne",
  "Waltz", "Mazurka", "Polonaise", "Minuet", "Scherzo", "Toccata", "Fantasia", "Rhapsody",
  "Overture", "Sinfonia concertante", "Mass", "Opera", "Oratorio", "Cantata",
  "Piano", "Violin", "Cello", "Flute", "Guitar", "Harp", "Kalimba", "Acoustic", "Instrumental",
  // Soundtrack & functional
  "Soundtrack", "Film Score", "Video Game", "Cinematic", "Epic", "Trailer", "Meditation",
  "Study", "Workout", "Cover", "Original", "Remix", "Live", "Holiday", "Christmas",
];

export function toTitleCase(str: string): string {
  return str.replace(/\w\S*/g, (t) => t.charAt(0).toUpperCase() + t.slice(1).toLowerCase());
}
