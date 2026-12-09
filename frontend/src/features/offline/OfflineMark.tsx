import { ArrowDownToLine, Cloud, CloudOff, Smartphone } from "lucide-react";

const ICON = { stream: Cloud, folder: Smartphone, phone: CloudOff } as const;
const TONE: Record<string, string> = { auto: "text-muted", waiting: "text-warning", stream: "text-muted", phone: "text-muted" };

/** Offline mark (S3) at the start of a track row's artist line: an arrow for every copy on this device (pink kept,
 *  grey automatic, amber waiting for space, pink pulsing while downloading), a grey cloud for stream only, a phone for
 *  a file in the Music Folder, a crossed-out cloud for a file not on the server yet. */
export function OfflineMark({ kind }: { kind: string | undefined }) {
  if (!kind) return null;
  const Icon = (ICON as Record<string, typeof Cloud>)[kind] ?? ArrowDownToLine;
  return <Icon aria-hidden strokeWidth={2.5} className={`me-[0.05rem] size-3 ${TONE[kind] ?? "text-primary"} ${kind === "downloading" ? "offline-pulse" : ""}`} />;
}
