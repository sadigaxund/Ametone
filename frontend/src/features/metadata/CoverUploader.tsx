import { useRef } from "react";
import { Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, Image, Tooltip } from "my-you-eye";
import { Crop, Music, Pencil, RotateCcw, Upload } from "lucide-react";
import { toastFail } from "@/app/toastFail";
import { adjustPicture } from "@/features/picture/AdjustPicture";
import { choosePicture, type Shown } from "@/features/picture/whole";

const COVER_MAX = 800;

export interface CoverProps {
  /** Image shown (URL or data: URL). */
  src: string;
  /** What Adjust starts from; `src` stands in for its address. */
  shown?: Omit<Shown, "src">;
  /** A new image was chosen: preview + base64 (no prefix) to send on save. */
  onPick: (dataUrl: string, base64: string) => void;
  /** Reset was pressed: the owner restores its own original cover. */
  onReset: () => void;
}

/** The cover beside Title and Subtitle, with an edit button on it for Upload and Back to original. */
export function CoverUploader({ src, shown, onPick, onReset }: CoverProps) {
  const input = useRef<HTMLInputElement>(null);

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const { dataUrl, base64 } = await choosePicture(file, COVER_MAX);
      onPick(dataUrl, base64);
    } catch (e) {
      toastFail("Could not read that image", "Cover read failed", e);
    }
  };

  const adjust = async () => {
    const r = await adjustPicture({ ...shown, src }, COVER_MAX);
    if (r) onPick(r.dataUrl, r.base64);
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
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => input.current?.click()}><Upload aria-hidden /> Upload Image</DropdownMenuItem>
          {src && src !== "data:," && <DropdownMenuItem onSelect={() => void adjust()}><Crop aria-hidden /> Adjust</DropdownMenuItem>}
          <DropdownMenuItem onSelect={onReset}><RotateCcw aria-hidden /> Back to Original</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
