/** A sidebar row's insets (MediaRow: a 1 px border, then 6 px before its picture and 4 px after its ⋮), so a heading's
 *  word starts where the pictures start and its button centres over the rows' ⋮. */
export const ROW_INSET = "ps-[calc(0.375rem+1px)] pe-[calc(0.25rem+1px)]";

/** The line an empty group shows, starting where the pictures start. */
export const EMPTY_LINE = `flex min-w-0 items-center gap-2 py-2 text-xs text-muted ${ROW_INSET}`;

/** A sidebar group's small heading, with an optional button at its end (New Playlist). */
export function GroupHeading({ title, action }: { title: string; action?: React.ReactNode }) {
  return (
    // data-readable: the whole row gets the wallpaper's dark backing (Auto readability), not just the word.
    <div data-readable className={`flex min-h-7 items-center justify-between gap-2 ${ROW_INSET}`}>
      <h2 className="m-0 text-xs font-medium uppercase tracking-wider text-muted">{title}</h2>
      {action}
    </div>
  );
}
