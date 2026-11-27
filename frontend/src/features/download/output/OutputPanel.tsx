import { useRef } from "react";
import { Badge, Button, Card, CardContent, FormField, Input, Tooltip } from "my-you-eye";
import { ArrowRight, Pencil, RotateCcw, SlidersHorizontal } from "lucide-react";
import { Collapsible } from "@/components/local";
import { useMeta, type MetaState } from "@/stores/downloadMeta";
import { useSource } from "@/stores/downloadSource";
import { OptionSelect } from "../effects/OptionSelect";
import { autoFilenameBase, currentFilenameBase, resolvedExt } from "../metadata/filename";

const FORMATS = [
  { value: "auto", label: "Auto" },
  { value: "mp3", label: "MP3 320" },
  { value: "flac", label: "FLAC" },
  { value: "wav", label: "WAV" },
];

/** Output & technical: source -> export format, tag separator lives with the metadata, file name. */
export function OutputPanel() {
  const m = useMeta();
  const srcLabel = useSource((s) => s.srcLabel);
  const lossless = useSource((s) => s.lossless);
  const nameInput = useRef<HTMLInputElement>(null);
  const ext = resolvedExt(m.format, lossless);

  const startEditing = () => {
    m.patch({ fnameCustomOn: true, fnameCustom: m.fnameCustom || autoFilenameBase(m) });
    requestAnimationFrame(() => nameInput.current?.focus());
  };

  return (
    <Card className="min-w-0">
      <CardContent className="pt-panel">
        <Collapsible
          title={
            <span className="inline-flex items-center gap-2">
              <SlidersHorizontal aria-hidden className="size-4" /> Export options
            </span>
          }
        >
          <div className="flex min-w-0 flex-col gap-4 pt-3">
            <FormField label="Export format">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <Tooltip content="Source format">
                  <span><Badge variant="neutral" tone="soft">{srcLabel}</Badge></span>
                </Tooltip>
                <ArrowRight aria-hidden className="size-4 text-muted" />
                <span className="w-36 min-w-0 shrink-0">
                  <OptionSelect
                    label="Export format"
                    value={m.format}
                    options={FORMATS}
                    onChange={(v) => m.patch({ format: v as MetaState["format"] })}
                  />
                </span>
                {m.format === "auto" && <span className="text-sm text-muted">→ {ext.toUpperCase()}</span>}
              </div>
            </FormField>
            <FormField label="File name">
              {m.fnameCustomOn ? (
                <div className="flex min-w-0 items-center gap-2">
                  <Input
                    ref={nameInput}
                    size="sm"
                    className="min-w-0"
                    placeholder="Custom name…"
                    autoComplete="off"
                    value={m.fnameCustom}
                    onChange={(e) => m.patch({ fnameCustom: e.target.value })}
                  />
                  <span className="shrink-0 font-mono text-sm text-muted">.{ext}</span>
                  <Button
                    type="button" variant="ghost" size="icon-sm" aria-label="Use the auto name"
                    onClick={() => m.patch({ fnameCustomOn: false, fnameCustom: "" })}
                  >
                    <RotateCcw aria-hidden />
                  </Button>
                </div>
              ) : (
                <div className="flex min-w-0 items-center gap-2">
                  <p className="min-w-0 flex-1 truncate font-mono text-sm" title={`${currentFilenameBase(m)}.${ext}`}>
                    {currentFilenameBase(m)}.{ext}
                  </p>
                  <Button type="button" variant="ghost" size="icon-sm" aria-label="Rename file" onClick={startEditing}>
                    <Pencil aria-hidden />
                  </Button>
                </div>
              )}
            </FormField>
          </div>
        </Collapsible>
      </CardContent>
    </Card>
  );
}
