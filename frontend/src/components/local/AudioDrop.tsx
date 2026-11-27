// Local stand-in until my-you-eye's FileDrop ships a custom label, a busy state and extension-based accept.
// Upstream: sadigaxund/my-you-eye#72, sadigaxund/my-you-eye#73
import { FileDrop, Spinner } from "my-you-eye";

interface Props {
  onFiles: (files: File[]) => void;
  /** Upload in flight: the zone is disabled and a spinner shows beside the caption. */
  busy?: boolean;
  /** Caption under the zone. */
  caption: string;
  "aria-label": string;
}

/**
 * FileDrop for audio. It sets no `accept`: FileDrop's check is MIME-only and refuses files the OS
 * reports without a type (some .flac/.opus/.m4a), so the server decides by extension and reports per file.
 */
export function AudioDrop({ onFiles, busy, caption, "aria-label": label }: Props) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <FileDrop size="sm" multiple disabled={busy} aria-label={label} onDrop={onFiles} />
      <p className="flex items-center justify-center gap-2 text-center text-xs text-muted" aria-live="polite">
        {busy && <Spinner size="sm" />}
        {caption}
      </p>
    </div>
  );
}
