import { X } from "lucide-react";
import { Button } from "my-you-eye";

/** A row of the Sound card's lists: a tap picks it; `playing` shows bars that say it is heard. */
export function ListRow({ name, about, on, onPick, onRemove }: { name: string; about?: string; on: boolean; onPick: () => void; onRemove?: () => void }) {
  return (
    <li className="flex items-center gap-1">
      <button type="button" aria-pressed={on} onClick={onPick} className={`flex min-h-10 min-w-0 flex-1 cursor-pointer flex-col justify-center rounded-ui px-2.5 py-1 text-left hover:bg-fg/10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring ${on ? "bg-primary-soft" : ""}`}>
        <span className="w-full truncate text-sm">{name}</span>
        {about && <span className="w-full truncate text-xs text-muted">{about}</span>}
      </button>
      {onRemove && <Button type="button" variant="ghost-soft" shape="round" size="icon-sm" aria-label={`Remove ${name}`} onClick={onRemove}><X aria-hidden /></Button>}
    </li>
  );
}
