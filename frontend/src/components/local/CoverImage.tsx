// Local stand-in until my-you-eye ships MediaRow/MediaCard (shared cover thumb). Upstream: sadigaxund/my-you-eye#58, sadigaxund/my-you-eye#59
import { useState, type ReactNode } from "react";
import { Music } from "lucide-react";
import { Image, cn } from "my-you-eye";

export interface CoverImageProps {
  src?: string | null;
  /** Empty by default: the cover is decorative next to its title. */
  alt?: string;
  shape?: "square" | "circle";
  fallback?: ReactNode;
  className?: string;
}

/** Square image that swaps to a fallback tile when missing or when loading fails. */
export function CoverImage({ src, alt = "", shape = "square", fallback, className }: CoverImageProps) {
  const [failed, setFailed] = useState<string | null>(null);
  const radius = shape === "circle" ? "full" : "sm";
  if (!src || failed === src) {
    return (
      <span
        aria-hidden
        className={cn(
          "inline-flex aspect-square shrink-0 items-center justify-center bg-secondary text-muted",
          shape === "circle" ? "rounded-full" : "rounded-ui-sm",
          className,
        )}
      >
        {fallback ?? <Music className="size-1/3" />}
      </span>
    );
  }
  return (
    <Image
      src={src}
      alt={alt}
      loading="lazy"
      aspect="square"
      radius={radius}
      onError={() => setFailed(src)}
      className={cn("shrink-0", className)}
    />
  );
}
