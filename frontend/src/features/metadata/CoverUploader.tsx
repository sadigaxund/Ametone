import { useRef } from "react";
import { Button, Tooltip, Image } from "my-you-eye";
import { RotateCcw, Upload, Music } from "lucide-react";
import { toastError } from "@/app/toast";
import { resizeImageFile } from "@/util/image";

const COVER_MAX = 800;

export interface CoverProps {
  /** Image shown (URL or data: URL). */
  src: string;
  /** A new image was chosen: preview + base64 (no prefix) to send on save. */
  onPick: (dataUrl: string, base64: string) => void;
  /** Reset was pressed: the owner restores its own original cover. */
  onReset: () => void;
}

/**
 * Cover preview (spans grid rows 1-2, stretches to them, min 150 px / 112 px) and the Upload | Reset pair
 * (row 3, field height). Renders two items of the MetadataFields grid, placed in column 1.
 */
export function CoverUploader({ src, onPick, onReset }: CoverProps) {
  const input = useRef<HTMLInputElement>(null);

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const { dataUrl, base64 } = await resizeImageFile(file, COVER_MAX);
      onPick(dataUrl, base64);
    } catch (e) {
      toastError(e instanceof Error ? e.message : "Could not read that image");
    }
  };

  return (
    <>
      <div className="relative col-start-1 row-span-2 row-start-1 h-full min-h-28 self-stretch sm:min-h-[9.375rem]">
        <Image src={src} alt="Cover" aspect="square" radius="sm" fallback={<Music aria-hidden className="size-1/3" />} className="absolute inset-0 size-full" />
      </div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="hidden"
        aria-label="Cover image file"
        onChange={(e) => {
          void onFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <div className="col-start-1 row-start-3 grid min-w-0 grid-cols-2 gap-1.5">
        <Tooltip content="Upload a cover image">
          <Button type="button" variant="secondary" size="sm" className="min-w-0 px-0" onClick={() => input.current?.click()}>
            <Upload aria-hidden className="hidden sm:block" /> Upload
          </Button>
        </Tooltip>
        <Tooltip content="Back to the original cover">
          <Button type="button" variant="secondary" size="sm" className="min-w-0 px-0" onClick={onReset}>
            <RotateCcw aria-hidden className="hidden sm:block" /> Reset
          </Button>
        </Tooltip>
      </div>
    </>
  );
}
