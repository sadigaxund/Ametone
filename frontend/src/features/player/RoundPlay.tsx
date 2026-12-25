import type { ComponentProps } from "react";
import { Pause } from "lucide-react";
import { Button } from "my-you-eye";
import { PlayIcon } from "./PlayIcon";

type Props = Omit<ComponentProps<typeof Button>, "variant" | "shape" | "size" | "children"> & { playing?: boolean };

/** The round Play / Pause of the player, Study, Import's preview and list headers. */
export function RoundPlay({ playing = false, ...rest }: Props) {
  return (
    <Button type="button" variant="secondary" shape="round" size="icon-lg" {...rest}>
      {playing ? <Pause aria-hidden className="fill-current" /> : <PlayIcon />}
    </Button>
  );
}
