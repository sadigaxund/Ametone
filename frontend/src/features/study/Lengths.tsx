import { Pencil } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "my-you-eye";
import { PlayerButton } from "@/features/player/PlayerFrame";
import { StepRow } from "./StepRow";

/** The pencil: how long focus and break are, and how many rounds. */
export function Lengths() {
  return (
    <Popover>
      <PopoverTrigger asChild><PlayerButton label="Change Lengths"><Pencil aria-hidden /></PlayerButton></PopoverTrigger>
      <PopoverContent side="top" align="start" className="w-72 max-w-[calc(100vw-2rem)]">
        <StepRow k="focus" label="Focus" show={(m) => `${m} min`} />
        <StepRow k="rest" label="Break" show={(m) => `${m} min`} />
        <StepRow k="rounds" label="Rounds" show={String} />
      </PopoverContent>
    </Popover>
  );
}
