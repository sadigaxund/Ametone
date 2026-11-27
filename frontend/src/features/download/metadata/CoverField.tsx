import { useRef } from "react";
import { Button } from "my-you-eye";
import { RotateCcw, Upload } from "lucide-react";
import { CoverImage } from "@/components/local";
import { toastError } from "@/app/toast";
import { resizeImageFile } from "@/util/image";
import { useMeta } from "@/stores/downloadMeta";
import { useSource } from "@/stores/downloadSource";

const COVER_MAX = 800;

/** Cover preview with Upload (resized to JPEG) and Reset (back to the source's own cover). */
export function CoverField() {
  const thumbSrc = useMeta((s) => s.thumbSrc);
  const patch = useMeta((s) => s.patch);
  const originalThumb = useSource((s) => s.originalThumb);
  const input = useRef<HTMLInputElement>(null);

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const { dataUrl, base64 } = await resizeImageFile(file, COVER_MAX);
      patch({ thumbSrc: dataUrl, thumbBase64: base64 });
    } catch (e) {
      toastError(e instanceof Error ? e.message : "Could not read that image");
    }
  };

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-48 flex-col gap-2 sm:max-w-none">
      <CoverImage src={thumbSrc} alt="Cover" className="w-full" />
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="hidden"
        aria-label="Cover image file"
        onChange={(e) => {
          void onFile(e.target.files?.[0]);
        }}
      />
      <div className="grid grid-cols-2 gap-2">
        <Button type="button" variant="secondary" size="sm" onClick={() => input.current?.click()}>
          <Upload aria-hidden /> Upload
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => {
            patch({ thumbSrc: originalThumb, thumbBase64: null });
            if (input.current) input.current.value = "";
          }}
        >
          <RotateCcw aria-hidden /> Reset
        </Button>
      </div>
    </div>
  );
}
