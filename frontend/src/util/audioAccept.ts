import { toastError } from "@/app/toast";

/** `accept` for audio FileDrops: the server decides by extension (`ALLOWED_UPLOAD_EXTS`), and some OSes report no MIME type. */
export const AUDIO_ACCEPT =
  "audio/*,.mp3,.flac,.wav,.m4a,.aac,.ogg,.oga,.opus,.aiff,.aif,.alac,.wma,.mp4";

/** Toast for files a FileDrop rejected (counts, never file names). */
export function toastRejected(rejected: { file: File; reason: string }[]) {
  if (rejected.some((r) => r.reason === "count")) toastError("Drop one file at a time");
  else if (rejected.length === 1) toastError("That is not an audio file");
  else toastError(`${rejected.length} of those are not audio files`);
}
