import { ArrowDownWideNarrow, ArrowUpNarrowWide, ChevronDown } from "lucide-react";
import { Badge, Button, FormField, SegmentedControl, Tooltip } from "my-you-eye";
import type { LibraryItem, PlaylistFilter, PlaylistSort } from "@/api";
import { GroupedPicker } from "@/components/local/GroupedPicker";
import { fieldGroups, fieldLabel, SORT_OPTIONS } from "./filter";
import { RuleEditor } from "./RuleEditor";
import { describeRule } from "./rules";

export interface Preset {
  name: string;
  filters: PlaylistFilter[];
  sort: PlaylistSort;
}

/** Starting points (design "Listening fields"): one tap fills the rules, the sort and the limit. */
export const PRESETS: Preset[] = [
  { name: "Most Played", filters: [{ field: "play_count", op: "gte", value: "5" }], sort: { field: "listened", dir: "desc", limit: 25 } },
  { name: "On Repeat", filters: [{ field: "recent_plays", op: "gte", value: "3" }], sort: { field: "recent_plays", dir: "desc", limit: 25 } },
  { name: "Recently Played", filters: [{ field: "last_played", op: "within", value: "2", unit: "w" }], sort: { field: "last_played", dir: "desc", limit: 50 } },
  {
    name: "Forgotten Favorites",
    filters: [{ field: "favorite", value: "yes" }, { field: "last_played", op: "not_within", value: "3", unit: "m" }],
    sort: { field: "play_count", dir: "desc" },
  },
  { name: "Never Played", filters: [{ field: "last_played", op: "never", value: "" }], sort: { field: "created_at", dir: "desc" } },
  { name: "Often Skipped", filters: [{ field: "skips", op: "gte", value: "3" }], sort: { field: "skips", dir: "desc" } },
];

const LIMITS = [
  { value: "0", label: "All" }, { value: "10", label: "10" }, { value: "25", label: "25" }, { value: "50", label: "50" }, { value: "100", label: "100" },
] as const;

interface Props {
  items: LibraryItem[];
  filters: PlaylistFilter[];
  onFilters: (f: PlaylistFilter[]) => void;
  sort: PlaylistSort;
  onSort: (s: PlaylistSort) => void;
  onPreset: (p: Preset) => void;
}

/** The dynamic half of the playlist form: starting points, the rules (all must match), Sort by and Limit. */
export function DynamicRules({ items, filters, onFilters, sort, onSort, onPreset }: Props) {
  const field = sort.field ?? "created_at";
  const desc = sort.dir !== "asc";
  const Dir = desc ? ArrowDownWideNarrow : ArrowUpNarrowWide;
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex min-w-0 flex-wrap gap-1.5" role="group" aria-label="Starting points">
        {PRESETS.map((p) => (
          <Button key={p.name} type="button" variant="secondary" size="sm" onClick={() => onPreset(p)}>{p.name}</Button>
        ))}
      </div>
      <RuleEditor items={items} onAdd={(f) => onFilters([...filters, f])} />
      {filters.length > 0 && (
        <ul className="m-0 flex min-w-0 list-none flex-wrap gap-2 p-0" aria-label="Rules, all must match">
          {filters.map((f, i) => (
            <li key={`${f.field}:${f.op}:${f.value}:${i}`} className="min-w-0">
              <Badge variant="neutral" tone="soft" removeLabel={`Remove the rule ${describeRule(f)}`} onRemove={() => onFilters(filters.filter((_, j) => j !== i))}>
                {describeRule(f)}
              </Badge>
            </li>
          ))}
        </ul>
      )}
      <div className="flex min-w-0 flex-col gap-3">
        <FormField label="Sort by">
          <div className="flex min-w-0 gap-2">
            <GroupedPicker groups={fieldGroups(SORT_OPTIONS, items, true)} value={field} onValueChange={(f) => onSort({ ...sort, field: f })} searchPlaceholder="Find a field…" searchLabel="Sort by">
              <Button type="button" variant="secondary" size="sm" className="min-w-0 flex-1 justify-between" aria-label={`Sort by ${fieldLabel(field)}`}>
                <span className="min-w-0 truncate">{fieldLabel(field)}</span>
                <ChevronDown aria-hidden />
              </Button>
            </GroupedPicker>
            <Tooltip content={desc ? "Highest or newest first" : "Lowest or oldest first"}>
              <Button type="button" variant="secondary" size="sm" aria-label={desc ? "Order: highest first" : "Order: lowest first"} onClick={() => onSort({ ...sort, field, dir: desc ? "asc" : "desc" })}>
                <Dir aria-hidden />
              </Button>
            </Tooltip>
          </div>
        </FormField>
        <FormField label="Limit">
          <SegmentedControl size="sm" fullWidth aria-label="Limit" options={[...LIMITS]} value={String(sort.limit ?? 0) as (typeof LIMITS)[number]["value"]}
            onValueChange={(v) => onSort({ ...sort, field, limit: Number(v) || undefined })} />
        </FormField>
      </div>
    </div>
  );
}
