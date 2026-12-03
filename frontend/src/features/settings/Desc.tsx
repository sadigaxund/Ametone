/**
 * A Settings row description (rule D2, 2026-12-04): one short line, written to fit one line on a computer; on a
 * narrow screen it wraps, never cut. Longer explanations go behind the label's (i) (InfoLabel).
 */
export function Desc({ children }: { children: string }) {
  return <span className="block text-xs [overflow-wrap:anywhere]">{children}</span>;
}
