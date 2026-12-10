import { useMemo } from "react";
import { ListStart, X } from "lucide-react";
import { Button, ContextMenuItem, Tooltip, MediaRow, SortableHandle, SortableList } from "my-you-eye";
import { trackCoverUrl, trackTitle } from "@/api";
import { usePlayer } from "@/stores/playerStore";
import type { SelectionContext } from "@/stores/selection";
import { RowContextMenu } from "@/features/library/select/RowContextMenu";
import { SelectTick } from "@/features/library/select/RowParts";
import { QueueSelectionBar } from "@/features/library/select/OtherBars";
import { queueRowId, type QueueRow } from "@/features/library/select/otherActions";
import { useRowSelect } from "@/features/library/select/useRowSelect";
import { useSelecting } from "@/stores/selection";
import { clearQueue, playFromQueue, removeFromQueue, reorderQueue } from "./playback";
import { reorderQueueTo } from "./queue";

/**
 * "Up next": reorderable, click a row to play it now, hidden when empty (as in the old panel). `fill`: the full
 * player's side panel: it takes the panel's height, says so when empty, and has a ✕ (`onClose`).
 */
export function QueuePanel({ fill, onClose }: { fill?: boolean; onClose?: () => void }) {
  const queue = usePlayer((s) => s.queue);
  // Selecting several (mock S1): Up Next's heading becomes its selection bar; dragging waits until it ends.
  const rows: QueueRow[] = useMemo(() => queue.map((e) => ({ ...e, id: queueRowId(e) })), [queue]);
  const selecting = useSelecting("queue");
  if (!queue.length && !fill) return null;
  return (
    <section aria-label="Up next" className={`flex min-w-0 flex-col gap-2 text-left ${fill ? "min-h-0 flex-1" : "border-t border-border pt-3"}`}>
      {selecting ? <QueueSelectionBar /> : <div className="flex items-center justify-between gap-2">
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
      </div>}
      <div className={`min-w-0 overflow-y-auto ${fill ? "min-h-0 flex-1" : "max-h-48"}`}>
        <SortableList
          className="gap-1"
          label="Up next queue"
          empty={<p className="m-0 text-sm text-muted">Nothing up next.</p>}
          items={rows}
          getKey={(e) => String(e.qid)}
          getLabel={(e) => trackTitle(e.track)}
          onReorder={reorderQueue}
          renderItem={(e, state) => (
            <QueueRowView e={e} index={state.index} list={rows} handle={<SortableHandle handleProps={state.handleProps} />} />
          )}
        />
      </div>
    </section>
  );
}

function QueueRowView({ e, index, list, handle }: { e: QueueRow; index: number; list: QueueRow[]; handle: React.ReactNode }) {
  const ctx: SelectionContext = { kind: "queue", list, inPlaylistId: null, manualPlaylists: [] };
  const { selecting, selected, pick, rowProps } = useRowSelect(e, index, ctx);
  return (
    <RowContextMenu onPick={pick} selecting={selecting} actions={<>
      {index > 0 && <ContextMenuItem onSelect={() => reorderQueueTo((q) => [...q.filter((x) => x.qid === e.qid), ...q.filter((x) => x.qid !== e.qid)])}><ListStart aria-hidden /> Play Next</ContextMenuItem>}
      <ContextMenuItem destructive onSelect={() => removeFromQueue(index)}><X aria-hidden /> Remove from Up Next</ContextMenuItem>
    </>}>
    <div className="group/row relative flex min-w-0 select-none [-webkit-touch-callout:none]" {...rowProps}>
            <MediaRow
              size="sm"
              className="min-w-0 flex-1"
              title={trackTitle(e.track)}
              subtitle={e.track.artists.join(", ")}
              cover={trackCoverUrl(e.track, 96)}
              hint={selecting ? undefined : "Play now"}
              active={selecting && selected}
              onSelect={() => (selecting ? pick() : playFromQueue(index))}
              actions={selecting ? <SelectTick selected={selected} /> : (
                <>
                  {handle}
                  <Tooltip content="Remove from queue">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Remove ${trackTitle(e.track)} from queue`}
                      onClick={() => removeFromQueue(index)}
                    >
                      <X aria-hidden />
                    </Button>
                  </Tooltip>
                </>
              )}
            />
    </div>
    </RowContextMenu>
  );
}
