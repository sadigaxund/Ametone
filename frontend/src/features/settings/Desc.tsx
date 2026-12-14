/** A Settings row's description: one short line that wraps on a narrow screen. Longer text goes behind the (i). */
export function Desc({ children }: { children: string }) {
  return <span className="block text-xs [overflow-wrap:anywhere]">{children}</span>;
}
