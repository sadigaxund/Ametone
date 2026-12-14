import { ArrowDownToLine, Cloud, CloudOff, Smartphone } from "lucide-react";

const ICON = { stream: Cloud, folder: Smartphone, phone: CloudOff } as const;
const TONE: Record<string, string> = { auto: "text-muted", waiting: "text-warning", stream: "text-muted", phone: "text-muted" };

/** The mark before a row's artist: an arrow for a copy here (pink kept, grey automatic, amber waiting for space), a cloud
 *  for stream only, a phone for a Music Folder file, a crossed-out cloud when the server lacks it. */
export function OfflineMark({ kind }: { kind: string | undefined }) {
  if (!kind) return null;
  const Icon = (ICON as Record<string, typeof Cloud>)[kind] ?? ArrowDownToLine;
  return <Icon aria-hidden strokeWidth={2.5} className={`me-[0.05rem] size-3 ${TONE[kind] ?? "text-primary"} ${kind === "downloading" ? "offline-pulse" : ""}`} />;
}
