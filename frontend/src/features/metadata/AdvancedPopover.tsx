import { Settings2 } from "lucide-react";
import { Button, FormField, Input, Popover, PopoverContent, PopoverTrigger } from "my-you-eye";
import { useMeta } from "@/stores/downloadMeta";

interface Props {
  /** Which side of the trigger the panel opens toward. */
  side?: "top" | "bottom";
}

/** "Advanced" popover holding the tag separator (global: Download save and the library editor both read it). */
export function AdvancedPopover({ side = "top" }: Props) {
  const delimiter = useMeta((s) => s.delimiter);
  const patch = useMeta((s) => s.patch);
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button type="button" variant="ghost" size="sm" aria-label="Advanced options">
          <Settings2 aria-hidden /> <span className="hidden sm:inline">Advanced</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent side={side} align="end" className="w-64 max-w-[calc(100vw-2rem)]">
        <FormField label="Tag Separator" hint="Between the values of a field with several (Artist, Album, Genre, custom tags): typing it in a field adds a value, and files are written with it.">
          <Input size="sm" maxLength={5} autoComplete="off" value={delimiter} onChange={(e) => patch({ delimiter: e.target.value })} />
        </FormField>
      </PopoverContent>
    </Popover>
  );
}
