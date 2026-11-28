import { Moon } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger, Tooltip, Button } from "my-you-eye";
import { usePlayer, type SleepMode } from "@/stores/playerStore";
import { setSleep } from "./playback";

const OPTIONS: { label: string; mode: SleepMode }[] = [
  { label: "Off", mode: "off" },
  { label: "15 minutes", mode: 15 },
  { label: "30 minutes", mode: 30 },
  { label: "60 minutes", mode: 60 },
  { label: "End of track", mode: "eot" },
];

function describe(mode: SleepMode) {
  if (mode === "off") return "Sleep timer";
  return mode === "eot" ? "Sleep: end of track" : `Sleep in ${mode} min`;
}

export function SleepMenu() {
  const sleep = usePlayer((s) => s.sleep);
  const label = describe(sleep);
  return (
    <DropdownMenu>
      <Tooltip content={label}>
        <DropdownMenuTrigger asChild>
          <Button size="icon-sm" variant="ghost-soft" shape="round" pressedVariant="ghost-soft" pressed={sleep !== "off"} aria-label={label}>
            <Moon aria-hidden />
          </Button>
        </DropdownMenuTrigger>
      </Tooltip>
      <DropdownMenuContent align="end">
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
