import { ChevronDown, RotateCcw } from "lucide-react";
import {
  Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, Input, Tooltip,
} from "my-you-eye";
import { MenuCheck } from "@/components/local";
import { useMeta, type MetaState } from "@/stores/downloadMeta";
import { useSource } from "@/stores/downloadSource";
import { autoFilenameBase, resolvedExt } from "../metadata/filename";

type Format = MetaState["format"];

/** Menu rows: format name + what it gives you (R11). Auto resolves to the source's extension. */
const quality = (f: Format, auto: string): string =>
  ({ auto: `.${auto} for this source`, mp3: "320 kbps", flac: "lossless", wav: "uncompressed" })[f];
const FORMATS: { value: Format; label: string }[] = [
  { value: "auto", label: "Auto" },
  { value: "mp3", label: "MP3" },
  { value: "flac", label: "FLAC" },
  { value: "wav", label: "WAV" },
];

/**
 * Bar control: ONE joined control, [file name | ".ext v" dropdown]. The extension trigger sits in the Input's trailing slot
 * so a long name truncates before it, never under it. GAP: my-you-eye has no input-group/addon pattern and `Input`'s
 * trailing slot reserves a fixed `pr-11`, so the right padding is widened with a layout class to fit ".flac v". Button `xs` is an icon-only tier (size-5), so `sm` is used.
 */
export function ExportFields() {
  const m = useMeta();
  const lossless = useSource((s) => s.lossless);
  const ext = resolvedExt(m.format, lossless);
  const auto = resolvedExt("auto", lossless);
  const name = m.fnameCustomOn ? m.fnameCustom : autoFilenameBase(m);
  return (
    <>
      <div className="min-w-0 flex-1">
        <Input
          size="sm"
          aria-label="File name"
          autoComplete="off"
          title={`${name}.${ext}`}
          value={name}
          className="pr-24" // trailing reserves only pr-11: sadigaxund/my-you-eye#88
          onChange={(e) => m.patch({ fnameCustomOn: true, fnameCustom: e.target.value })}
          trailing={
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                {/* sm, not a compact text size: sadigaxund/my-you-eye#89 */}
                <Button type="button" variant="ghost" size="sm" aria-label={`Export format: ${ext}`} data-testid="format-trigger">
                  <span>.{ext}</span>
                  <ChevronDown aria-hidden className="shrink-0" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" side="top">
                {FORMATS.map((f) => (
                  <DropdownMenuItem key={f.value} onSelect={() => m.patch({ format: f.value })}>
                    <MenuCheck checked={m.format === f.value} />
                    <span className="min-w-0 flex-1 truncate">{f.label}</span>
                    <span className="ml-3 shrink-0 text-xs text-muted">{quality(f.value, auto)}</span>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          }
        />
      </div>
      {m.fnameCustomOn && (
        <Tooltip content="Use the auto name">
          <Button type="button" variant="ghost" size="sm" aria-label="Use the auto name" onClick={m.resetFilename}>
            <RotateCcw aria-hidden />
          </Button>
        </Tooltip>
      )}
    </>
  );
}
