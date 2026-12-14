import { ListStart, X } from "lucide-react";
import { Button, Tooltip, MediaRow } from "my-you-eye";
import { trackCoverUrl, trackTitle } from "@/api";
import { usePlayer, type QueueEntry } from "@/stores/playerStore";
import { RowContextMenu, RowMore } from "@/features/library/select/RowContextMenu";
import { clearQueue, playFromQueue, removeFromQueue } from "./playback";
import { reorderQueueTo } from "./queue";

/**
 * "Up next": click a row to play it now (no dragging: Play Next and Clear are enough, owner 2026-12-10), hidden when empty (as in the old panel). `fill`: the full
 * player's side panel: it takes the panel's height, says so when empty, and has a ✕ (`onClose`).
 */
export function QueuePanel({ fill, onClose }: { fill?: boolean; onClose?: () => void }) {
  const queue = usePlayer((s) => s.queue);
  if (!queue.length && !fill) return null;
  return (
    <section aria-label="Up next" className={`flex min-w-0 flex-col gap-2 text-left ${fill ? "min-h-0 flex-1" : "border-t border-border pt-3"}`}>
      <div className="flex items-center justify-between gap-2">
        <h3 className="m-0 text-xs font-semibold uppercase text-muted">Up Next</h3>
        <span className="flex items-center gap-1">
          {queue.length > 0 && (
            <Button type="button" variant="ghost" size="sm" onClick={clearQueue}>
              Clear
            </Button>
          )}
          {onClose && (
            <Tooltip content="Close up next">
              <Button type="button" variant="ghost" size="icon-sm" aria-label="Close up next" onClick={onClose}>
                <X aria-hidden />
              </Button>
            </Tooltip>
          )}
        </span>
      </div>
      <div className={`min-w-0 overflow-y-auto ${fill ? "min-h-0 flex-1" : "max-h-48"}`}>
        {queue.length ? (
          <ul aria-label="Up next queue" className="m-0 flex list-none flex-col gap-1 p-0">
            {queue.map((e, i) => <li key={e.qid}><QueueRowView e={e} index={i} /></li>)}
          </ul>
        ) : <p className="m-0 text-sm text-muted">Nothing up next.</p>}
      </div>
    </section>
  );
}

function QueueRowView({ e, index }: { e: QueueEntry; index: number }) {
  // One ⋮ holds everything (owner 2026-12-10, mock R1); no selecting here (LIB-49, owner 2026-12-11). A right-click or
  // a long press opens the same menu.
  const actions = [
    { label: "Play Next", icon: <ListStart aria-hidden />, disabled: index === 0, onSelect: () => reorderQueueTo((q) => [...q.filter((x) => x.qid === e.qid), ...q.filter((x) => x.qid !== e.qid)]) },
    { label: "Remove", icon: <X aria-hidden />, onSelect: () => removeFromQueue(index), destructive: true },
  ];
  return (
    <RowContextMenu actions={actions}>
      <div className="group/row relative flex min-w-0 select-none [-webkit-touch-callout:none]">
        <MediaRow
          size="sm"
          className="min-w-0 flex-1"
          title={trackTitle(e.track)}
          subtitle={e.track.artists.join(", ")}
          cover={trackCoverUrl(e.track, 96)}
          hint="Play now"
          onSelect={() => playFromQueue(index)}
          actions={<RowMore name={trackTitle(e.track)} actions={actions} />}
        />
      </div>
    </RowContextMenu>
  );
}
