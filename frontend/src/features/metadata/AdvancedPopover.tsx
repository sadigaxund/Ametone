import { Settings2 } from "lucide-react";
import { Button, FormField, Popover, PopoverContent, PopoverTrigger } from "my-you-eye";
import { SeparatorField } from "./SeparatorField";

interface Props {
  /** Which side of the trigger the panel opens toward. */
  side?: "top" | "bottom";
}

/** "Advanced" popover holding the Tag Separator (the library's own: the same field as Settings › Library). */
export function AdvancedPopover({ side = "top" }: Props) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button type="button" variant="ghost" size="sm" aria-label="Advanced options">
          <Settings2 aria-hidden /> <span className="hidden sm:inline">Advanced</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent side={side} align="end" className="w-64 max-w-[calc(100vw-2rem)]">
        <FormField label="Tag Separator" hint="Between the values of a field with several (Artist, Album, Genre, custom tags): typing it in a field adds a value, and files are written with it.">
          <SeparatorField />
        </FormField>
      </PopoverContent>
    </Popover>
  );
}
