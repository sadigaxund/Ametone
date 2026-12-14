// Every toast text is one sentence of at most 90 characters (docs/spec TST-01, docs/plan.md 32): written for the
// narrowest phone, three lines of about 30 characters, and with no semicolon (VIS-24). Scans frontend/src for toastInfo / toastError / toastFail calls.
// A text must be a string or template literal (`${...}` counts as 4 characters, a number); anything else (a variable,
// an error's message) fails, unless the line or the line above carries `// toast-passthrough: <why>`.
// Usage: node frontend/tests/toast-length-check.mjs   (no browser)
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const MAX = 90;
const root = join(dirname(fileURLToPath(import.meta.url)), "..", "src");
const CALL = /\b(toastInfo|toastError|toastFail)\(/g;

function* files(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) yield* files(p);
    else if (/\.(ts|tsx)$/.test(name)) yield p;
  }
}

/** The text between the call's parentheses, and where it ends. */
function args(src, open) {
  let depth = 0, i = open;
  for (; i < src.length; i++) {
    const c = src[i];
    if (c === '"' || c === "'" || c === "`") i = skipString(src, i);
    else if (c === "(") depth++;
    else if (c === ")" && --depth === 0) break;
  }
  return src.slice(open + 1, i);
}

function skipString(src, i) {
  const q = src[i];
  for (i++; i < src.length; i++) {
    if (src[i] === "\\") i++;
    else if (q === "`" && src[i] === "$" && src[i + 1] === "{") {
      let d = 0;
      for (i++; i < src.length; i++) {
        if (src[i] === "{") d++;
        else if (src[i] === "}" && --d === 0) break;
        else if (['"', "'", "`"].includes(src[i])) i = skipString(src, i);
      }
    } else if (src[i] === q) return i;
  }
  return i;
}

/** Split off the first argument (top level, up to a comma). */
function firstArg(text) {
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"' || c === "'" || c === "`") i = skipString(text, i);
    else if ("([{".includes(c)) depth++;
    else if (")]}".includes(c)) depth--;
    else if (c === "," && depth === 0) return text.slice(0, i);
  }
  return text;
}

/** Literals in the text, the length of each, and what is left once they are taken out. */
function literals(text) {
  const out = [];
  let rest = "";
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"' || c === "'" || c === "`") {
      const end = skipString(text, i);
      let body = text.slice(i + 1, end);
      if (c === "`") body = body.replace(/\$\{(?:[^{}]|\{[^{}]*\})*\}/g, "1234");
      out.push(body.replace(/\\(.)/g, "$1"));
      i = end;
    } else rest += c;
  }
  return { out, rest };
}

/** A conditional's test is not text: drop everything before its top-level `?`. */
function branches(text) {
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"' || c === "'" || c === "`") i = skipString(text, i);
    else if ("([{".includes(c)) depth++;
    else if (")]}".includes(c)) depth--;
    else if (c === "?" && depth === 0 && text[i + 1] !== "." && text[i + 1] !== "?") return text.slice(i + 1);
  }
  return text;
}

const bad = [];
let count = 0;
for (const file of files(root)) {
  const src = readFileSync(file, "utf8");
  const lines = src.split("\n");
  for (const m of src.matchAll(CALL)) {
    const before = src.slice(0, m.index);
    const line = before.split("\n").length;
    const text = lines[line - 1];
    if (/^\s*(export\s+)?(async\s+)?function\s/.test(text) || /^\s*import\s/.test(text)) continue; // the definition
    count++;
    const marked = /toast-passthrough:/.test(text) || /toast-passthrough:/.test(lines[line - 2] ?? "");
    const arg = branches(firstArg(args(src, m.index + m[0].length - 1)));
    const { out, rest } = literals(arg);
    const where = `${relative(root, file)}:${line}`;
    if (marked) continue;
    if (out.length === 0 || rest.replace(/[\s:()]/g, "") !== "") {
      bad.push(`${where}  not a literal text (use our own sentence, or mark it // toast-passthrough: <why>)`);
      continue;
    }
    for (const t of out) {
      if (t.length > MAX) bad.push(`${where}  ${t.length} characters (max ${MAX}): ${t}`);
      if (t.includes(";")) bad.push(`${where}  semicolon (VIS-24): ${t}`);
    }
  }
}

if (bad.length) {
  console.error(`toast-length-check: ${bad.length} problem(s)\n${bad.join("\n")}`);
  process.exit(1);
}
console.log(`toast-length-check: ${count} toast calls, all literal, at most ${MAX} characters, no semicolon`);
