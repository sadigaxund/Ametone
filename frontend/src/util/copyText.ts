/** Copy text. A page on plain http:// (a home server by its address) has no clipboard API: the old way, through a
 *  selected field, still works there. Rejects when neither does. */
export async function copyText(text: string): Promise<void> {
  if (navigator.clipboard) return navigator.clipboard.writeText(text);
  const field = document.createElement("textarea");
  field.value = text;
  field.readOnly = true;
  field.style.position = "fixed";
  field.style.opacity = "0";
  // Beside the button pressed, so an open dialog's focus trap lets it take the focus.
  const at = document.activeElement as HTMLElement | null;
  (at?.parentElement ?? document.body).append(field);
  field.select();
  const ok = document.execCommand("copy");
  field.remove();
  at?.focus();
  if (!ok) throw new Error("copying is not allowed here");
}
