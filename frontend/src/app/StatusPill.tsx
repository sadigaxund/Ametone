// Which pill stands under the top bar, one at a time: the library away, else a running import, else a search for details, else changes the server has
// not taken (docs/spec/notices.md).
import { useEffect, useState, type ReactNode } from "react";
import { CloudOff, CloudUpload, HardDrive } from "lucide-react";
import { Button } from "my-you-eye";
import { retryServer, useAway } from "@/api/away";
import { DetailsPill } from "@/features/details/many/DetailsPill";
import { ImportPill } from "@/features/download/source/ImportPill";
import { useCanEdit, useConfig, useFolderAway } from "./configStore";
import { TopPill } from "./TopPill";
import { useFolderWatch, useServerBack } from "./serverBack";

/** The library away: whole for this long, then only its icon. */
const WHOLE_MS = 5000;

const when = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  const today = d.toDateString() === new Date().toDateString();
  // Kept on one line: "12:20 AM" never breaks.
  return (today ? d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : d.toLocaleDateString([], { day: "numeric", month: "short" })).replace(/\s/g, "\u00a0");
};

function Line({ icon, title, children }: { icon: ReactNode; title: string; children: string }) {
  return (
    <div className="flex min-w-0 items-center gap-3 px-1 py-2 [&>svg]:size-5 [&>svg]:shrink-0 [&>svg]:text-muted">
      {icon}
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-sm font-semibold">{title}</span>
        <span className="text-sm text-muted">{children}</span>
      </div>
    </div>
  );
}

const counted = (n: number) => `${n} Change${n === 1 ? "" : "s"} Waiting`;
const Waiting = ({ n }: { n: number }) => (
  <Line icon={<CloudUpload aria-hidden />} title={counted(n)}>
    {n === 1 ? "It is safe on this device and goes to the server by itself." : "They are safe on this device and go to the server by themselves."}
  </Line>
);

function LibraryAway({ server }: { server: boolean }) {
  const { since, pending } = useAway();
  const [small, setSmall] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSmall(true), WHOLE_MS);
    return () => clearTimeout(t);
  }, []);
  const retry = () => {
    setBusy(true);
    void (server ? retryServer() : useConfig.getState().load()).finally(() => setBusy(false));
  };
  return (
    <TopPill
      kind="library" title="Library Away" small={small} button={{ label: "Retry", busy, onClick: retry }} icon={<CloudOff aria-hidden className="size-[1.125rem] text-warning" />}
      action={<Button type="button" variant="secondary" size="sm" loading={busy} onClick={retry}>Retry</Button>}
    >
      {server
        ? <Line icon={<CloudOff aria-hidden />} title="Can't Reach the Server">{`Showing your library ${since ? `from ${when(since)}` : "as last seen"}. Only tracks on this device play.`}</Line>
        : <Line icon={<HardDrive aria-hidden />} title="Can't Reach the Music Folder">The server answers, but not the drive with the music. Only tracks on this device play.</Line>}
      {pending > 0 && <Waiting n={pending} />}
    </TopPill>
  );
}

export function StatusPill() {
  useServerBack();
  const { away, stuck } = useAway();
  const folder = useFolderAway();
  useFolderWatch(folder);
  const canEdit = useCanEdit();
  if (away || folder) return <LibraryAway key={away ? "server" : "folder"} server={away} />;
  const changes = stuck > 0 && (
    <TopPill kind="changes" title={counted(stuck)} icon={<CloudUpload aria-hidden className="size-[1.125rem] text-muted" />}><Waiting n={stuck} /></TopPill>
  );
  return canEdit ? <ImportPill otherwise={<DetailsPill otherwise={changes} />} /> : changes;
}
