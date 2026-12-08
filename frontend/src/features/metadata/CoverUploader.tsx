import { keepTooltipShut } from "@/app/keepTooltipShut";
import { useRef } from "react";
import { Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, Image, Tooltip } from "my-you-eye";
import { Music, Pencil, RotateCcw, Upload } from "lucide-react";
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
 * Cover preview (spans the Title and Artist rows, option C approved 2026-11-29) with an edit button on it that
 * opens Upload / Back to original. One item of the MetadataFields grid, placed in column 1.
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
    <div className="relative col-start-1 row-span-2 row-start-1 h-full min-h-28 self-stretch">
      <Image src={src} alt="Cover" aspect="square" radius="sm" fallback={<Music aria-hidden className="size-1/3" />} className="absolute inset-0 size-full" />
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
      <DropdownMenu>
        <Tooltip content="Change cover">
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="secondary" size="icon-sm" shape="round" aria-label="Change cover" className="absolute bottom-1.5 right-1.5">
              <Pencil aria-hidden />
            </Button>
          </DropdownMenuTrigger>
        </Tooltip>
        <DropdownMenuContent onCloseAutoFocus={keepTooltipShut} align="end">
          <DropdownMenuItem onSelect={() => input.current?.click()}><Upload aria-hidden /> Upload image…</DropdownMenuItem>
          <DropdownMenuItem onSelect={onReset}><RotateCcw aria-hidden /> Back to original</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
