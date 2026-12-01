/** A Settings row description: one line at 12 px, cut with an ellipsis when the column is too narrow (full text on hover). */
export function Desc({ children }: { children: string }) {
  return (
    <span className="block truncate text-xs" title={children}>
      {children}
    </span>
  );
}
