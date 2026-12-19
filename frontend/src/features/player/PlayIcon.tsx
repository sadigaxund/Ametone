import { Play } from "lucide-react";

/** The filled Play, moved right by 4 % of its size: a triangle's weight is left of its box's middle. */
export function PlayIcon() {
  return <Play aria-hidden className="translate-x-[4%] fill-current" />;
}
