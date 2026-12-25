import { Settings2 } from "lucide-react";
import { Button, Label, Popover, PopoverContent, PopoverTrigger } from "my-you-eye";
import { InfoLabel } from "@/features/settings/InfoLabel";
import { DeleteAfterSwitch } from "@/features/download/phone/DeleteAfterSwitch";
import { SeparatorField, useCanSetSeparator } from "./SeparatorField";

interface Props {
  /** Which side of the trigger the panel opens toward. */
  side?: "top" | "bottom";
  /** A file from this device is open: the switch that deletes the original after Save. */
  deleteAfter?: boolean;
  /** False: without the library's Tag Separator. */
  separator?: boolean;
}

/** "Advanced": the Tag Separator (the library's own, the same field as Settings › Library) and Delete After Import. */
export function AdvancedPopover({ side = "top", deleteAfter = false, separator = true }: Props) {
  const canSeparate = useCanSetSeparator() && separator; // the library's setting: an admin's (SET-45)
  if (!canSeparate && !deleteAfter) return null;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button type="button" variant="ghost" size="sm" aria-label="Advanced options">
          <Settings2 aria-hidden /><span className="hidden sm:inline">Advanced</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent side={side} align="end" className="w-64 max-w-[calc(100vw-2rem)]">
        {/* The explanation in an (i) beside the name, not a paragraph under the field. */}
        {canSeparate && <div className="flex flex-col gap-y-1.5">
          <InfoLabel info="When a field has several values, for example two artists, they are saved in the file with this sign between them.">
            <Label htmlFor="advanced-tag-separator">Tag Separator</Label>
          </InfoLabel>
          <SeparatorField id="advanced-tag-separator" />
        </div>}
        {deleteAfter && <DeleteAfterSwitch className={`justify-between ${canSeparate ? "mt-4" : ""}`} />}
      </PopoverContent>
    </Popover>
  );
}
