import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Badge, Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "my-you-eye";
import { deleteShare, editShare, listShares, sharesKey, type ShareLink } from "@/api";
import { confirm } from "@/app/confirm";
import { toastError } from "@/app/toast";
import { Box, SectionHead, fmtListen } from "@/features/stats/parts";
import { copyLink, DURATIONS } from "./ShareDialog";

function ends(s: ShareLink): string {
  if (s.state === "ended") return "Ended";
  if (s.duration === "once") return "One visit";
  if (!s.expires) return "No end";
  const h = (s.expires * 1000 - Date.now()) / 3_600_000;
  return h < 1 ? `Ends in ${Math.max(1, Math.round(h * 60))} min` : h < 48 ? `Ends in ${Math.round(h)} h` : `Ends in ${Math.round(h / 24)} days`;
}

const sum = (o: Record<string, number>) => Object.values(o).reduce((a, n) => a + n, 0);
const KIND = { playlist: "Playlist", favorites: "Favorites", track: "Track" } as const;

/**
 * Stats › Shared Links (mock 5 B): every link and its numbers in one table (opens, distinct listeners, time
 * listened, hearts), with Copy, Extend and End Now; an ended link can be removed.
 */
export function SharedLinks() {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: sharesKey, queryFn: listShares });
  const links = data?.shares ?? [];
  const run = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
      await qc.invalidateQueries({ queryKey: sharesKey });
    } catch (e) {
      toastError(e instanceof Error ? e.message : String(e));
    }
  };
  if (!links.length) return null;
  return (
    <>
      <div className="mt-2" />
      <SectionHead title="Shared Links" />
      <Box title={`${links.filter((s) => s.state === "live").length} live of ${links.length}`}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[40rem] border-collapse text-sm">
            <thead>
              <tr className="text-left text-xs uppercase text-muted">
                <th className="py-2 pr-3 font-medium">Link</th>
                <th className="py-2 pr-3 font-medium">Ends</th>
                <th className="py-2 pr-3 text-right font-medium">Opens</th>
                <th className="py-2 pr-3 text-right font-medium">Listeners</th>
                <th className="py-2 pr-3 text-right font-medium">Listened</th>
                <th className="py-2 pr-3 text-right font-medium">Hearts</th>
                <th className="py-2" />
              </tr>
            </thead>
            <tbody>
              {links.map((s) => (
                <tr key={s.token} className={`border-t border-border ${s.state === "ended" ? "text-muted" : ""}`}>
                  <td className="py-2 pr-3">
                    <span className="flex flex-col">
                      <span className="font-medium">{s.title || KIND[s.kind]}</span>
                      <span className="text-xs text-muted">{KIND[s.kind]} · /share/{s.token}</span>
                    </span>
                  </td>
                  <td className="py-2 pr-3">{s.state === "ended" ? <Badge size="sm" tone="soft">Ended</Badge> : ends(s)}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{s.opens}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{s.listeners}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{fmtListen(s.seconds)}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{sum(s.hearts)}</td>
                  <td className="py-2">
                    <span className="flex justify-end gap-1">
                      {s.state === "live" && <Button size="sm" variant="ghost" onClick={() => void copyLink(s.token)}>Copy</Button>}
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild><Button size="sm" variant="ghost">{s.state === "live" ? "Extend" : "Reopen"}</Button></DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          {DURATIONS.filter((d) => d.value !== "once").map((d) => (
                            <DropdownMenuItem key={d.value} onSelect={() => void run(() => editShare(s.token, { extend: d.value as Exclude<typeof d.value, "once"> }))}>{d.value === "forever" ? "No end" : `${d.label} from now`}</DropdownMenuItem>
                          ))}
                        </DropdownMenuContent>
                      </DropdownMenu>
                      {s.state === "live" ? (
                        <Button size="sm" variant="ghost" onClick={() => void run(() => editShare(s.token, { end: true }))}>End Now</Button>
                      ) : (
                        <Button size="sm" variant="ghost" onClick={() => void confirm({ title: "Remove this link?", description: "Its numbers go with it.", confirmLabel: "Remove" }).then((ok) => { if (ok) void run(() => deleteShare(s.token)); })}>Remove</Button>
                      )}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Box>
    </>
  );
}
