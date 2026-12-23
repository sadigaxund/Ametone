import { X } from "lucide-react";
import { Badge, Button } from "my-you-eye";
import { useListUi } from "@/stores/libraryUi";
import { describeRule } from "./rules";

/** Active rule chips (in words) on the left; "Clear all" and the count right-aligned. No chips: no row, the count is only read out;
 *  `quiet` too: the search field shows it. */
export function FilterChips({ count, quiet = false, phone = false, missing = false }: { count: string | null; quiet?: boolean; phone?: boolean; missing?: boolean }) {
  const ui = useListUi();
  const notOnServer = phone && ui.notOnServer;
  const missingOnly = missing && ui.missingOnly;
  if (!ui.filters.length && !ui.offlineOnly && !notOnServer && !missingOnly) return <span className="sr-only" aria-live="polite">{count}</span>;
  const remove = (i: number) => ui.patchList({ filters: ui.filters.filter((_, j) => j !== i) });
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      <ul data-chips className="m-0 flex min-w-0 flex-1 list-none flex-wrap items-center gap-2 p-0">
        {ui.filters.map((f, i) => (
          <li key={`${f.field}:${f.value}:${i}`} className="flex min-w-0 max-w-full">
            <Badge variant="neutral" tone="soft" className="min-w-0 max-w-full gap-1 pr-1">
              <span className="min-w-0 truncate" title={describeRule(f)}>{describeRule(f)}</span>
              <Button
                type="button" variant="ghost" size="icon-xs" className="size-4 min-h-0 shrink-0 p-0"
                aria-label={`Remove the filter ${describeRule(f)}`} onClick={() => remove(i)}
              >
                <X aria-hidden className="size-3" />
              </Button>
            </Badge>
          </li>
        ))}
        {notOnServer && (
          <li className="flex min-w-0 max-w-full">
            <Badge variant="neutral" tone="soft" className="min-w-0 max-w-full gap-1 pr-1">
              <span className="min-w-0 truncate">Not on the server</span>
              <Button
                type="button" variant="ghost" size="icon-xs" className="size-4 min-h-0 shrink-0 p-0"
                aria-label="Remove the not on the server filter" onClick={() => ui.patchList({ notOnServer: false })}
              >
                <X aria-hidden className="size-3" />
              </Button>
            </Badge>
          </li>
        )}
        {ui.offlineOnly && (
          <li className="flex min-w-0 max-w-full">
            <Badge variant="neutral" tone="soft" className="min-w-0 max-w-full gap-1 pr-1">
              <span className="min-w-0 truncate">Kept offline</span>
              <Button
                type="button" variant="ghost" size="icon-xs" className="size-4 min-h-0 shrink-0 p-0"
                aria-label="Remove the kept offline filter" onClick={() => ui.patchList({ offlineOnly: false })}
              >
                <X aria-hidden className="size-3" />
              </Button>
            </Badge>
          </li>
        )}
        {missingOnly && (
          <li className="flex min-w-0 max-w-full">
            <Badge variant="neutral" tone="soft" className="min-w-0 max-w-full gap-1 pr-1">
              <span className="min-w-0 truncate">Missing files</span>
              <Button
                type="button" variant="ghost" size="icon-xs" className="size-4 min-h-0 shrink-0 p-0"
                aria-label="Remove the missing files filter" onClick={() => ui.patchList({ missingOnly: false })}
              >
                <X aria-hidden className="size-3" />
              </Button>
            </Badge>
          </li>
        )}
      </ul>
      <div className="ml-auto flex shrink-0 items-center gap-2">
        {(ui.filters.length > 0 || ui.offlineOnly || notOnServer || missingOnly) && (
          <Button type="button" variant="ghost" size="sm" onClick={() => ui.patchList({ filters: [], offlineOnly: false, notOnServer: false, missingOnly: false })}>Clear all</Button>
        )}
        {count !== null && <span className={quiet ? "sr-only" : "text-xs text-muted"} aria-live="polite">{count}</span>}
      </div>
    </div>
  );
}
