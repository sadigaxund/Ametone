import { Repeat, Repeat1, Shuffle } from "lucide-react";
import { Button, Tooltip } from "my-you-eye";
import { usePlayer } from "@/stores/playerStore";
import { cycleRepeat, setShuffle } from "./playback";

/** The player's on/off look (mock P1): accent icon plus a small dot under it while on; outline-muted when off. */
function OnDot({ on }: { on: boolean }) {
  return on ? <span aria-hidden className="absolute bottom-0.5 left-1/2 size-1 -translate-x-1/2 rounded-full bg-primary" /> : null;
}

export function ShuffleButton() {
  const on = usePlayer((s) => s.shuffle);
  const label = on ? "Shuffle on" : "Shuffle off";
  return (
    <Tooltip content={label}>
      <Button size="icon-sm" variant="ghost-soft" shape="round" className="relative" aria-pressed={on} aria-label="Shuffle" onClick={() => setShuffle(!on)}>
        <Shuffle aria-hidden className={on ? "text-primary" : undefined} />
        <OnDot on={on} />
      </Button>
    </Tooltip>
  );
}

const REPEAT_LABEL = { off: "Repeat off", all: "Repeat the list", one: "Repeat this track" } as const;

export function RepeatButton() {
  const mode = usePlayer((s) => s.repeat);
  const on = mode !== "off";
  const Icon = mode === "one" ? Repeat1 : Repeat;
  return (
    <Tooltip content={REPEAT_LABEL[mode]}>
      <Button size="icon-sm" variant="ghost-soft" shape="round" className="relative" aria-pressed={on} aria-label={`Repeat: ${REPEAT_LABEL[mode]}`} onClick={cycleRepeat}>
        <Icon aria-hidden className={on ? "text-primary" : undefined} />
        <OnDot on={on} />
      </Button>
    </Tooltip>
  );
}
