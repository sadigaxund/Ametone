/** `accept` for audio FileDrops: the server decides by extension (`ALLOWED_UPLOAD_EXTS`), and some OSes report no MIME type. */
export const AUDIO_ACCEPT =
  "audio/*,.mp3,.flac,.wav,.m4a,.aac,.ogg,.oga,.opus,.aiff,.aif,.alac,.wma,.mp4";

/** Toast text for files a FileDrop rejected. */
export function rejectMessage(rejected: { file: File; reason: string }[]): string {
  if (rejected.some((r) => r.reason === "count")) return "Drop one file at a time.";
  const names = rejected.map((r) => r.file.name);
  const list = names.length > 3 ? `${names.slice(0, 3).join(", ")} and ${names.length - 3} more` : names.join(", ");
  return `Not an audio file: ${list}`;
}
