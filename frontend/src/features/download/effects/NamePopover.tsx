import { keepTooltipShut } from "@/app/keepTooltipShut";
import { useState, type ReactNode } from "react";
import { Button, Input, Popover, PopoverContent, PopoverTrigger, Tooltip } from "my-you-eye";

interface Props {
  /** Popover heading, e.g. "Save as Profile". */
  title: string;
  /** One muted line under the heading. */
  note?: string;
  /** Accessible name of the field. */
  fieldLabel: string;
  /** The button that opens it (rendered asChild). */
  children: ReactNode;
  align?: "start" | "end";
  /** Hover text for the trigger. */
  tooltip?: string;
  /** Returns an error to show, or nothing when saved (the popover then closes). */
  onSave: (name: string) => Promise<string | undefined> | string | undefined;
}

/** A small "name it and save" popover: heading, Name field, Cancel and Save. Enter saves. */
export function NamePopover({ title, note, fieldLabel, children, align = "end", tooltip, onSave }: Props) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const save = async () => {
    const n = name.trim().replace(/\s+/g, " ");
    if (!n) return setError("Type a name");
    setBusy(true);
    const err = await onSave(n);
    setBusy(false);
    if (err) setError(err);
    else setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={(o) => { setOpen(o); if (o) { setName(""); setError(undefined); } }}>
      {tooltip ? (
        <Tooltip content={tooltip}>
          <PopoverTrigger asChild>{children}</PopoverTrigger>
        </Tooltip>
      ) : (
        <PopoverTrigger asChild>{children}</PopoverTrigger>
      )}
      <PopoverContent onCloseAutoFocus={keepTooltipShut} align={align} className="w-72 max-w-[calc(100vw-2rem)]">
        <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); void save(); }}>
          <div className="flex flex-col gap-0.5">
            <span className="text-sm font-semibold">{title}</span>
            {note && <span className="text-xs text-muted">{note}</span>}
          </div>
          <Input
            autoFocus autoComplete="off" label="Name" aria-label={fieldLabel} invalid={!!error} value={name}
            onChange={(e) => { setName(e.target.value); setError(undefined); }}
          />
          {error && <p className="m-0 text-xs text-danger" role="alert">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" size="sm" loading={busy}>Save</Button>
          </div>
        </form>
      </PopoverContent>
    </Popover>
  );
}
