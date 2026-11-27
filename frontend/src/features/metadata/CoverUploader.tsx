import { useRef } from "react";
import { Button } from "my-you-eye";
import { RotateCcw, Upload } from "lucide-react";
import { CoverImage } from "@/components/local";
import { toastError } from "@/app/toast";
import { resizeImageFile } from "@/util/image";

const COVER_MAX = 800;

interface Props {
  /** Image shown (URL or data: URL). */
  src: string;
  /** A new image was chosen: preview + base64 (no prefix) to send on save. */
  onPick: (dataUrl: string, base64: string) => void;
  /** Reset was pressed: the owner restores its own original cover. */
  onReset: () => void;
}

/** Cover preview with Upload (resized to JPEG, max 800 px) and Reset. */
export function CoverUploader({ src, onPick, onReset }: Props) {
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
    <div className="mx-auto flex w-full min-w-0 max-w-48 flex-col gap-2 sm:max-w-none">
      <CoverImage src={src} alt="Cover" className="w-full" />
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
      <div className="flex min-w-0 flex-col gap-2">
        <Button type="button" variant="secondary" size="md" onClick={() => input.current?.click()}>
          <Upload aria-hidden /> Upload
        </Button>
        <Button type="button" variant="secondary" size="md" onClick={onReset}>
          <RotateCcw aria-hidden /> Reset
        </Button>
      </div>
    </div>
  );
}
