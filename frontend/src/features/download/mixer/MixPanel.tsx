import { Badge, Button, Tooltip } from "my-you-eye";
import { Layers, X, Zap } from "lucide-react";
import { ToggleButton } from "@/components/local";
import { useMixer } from "@/stores/mixerStore";
import { useMixStatus } from "@/stores/mixStatus";
import { loadSnapshot } from "../preview/controller";
import { snapParts } from "../preview/snapshots";
import { MixIndicator } from "./MixIndicator";
import { clearMixes, removeMix } from "./mixOps";
import { useMixStatusPolling } from "./useMixStatus";
import { useScrollFade } from "./useScrollFade";

/**
 * A/B mixes: one fixed-height row (h-8) per previewed effect combo; a click loads it and plays it instantly.
 *
 * LAYOUT RULE (locked, see AGENTS.md "Layout rules"): the effects card is stretched to the metadata card's height
 * and this list fills what is left, scrolling inside itself. It always keeps 3 rows (min-h-26) and never
 * contributes its content height to the row (the scroller is absolutely positioned on md+). Stacked (phone): max 5 rows.
 */
export function MixPanel() {
  const snapshots = useMixer((s) => s.snapshots);
  const activeId = useMixer((s) => s.activeId);
  const render = useMixStatus((s) => s.byId);
  useMixStatusPolling();
  const { ref, fade } = useScrollFade<HTMLUListElement>();

  return (
    <section aria-label="Mixes" className="flex min-w-0 flex-col gap-2 border-t border-border pt-3 md:flex-1">
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-xs font-semibold text-muted">
          <Layers aria-hidden className="size-3.5" />
          Mixes
        </h3>
        <Button type="button" variant="ghost" size="sm" disabled={snapshots.length === 0} onClick={clearMixes}>
          Clear
        </Button>
      </div>
      {/* 3 rows = 3 x h-8 + 2 x gap-1; 5 rows = max-h-44. */}
      <div className="relative min-h-26 min-w-0 md:flex-1">
        {snapshots.length === 0 ? (
          <p className="text-xs italic text-muted">Press play — each mix you preview is saved here to flip between.</p>
        ) : (
          <ul
            ref={ref}
            data-mixes
            data-fade={fade || undefined}
            className="m-0 flex max-h-44 min-w-0 list-none flex-col gap-1 overflow-y-auto p-0 md:absolute md:inset-0 md:max-h-none"
          >
            {snapshots.map((s) => (
              <li key={s.id} className="flex h-8 min-w-0 shrink-0 items-center gap-1" data-mix-row>
                <Tooltip content={s.label}>
                  <ToggleButton
                    size="sm"
                    pressed={s.id === activeId}
                    aria-label={`Play mix: ${s.label}`}
                    onClick={() => loadSnapshot(s.id)}
                    className="min-w-0 flex-1 justify-start"
                  >
                    <span className="flex min-w-0 gap-1 overflow-hidden">
                      {snapParts(s.params).map((t) => (
                        <Badge key={t} variant="neutral" tone="soft" className="shrink-0 whitespace-nowrap">
                          {t}
                        </Badge>
                      ))}
                    </span>
                    {s.params.quality === "fast" && (
                      <Tooltip content="Fast preview (128k MP3)">
                        <span role="img" aria-label="Fast preview (128k MP3)" data-fast className="inline-flex shrink-0 text-warning">
                          <Zap aria-hidden className="size-3.5" />
                        </span>
                      </Tooltip>
                    )}
                  </ToggleButton>
                </Tooltip>
                <MixIndicator state={render[s.id]} audible={s.id === activeId} />
                <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove mix: ${s.label}`} onClick={() => removeMix(s.id)}>
                  <X aria-hidden />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
