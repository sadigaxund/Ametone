import { X } from "lucide-react";
import { Button, Tooltip, MediaRow, SortableHandle, SortableList } from "my-you-eye";
import { coverUrl, trackTitle } from "@/api";
import { usePlayer } from "@/stores/playerStore";
import { clearQueue, playFromQueue, removeFromQueue, reorderQueue } from "./playback";

/**
 * "Up next": reorderable, click a row to play it now, hidden when empty (as in the old panel). `fill`: the full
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
      {!queue.length && <p className="m-0 text-sm text-muted">Nothing up next. Add tracks with Play Next or Add to Queue.</p>}
      <div className={`min-w-0 overflow-y-auto ${fill ? "min-h-0 flex-1" : "max-h-48"}`}>
        <SortableList
          className="gap-1"
          label="Up next queue"
          items={queue}
          getKey={(e) => String(e.qid)}
          getLabel={(e) => trackTitle(e.track)}
          onReorder={reorderQueue}
          renderItem={(e, state) => (
            <MediaRow
              size="sm"
              title={trackTitle(e.track)}
              subtitle={e.track.artists.join(", ")}
              cover={coverUrl(e.track.id, e.track.updated_at, 96)}
              hint="Play now"
              onSelect={() => playFromQueue(state.index)}
              actions={
                <>
                  <SortableHandle handleProps={state.handleProps} />
                  <Tooltip content="Remove from queue">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Remove ${trackTitle(e.track)} from queue`}
                      onClick={() => removeFromQueue(state.index)}
                    >
                      <X aria-hidden />
                    </Button>
                  </Tooltip>
                </>
              }
            />
          )}
        />
      </div>
    </section>
  );
}
