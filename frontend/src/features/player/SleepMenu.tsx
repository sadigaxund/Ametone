import { Check, Moon } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, Tooltip } from "my-you-eye";
import { ToggleButton } from "@/components/local";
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
          <ToggleButton size="icon-sm" data-transport pressedVariant="ghost" pressed={sleep !== "off"} aria-label={label}>
            <Moon aria-hidden />
          </ToggleButton>
        </DropdownMenuTrigger>
      </Tooltip>
      <DropdownMenuContent align="end">
        {OPTIONS.map(({ label: text, mode }) => (
          <DropdownMenuItem key={text} onSelect={() => setSleep(mode)}>
            <span className="inline-flex size-4 items-center justify-center">
              {sleep === mode && <Check aria-hidden className="size-4" />}
            </span>
            {text}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
