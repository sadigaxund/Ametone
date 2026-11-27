import { ArrowDown, ArrowUp, ArrowUpDown, Check } from "lucide-react";
import {
  Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger,
} from "my-you-eye";
import { useLibraryUi } from "@/stores/libraryUi";
import { PLAYLIST_ORDER } from "./filter";

interface Props {
  field: string;
  options: { value: string; label: string }[];
}

/**
 * One dropdown carrying field AND direction ("Last played ↓"). Picking the already-active option flips the
 * direction (a second click on the same row is the most direct gesture and needs no extra menu item).
 */
export function SortMenu({ field, options }: Props) {
  const ui = useLibraryUi();
  const locked = field === PLAYLIST_ORDER; // manual order has no direction
  const label = options.find((o) => o.value === field)?.label ?? "Sort";
  const Dir = ui.sortDir < 0 ? ArrowDown : ArrowUp;
  const dirName = ui.sortDir < 0 ? "descending" : "ascending";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="secondary" size="sm" className="min-w-0" aria-label={`Sort by ${label}${locked ? "" : `, ${dirName}`}`}>
          <ArrowUpDown aria-hidden className="shrink-0" />
          <span className="min-w-0 truncate">{label}</span>
          {!locked && <Dir aria-hidden className="shrink-0" />}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuLabel>Sort by (pick again to reverse)</DropdownMenuLabel>
        {options.map((o) => {
          const active = o.value === field;
          return (
            <DropdownMenuItem
              key={o.value}
              onSelect={() => {
                if (active && !locked) ui.patch({ sortDir: ui.sortDir < 0 ? 1 : -1 });
                else if (!active) ui.patch({ sortField: o.value });
              }}
            >
              {active ? <Check aria-hidden /> : <span aria-hidden className="size-4" />}
              <span className="min-w-0 flex-1 truncate">{o.label}</span>
              {active && !locked && <Dir aria-hidden className="text-muted" />}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
