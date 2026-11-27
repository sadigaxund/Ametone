import { Badge, Button, Tooltip } from "my-you-eye";
import { Layers, Play, X } from "lucide-react";
import { ToggleButton } from "@/components/local";
import { useMixer } from "@/stores/mixerStore";
import { loadSnapshot } from "../preview/controller";
import { snapParts } from "../preview/snapshots";

/** A/B mixes: one chip per previewed effect combo; a click loads it and plays it instantly. */
export function MixPanel() {
  const snapshots = useMixer((s) => s.snapshots);
  const activeId = useMixer((s) => s.activeId);
  const remove = useMixer((s) => s.remove);
  const clear = useMixer((s) => s.clear);

  return (
    <section aria-label="Mixes" className="flex min-w-0 flex-col gap-2 border-t border-border pt-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-xs font-semibold text-muted">
          <Layers aria-hidden className="size-3.5" />
          Mixes
        </h3>
        <Button type="button" variant="ghost" size="sm" disabled={snapshots.length === 0} onClick={clear}>
          Clear
        </Button>
      </div>
      {snapshots.length === 0 ? (
        <p className="text-xs italic text-muted">Press play — each mix you preview is saved here to flip between.</p>
      ) : (
        <ul className="flex max-h-[38vh] min-w-0 flex-wrap gap-2 overflow-y-auto">
          {snapshots.map((s) => (
            <li key={s.id} className="flex min-w-0 max-w-full items-center">
              <Tooltip content={s.label}>
                <ToggleButton
                  size="sm"
                  pressed={s.id === activeId}
                  aria-label={`Play mix: ${s.label}`}
                  onClick={() => loadSnapshot(s.id)}
                  className="min-w-0 max-w-full"
                >
                  <Play aria-hidden className="size-3 shrink-0" />
                  <span className="flex min-w-0 flex-wrap gap-1">
                    {snapParts(s.params).map((t) => (
                      <Badge key={t} variant="neutral" tone="soft" className="max-w-full truncate">
                        {t}
                      </Badge>
                    ))}
                  </span>
                </ToggleButton>
              </Tooltip>
              <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove mix: ${s.label}`} onClick={() => remove(s.id)}>
                <X aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
