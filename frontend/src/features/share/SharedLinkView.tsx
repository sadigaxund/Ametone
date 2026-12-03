import { Heart, Link2, Play } from "lucide-react";
import { Button, Card, CardContent, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, EmptyState, MediaRow } from "my-you-eye";
import { coverUrl, trackTitle, type LibraryItem } from "@/api";
import { confirm } from "@/app/confirm";
import { useRoute } from "@/app/router";
import { paths } from "@/features/library/route";
import { fmtListen } from "@/features/stats/parts";
import { copyLink, DURATIONS } from "./ShareDialog";
import { deleteShare, editShare, endsText, useLinkAction, useShareLinks } from "./links";

const KIND = { playlist: "Shared Playlist", favorites: "Shared Favorites", track: "Shared Track" } as const;

/** One share link (mock 5 A): its numbers on top, Copy Link / Extend / End Now, then plays and hearts per track. */
export function SharedLinkView({ token, items }: { token: string; items: LibraryItem[] }) {
  const { go } = useRoute();
  const links = useShareLinks();
  const run = useLinkAction();
  const s = links.find((x) => x.token === token);
  if (!s) return <EmptyState className="flex-1" title="No such link" description="It may have been removed." />;
  const sum = (o: Record<string, number>) => Object.values(o).reduce((a, n) => a + n, 0);
  const byId = new Map(items.map((it) => [it.track_id || it.youtube_id, it]));
  const ids = [...new Set([...Object.keys(s.plays), ...Object.keys(s.hearts)])]
    .sort((a, b) => (s.plays[b] ?? 0) - (s.plays[a] ?? 0) || (s.hearts[b] ?? 0) - (s.hearts[a] ?? 0));
  const numbers = [
    { label: s.state === "live" ? "Link" : "State", value: endsText(s) },
    { label: "Opens", value: String(s.opens) },
    { label: "Listeners", value: String(s.listeners) },
    { label: "Listened", value: fmtListen(s.seconds) },
    { label: "Hearts", value: String(sum(s.hearts)) },
  ];
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-4">
      <header className="flex min-w-0 flex-col gap-1">
        <span className="text-xs font-medium uppercase tracking-wider text-muted">{KIND[s.kind]}</span>
        <h1 className="m-0 truncate font-display text-3xl font-extrabold">{s.title}</h1>
        <p className="m-0 truncate text-sm text-muted">/share/{s.token}</p>
      </header>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
        {numbers.map((n) => (
          <Card key={n.label}>
            <CardContent size="sm" className="flex flex-col gap-0.5">
              <span className="text-xs text-muted">{n.label}</span>
              <span className="truncate font-display text-lg font-semibold tabular-nums">{n.value}</span>
            </CardContent>
          </Card>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {s.state === "live" && <Button variant="secondary" size="sm" onClick={() => void copyLink(s.token)}><Link2 aria-hidden /> Copy Link</Button>}
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Button variant="secondary" size="sm">{s.state === "live" ? "Extend" : "Reopen"}</Button></DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {DURATIONS.filter((d) => d.value !== "once").map((d) => (
              <DropdownMenuItem key={d.value} onSelect={() => void run(() => editShare(s.token, { extend: d.value as Exclude<typeof d.value, "once"> }))}>
                {d.value === "forever" ? "No end" : `${d.label} from now`}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        {s.state === "live" ? (
          <Button variant="secondary" size="sm" onClick={() => void run(() => editShare(s.token, { end: true }))}>End Now</Button>
        ) : (
          <Button variant="ghost" size="sm" onClick={() => void confirm({ title: "Remove this link?", description: "Its numbers go with it.", confirmLabel: "Remove", destructive: true }).then((ok) => {
            if (ok) void run(() => deleteShare(s.token)).then(() => go(paths.all));
          })}>Remove</Button>
        )}
      </div>
      <section aria-label="Plays and hearts per track" className="flex flex-col gap-1">
        {ids.length === 0 && <p className="m-0 text-sm text-muted">Nobody has played anything from this link yet.</p>}
        {ids.map((id) => {
          const it = byId.get(id);
          return (
            <MediaRow
              key={id}
              size="sm"
              title={it ? trackTitle(it) : "Removed track"}
              subtitle={it?.artists?.join(", ")}
              cover={it ? coverUrl(it.id, it.updated_at, 96) : null}
              meta={
                <span className="flex items-center gap-3 text-xs tabular-nums text-muted">
                  <span className="flex items-center gap-1"><Play aria-hidden className="size-3" />{s.plays[id] ?? 0}</span>
                  {s.show_hearts && <span className="flex items-center gap-1"><Heart aria-hidden className="size-3" />{s.hearts[id] ?? 0}</span>}
                </span>
              }
            />
          );
        })}
      </section>
    </div>
  );
}
