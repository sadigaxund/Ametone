import { RotateCcw } from "lucide-react";
import { Button, Input, SegmentedControl, Tooltip } from "my-you-eye";
import { useMediaQuery } from "@/util/useMediaQuery";
import { OptionSelect } from "../effects/OptionSelect";
import { useMeta, type MetaState } from "@/stores/downloadMeta";
import { useSource } from "@/stores/downloadSource";
import { autoFilenameBase, resolvedExt } from "../metadata/filename";

const FORMATS = [
  { value: "auto", label: "Auto" },
  { value: "mp3", label: "MP3" },
  { value: "flac", label: "FLAC" },
  { value: "wav", label: "WAV" },
];

/** Bar controls 1+2: export format and the file name (extension shown as a suffix; auto name until edited). */
export function ExportFields() {
  const m = useMeta();
  const lossless = useSource((s) => s.lossless);
  // Under ~520 px the four segments would leave the name field ~60 px: a Select keeps both usable.
  const narrow = useMediaQuery("(max-width: 520px)");
  const ext = resolvedExt(m.format, lossless);
  const name = m.fnameCustomOn ? m.fnameCustom : autoFilenameBase(m);
  return (
    <>
      {narrow ? (
        <span className="w-24 shrink-0">
          <OptionSelect label="Export format" value={m.format} options={FORMATS} onChange={(v) => m.patch({ format: v as MetaState["format"] })} />
        </span>
      ) : (
        <SegmentedControl
          size="md"
          aria-label="Export format"
          options={FORMATS}
          value={m.format}
          onValueChange={(v) => m.patch({ format: v as MetaState["format"] })}
        />
      )}
      <div className="min-w-0 flex-1">
        <Input
          size="sm"
          aria-label="File name"
          autoComplete="off"
          title={`${name}.${ext}`}
          value={name}
          onChange={(e) => m.patch({ fnameCustomOn: true, fnameCustom: e.target.value })}
          trailing={<span className="font-mono text-muted">.{ext}</span>}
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
