import { Cast, X } from "lucide-react";
import { Button, Tooltip } from "my-you-eye";
import { useControlling } from "./controlState";
import { endControl } from "./controlling";

/** "Controlling Fire TV" with an × that disconnects. Nothing while no device is controlled. */
export function ControlLine({ className = "" }: { className?: string }) {
  const device = useControlling((s) => s.device);
  if (!device) return null;
  return (
    <span className={`flex min-w-0 items-center gap-1.5 text-xs font-semibold text-primary ${className}`}>
      <Cast aria-hidden className="size-3.5 shrink-0" />
      <span className="truncate">Controlling {device.name}</span>
      <Tooltip content="Disconnect">
        <button
          type="button" aria-label="Disconnect" onClick={() => endControl()}
          className="relative grid size-4 shrink-0 cursor-pointer place-items-center rounded-full after:absolute after:-inset-3 after:content-[''] hover:bg-primary-soft focus-visible:outline-2 focus-visible:outline-ring"
        >
          <X aria-hidden className="size-3.5" strokeWidth={2.5} />
        </button>
      </Tooltip>
    </span>
  );
}

/** The phone's small player: the word, as there is no room for the device's name. */
export function DisconnectButton() {
  const device = useControlling((s) => s.device);
  if (!device) return null;
  return (
    <Button type="button" variant="secondary" size="sm" data-no-swipe className="relative shrink-0" aria-label={`Disconnect from ${device.name}`} onClick={() => endControl()}>
      <Cast aria-hidden className="text-primary" />
      Disconnect
    </Button>
  );
}
