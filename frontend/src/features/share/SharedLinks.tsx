import { EllipsisVertical, Heart, Link2 } from "lucide-react";
import { Badge, Button, DropdownMenu, DropdownMenuContent, DropdownMenuTrigger, Image } from "my-you-eye";
import { shareImageUrl, type ShareLink } from "@/api";
import { navigate } from "@/app/router";
import { paths } from "@/features/library/route";
import { Box, SectionHead, fmtListen } from "@/features/stats/parts";
import { useIsMobile } from "@/util/useMediaQuery";
import { SharedMenuItems } from "./actions";
import { endsText, useShareLinks } from "./links";

const sum = (o: Record<string, number>) => Object.values(o).reduce((a, n) => a + n, 0);

function Actions({ s }: { s: ShareLink }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="icon-sm" variant="ghost" aria-label={`Actions for ${s.title}`} onClick={(e) => e.stopPropagation()}><EllipsisVertical aria-hidden /></Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end"><SharedMenuItems s={s} /></DropdownMenuContent>
    </DropdownMenu>
  );
}

function Thumb({ s }: { s: ShareLink }) {
  return (
    <Image src={shareImageUrl(s, 96) ?? ""} alt="" aspect="square" radius="sm" className="size-10 shrink-0"
      fallback={<span className="grid size-full place-items-center bg-primary-soft text-primary">{s.kind === "favorites" ? <Heart aria-hidden className="size-4 fill-current" /> : <Link2 aria-hidden className="size-4" />}</span>} />
  );
}

/**
 * Stats › Shared: every Shared list and its numbers (opens, distinct listeners, time listened, hearts). A table on a
 * computer; on a phone one card per list with the numbers in a row of four. A row or card opens the list; ⋮ has the
 * Shared actions.
 */
export function SharedLinks() {
  const links = useShareLinks();
  const mobile = useIsMobile();
  if (!links.length) return null;
  const open = (s: ShareLink) => navigate(paths.shared(s.token));
  return (
    <>
      <div className="mt-2" />
      <SectionHead title="Shared" />
      <Box title={`${links.filter((s) => s.state === "live").length} live of ${links.length}`}>
        {mobile ? (
          <div className="flex flex-col gap-2">
            {links.map((s) => (
              <div key={s.token} role="link" tabIndex={0} onClick={() => open(s)} onKeyDown={(e) => e.key === "Enter" && open(s)}
                className={`flex cursor-pointer flex-col gap-2 rounded-ui-sm border border-border p-3 ${s.state === "ended" ? "text-muted" : ""}`}>
                <div className="flex min-w-0 items-center gap-3">
                  <Thumb s={s} />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate font-medium">{s.title}</span>
                    <span className="truncate text-xs text-muted">{endsText(s)}</span>
                  </span>
                  <Actions s={s} />
                </div>
                <div className="grid grid-cols-4 gap-1.5 text-center">
                  {[["Opens", String(s.opens)], ["Listeners", String(s.listeners)], ["Listened", fmtListen(s.seconds)], ["Hearts", String(sum(s.hearts))]].map(([k, v]) => (
                    <span key={k} className="flex flex-col rounded-ui-sm bg-fg/5 px-1 py-1">
                      <span className="text-[0.6875rem] text-muted">{k}</span>
                      <span className="text-sm font-semibold tabular-nums">{v}</span>
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="text-left text-xs uppercase text-muted">
                <th className="py-2 pr-3 font-medium">Shared List</th>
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
                <tr key={s.token} onClick={() => open(s)} className={`cursor-pointer border-t border-border hover:bg-fg/5 ${s.state === "ended" ? "text-muted" : ""}`}>
                  <td className="py-2 pr-3">
                    <span className="flex items-center gap-3">
                      <Thumb s={s} />
                      <span className="flex min-w-0 flex-col">
                        <span className="font-medium">{s.title}</span>
                        <span className="text-xs text-muted">/share/{s.token}</span>
                      </span>
                    </span>
                  </td>
                  <td className="py-2 pr-3">{s.state === "ended" ? <Badge size="sm" tone="soft">Ended</Badge> : endsText(s).replace(/^Ends in /, "")}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{s.opens}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{s.listeners}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{fmtListen(s.seconds)}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{sum(s.hearts)}</td>
                  <td className="py-2 text-right" onClick={(e) => e.stopPropagation()}><Actions s={s} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Box>
    </>
  );
}
