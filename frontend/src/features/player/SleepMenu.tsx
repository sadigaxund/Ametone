import { keepTooltipShut } from "@/app/keepTooltipShut";
import { useEffect, useState } from "react";
import { Moon } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger, ProgressRing, Tooltip, Button } from "my-you-eye";
import { usePlayer, usePlayerTime, type SleepMode } from "@/stores/playerStore";
import { setSleep } from "./playback";

const OPTIONS: { label: string; mode: SleepMode }[] = [
  { label: "Off", mode: "off" },
  { label: "15 minutes", mode: 15 },
  { label: "30 minutes", mode: 30 },
  { label: "60 minutes", mode: 60 },
  { label: "End of Track", mode: "eot" },
];

function describe(mode: SleepMode) {
  if (mode === "off") return "Sleep timer";
  return mode === "eot" ? "Sleep: end of track" : `Sleep in ${mode} min`;
}

/** What is left before playback stops, 0-100: a timed sleep by the clock, "end of track" by the track position. */
function useRemaining(): number | null {
  const sleep = usePlayer((s) => s.sleep);
  const endsAt = usePlayer((s) => s.sleepEndsAt);
  const eot = usePlayerTime((t) => (sleep === "eot" && t.duration ? 100 * (1 - t.currentTime / t.duration) : null));
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!endsAt) return;
    const t = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(t);
  }, [endsAt]);
  if (sleep === "eot") return eot;
  if (typeof sleep === "number" && endsAt) return Math.max(0, Math.min(100, (100 * (endsAt - now)) / (sleep * 60000)));
  return null;
}

function minutesLeft(endsAt: number | null): string {
  return endsAt ? ` (${Math.max(1, Math.ceil((endsAt - Date.now()) / 60000))} min left)` : "";
}

/**
 * Sleep timer. On/off rule of the player (shared with the heart): outline icon when off, filled accent icon when on,
 * no ring of the "pressed" kind. While a timer runs, a thin ring around the button empties as time runs out; it is
 * placed over the button (no layout space), so nothing in the row moves. The exact time is in the tooltip.
 */
export function SleepMenu() {
  const sleep = usePlayer((s) => s.sleep);
  const endsAt = usePlayer((s) => s.sleepEndsAt);
  const remaining = useRemaining();
  const on = sleep !== "off";
  const label = describe(sleep) + (typeof sleep === "number" ? minutesLeft(endsAt) : "");
  const trigger = (
    <DropdownMenuTrigger asChild>
      <Button size="icon-sm" variant="ghost-soft" shape="round" aria-pressed={on} aria-label={label}>
        <Moon aria-hidden className={on ? "fill-current text-primary" : undefined} />
      </Button>
    </DropdownMenuTrigger>
  );
  return (
    <DropdownMenu>
      <Tooltip content={label}>
        {remaining == null ? trigger : <ProgressRing value={remaining} thickness="thin">{trigger}</ProgressRing>}
      </Tooltip>
      <DropdownMenuContent onCloseAutoFocus={keepTooltipShut} align="end">
        <DropdownMenuRadioGroup value={OPTIONS.find((o) => o.mode === sleep)?.label ?? ""}>
          {OPTIONS.map(({ label: text, mode }) => (
            <DropdownMenuRadioItem key={text} value={text} onSelect={() => setSleep(mode)}>
              {text}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
