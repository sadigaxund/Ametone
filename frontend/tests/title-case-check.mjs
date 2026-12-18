// VIS-06: visible titles and labels that name something are in Title Case: the text of dialog, card, drawer and page
// titles and headings, and literal `title` and `label` props. Sentences (ending in . ? !), texts of more than six words
// and the allowed ones below are left alone. Usage: node frontend/tests/title-case-check.mjs
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "src");
// Short words that stay lower case inside a title.
const SMALL = new Set(["a", "an", "the", "and", "or", "nor", "but", "of", "to", "in", "on", "at", "for", "by", "with", "from", "as", "per", "vs", "via", "into", "off", "up"]);
// Texts that are not names (a word as it is written, a unit), checked by hand.
const ALLOWED = new Set(["dB", "ms", "kbps", "Hz", "×",
  // Rule operators read as part of a sentence ("Plays at least 5").
  "At least", "At most", "In the last", "Not in the last", "Doesn't contain",
  // Missing Metadata rows, worded like the server's "No album" and "No genre".
  "File not found"]);
const TITLE_TAGS = ["DialogTitle", "CardTitle", "DrawerTitle", "AlertDialogTitle", "h1", "h2", "h3", "h4"];
const PROPS = ["title", "label"];
// Elements whose title is a sentence: empty states and messages (VIS-06).
const SENTENCES = new Set(["EmptyState", "ErrorState", "Alert", "Banner", "Callout"]);
// Elements whose `label` is a name only screen readers hear (aria-label), not shown.
const UNSEEN = new Set(["SortableList", "TimeField", "Choice", "OptionSelect", "Progress", "BarButton"]);

function* files(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) { if (name !== "kit") yield* files(p); }
    else if (/\.tsx?$/.test(name)) yield p;
  }
}

/** The name of the element a prop at `i` belongs to: back to its `<`, skipping what is inside braces. */
function elementAt(src, i) {
  let depth = 0;
  for (let j = i; j >= 0; j--) {
    const c = src[j];
    if (c === "}") depth++;
    else if (c === "{") depth--;
    else if (depth === 0 && c === "<" && /[A-Za-z]/.test(src[j + 1] ?? "")) return src.slice(j + 1).match(/^[\w.]+/)[0];
  }
  return "";
}

/** The words that should start with a capital but do not. */
function offenders(text) {
  const words = text.split(/\s+/).filter(Boolean);
  const bad = [];
  words.forEach((w, i) => {
    const core = w.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, "");
    if (!core || /\d/.test(w) || ALLOWED.has(core)) return;
    if (i > 0 && SMALL.has(core.toLowerCase())) return;
    if (/^\p{Ll}/u.test(core)) bad.push(core);
  });
  return bad;
}

const checked = (text) => {
  const t = text.trim();
  // A text that starts with a number is a quantity ("15 min"), its unit lower case.
  if (!t || ALLOWED.has(t) || /^\d/.test(t) || /[.?!:]$/.test(t) || t.includes("{") || t.split(/\s+/).length > 6) return false;
  return /\p{L}/u.test(t);
};

const found = [];
let seen = 0;
for (const f of files(root)) {
  const src = readFileSync(f, "utf8");
  const at = (i) => `${relative(join(root, ".."), f)}:${src.slice(0, i).split("\n").length}`;
  for (const tag of TITLE_TAGS) {
    for (const m of src.matchAll(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, "g"))) {
      // The text beside icons: self-closing elements and comments go, anything else leaves the title unchecked.
      const text = m[1].replace(/<[A-Za-z][^<>]*\/>/g, " ").replace(/\{\/\*[\s\S]*?\*\/\}/g, " ").replace(/\s+/g, " ").trim();
      if (/[<{]/.test(text) || !checked(text)) continue;
      seen++;
      const bad = offenders(text);
      if (bad.length) found.push(`${at(m.index)}  <${tag}> "${text}" (${bad.join(", ")})`);
    }
  }
  for (const prop of PROPS) {
    for (const m of src.matchAll(new RegExp(`\\s${prop}="([^"]+)"`, "g"))) {
      const el = elementAt(src, m.index);
      if (!checked(m[1]) || SENTENCES.has(el) || (prop === "label" && UNSEEN.has(el))) continue;
      seen++;
      const bad = offenders(m[1]);
      if (bad.length) found.push(`${at(m.index)}  ${prop}="${m[1]}" (${bad.join(", ")})`);
    }
  }
}
// Options and menu entries written as objects: `{ label: "…" }` (tabs, segmented controls, menus).
for (const f of files(root)) {
  const src = readFileSync(f, "utf8");
  for (const m of src.matchAll(/[{,]\s*label:\s*"([^"]+)"/g)) {
    if (!checked(m[1])) continue;
    seen++;
    const bad = offenders(m[1]);
    if (bad.length) found.push(`${relative(join(root, ".."), f)}:${src.slice(0, m.index).split("\n").length}  label: "${m[1]}" (${bad.join(", ")})`);
  }
}
if (found.length) {
  console.log(found.join("\n"));
  console.log(`title-case-check: ${found.length} of ${seen} titles and labels are not in Title Case`);
  process.exit(1);
}
console.log(`title-case-check: ${seen} titles and labels, all in Title Case`);
