import { Settings2 } from "lucide-react";
import { Button, Label, Popover, PopoverContent, PopoverTrigger } from "my-you-eye";
import { InfoLabel } from "@/features/settings/InfoLabel";
import { SeparatorField, useCanSetSeparator } from "./SeparatorField";

interface Props {
  /** Which side of the trigger the panel opens toward. */
  side?: "top" | "bottom";
}

/** "Advanced" popover holding the Tag Separator (the library's own: the same field as Settings › Library). */
export function AdvancedPopover({ side = "top" }: Props) {
  if (!useCanSetSeparator()) return null; // its one setting is the library's: an admin's (SET-45)
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button type="button" variant="ghost" size="sm" aria-label="Advanced options">
          <Settings2 aria-hidden /><span className="hidden sm:inline">Advanced</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent side={side} align="end" className="w-64 max-w-[calc(100vw-2rem)]">
        {/* The explanation in an (i) beside the name, not a paragraph under the field (owner 2026-12-10). */}
        <div className="flex flex-col gap-y-1.5">
          <InfoLabel info="Between the values of a field with several (Artist, Album, Genre, custom tags): typing it in a field adds a value, and files are written with it.">
            <Label htmlFor="advanced-tag-separator">Tag Separator</Label>
          </InfoLabel>
          <SeparatorField id="advanced-tag-separator" />
        </div>
      </PopoverContent>
    </Popover>
  );
}
