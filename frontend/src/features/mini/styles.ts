/** Gives the window this page's styles, theme and colours, and keeps them the same; its own ground stays clear. */
export function sameLook(win: Window): () => void {
  const doc = win.document, from = document.documentElement, to = doc.documentElement;
  doc.title = "Ametone";
  const sheets = () => {
    doc.head.querySelectorAll("style, link").forEach((n) => n.remove());
    for (const n of document.head.querySelectorAll<HTMLElement>("style, link[rel=stylesheet]")) {
      const c = doc.importNode(n, true);
      if (n instanceof HTMLLinkElement) (c as HTMLLinkElement).href = n.href;
      doc.head.append(c);
    }
  };
  const look = () => {
    for (const a of [...to.attributes]) if (!from.hasAttribute(a.name)) to.removeAttribute(a.name);
    for (const a of from.attributes) to.setAttribute(a.name, a.value);
    to.dataset.miniWindow = "";
  };
  sheets();
  look();
  const attrs = new MutationObserver(look), head = new MutationObserver(sheets);
  attrs.observe(from, { attributes: true });
  head.observe(document.head, { childList: true });
  return () => { attrs.disconnect(); head.disconnect(); };
}
