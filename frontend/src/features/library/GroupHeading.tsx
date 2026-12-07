/** A sidebar group's small heading, with an optional button at its end (New Playlist). */
export function GroupHeading({ title, action }: { title: string; action?: React.ReactNode }) {
  return (
    // data-readable: the whole row gets the wallpaper's dark backing (Auto readability), not just the word.
    <div data-readable className="flex min-h-7 items-center justify-between gap-2 pl-3">
      <h2 className="m-0 text-xs font-medium uppercase tracking-wider text-muted">{title}</h2>
      {action}
    </div>
  );
}
