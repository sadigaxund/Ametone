// Links shared to the installed web app (manifest.json `share_target`, `/?url=…&text=…&title=…`): the first web link in
// any field opens Import and is looked up there, as if pasted.
import { linkIn, takeLink } from "./takeLink";

export function takeSharedLink() {
  const q = new URLSearchParams(window.location.search);
  if (!q.has("url") && !q.has("text") && !q.has("title")) return;
  const link = ["url", "text", "title"].map((k) => linkIn(q.get(k) ?? "")).find(Boolean);
  // Drop the query either way, so a reload does not take the same share again.
  history.replaceState(null, "", window.location.pathname + (link ? "#/import" : window.location.hash));
  if (link) takeLink(link);
}
