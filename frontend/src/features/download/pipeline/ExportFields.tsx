import { ChevronDown, RotateCcw } from "lucide-react";
import {
  Button, DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger, Input, Tooltip,
} from "my-you-eye";
import { useMeta, type MetaState } from "@/stores/downloadMeta";
import { useSource } from "@/stores/downloadSource";
import { GlideText } from "@/app/GlideText";
import { autoFilenameBase, resolvedExt } from "../metadata/filename";

type Format = MetaState["format"];

/** Menu rows: format name + what it gives you (R11). Auto resolves to the source's extension. */
const quality = (f: Format, auto: string): string =>
  ({ auto: `.${auto} for this source`, mp3: "320 kbps", flac: "Lossless", wav: "Uncompressed" })[f];
const FORMATS: { value: Format; label: string }[] = [
  { value: "auto", label: "Auto" },
  { value: "mp3", label: "MP3" },
  { value: "flac", label: "FLAC" },
  { value: "wav", label: "WAV" },
];

/** One joined control: file name | extension. `label`: as a field of the Metadata card. A long name fades out before the
 *  extension and glides once to its end and back (GlideText). */
export function ExportFields({ label = false }: { label?: boolean }) {
  const m = useMeta();
  const lossless = useSource((s) => s.lossless);
  const ext = resolvedExt(m.format, lossless);
  const auto = resolvedExt("auto", lossless);
  const name = m.fnameCustomOn ? m.fnameCustom : autoFilenameBase(m);
  return (
    <>
      <div className="glide-field relative min-w-0 flex-1" data-labelled={label || undefined}>
        <Input
          size={label ? "md" : "sm"}
          label={label ? "File Name" : undefined}
          aria-label="File name"
          autoComplete="off"
          value={name}
          onChange={(e) => m.patch({ fnameCustomOn: true, fnameCustom: e.target.value })}
          trailing={
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button type="button" variant="ghost" size="compact" aria-label={`Export format: ${ext}`} data-testid="format-trigger">
                  <span>.{ext}</span>
                  <ChevronDown aria-hidden className="shrink-0" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" side="top">
                <DropdownMenuRadioGroup value={m.format}>
                  {FORMATS.map((f) => (
                    <DropdownMenuRadioItem
                      key={f.value}
                      value={f.value}
                      trailing={<span className="ml-3 shrink-0 text-xs text-muted">{quality(f.value, auto)}</span>}
                      onSelect={() => m.patch({ format: f.value })}
                    >
                      <span className="min-w-0 flex-1 truncate">{f.label}</span>
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          }
        />
        <GlideText>{name}</GlideText>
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
