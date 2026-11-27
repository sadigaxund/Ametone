import { X } from "lucide-react";
import { Button, Tooltip } from "my-you-eye";
import { MediaRow, SortableHandle, SortableList } from "@/components/local";
import { coverUrl, trackTitle } from "@/api";
import { usePlayer } from "@/stores/playerStore";
import { clearQueue, playFromQueue, removeFromQueue, reorderQueue } from "./playback";

/** "Up next": reorderable, click a row to play it now, hidden when empty (as in the old panel). */
export function QueuePanel() {
  const queue = usePlayer((s) => s.queue);
  if (!queue.length) return null;
  return (
    <section aria-label="Up next" className="flex min-w-0 flex-col gap-2 border-t border-border pt-3 text-left">
      <div className="flex items-center justify-between gap-2">
        <h3 className="m-0 text-xs font-semibold uppercase text-muted">Up next</h3>
        <Button type="button" variant="ghost" size="sm" onClick={clearQueue}>
          Clear
        </Button>
      </div>
      <div className="max-h-48 min-w-0 overflow-y-auto">
        <SortableList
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
              cover={coverUrl(e.track.id, e.track.updated_at)}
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
