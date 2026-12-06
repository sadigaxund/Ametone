// Typed filter rules (design: docs/offline-and-settings-design.md, "Listening fields"). A rule is the stored
// `{field, value}` plus an optional `op` and `unit`; a rule without `op` is the old "contains" and matches as before.
import type { LibraryItem, PlaylistFilter } from "@/api";
import { fmtTotal } from "./listMeta";

export type FieldKind = "text" | "number" | "duration" | "date" | "bool";
export type RuleOp = "contains" | "not" | "gte" | "lte" | "within" | "not_within" | "never";
export type RuleUnit = "d" | "w" | "m";

/** The Listening group of the sort and filter pickers (from Stats; `/library` items carry them). */
export const LISTENING_FIELDS: { value: string; label: string }[] = [
  { value: "play_count", label: "Plays" },
  { value: "listened", label: "Time Listened" },
  { value: "last_played", label: "Last Played" },
  { value: "skips", label: "Skips" },
  { value: "recent_plays", label: "Plays, Last 30 Days" },
];

const LABELS: Record<string, string> = {
  created_at: "Date Added",
  updated_at: "Last Changed",
  ...Object.fromEntries(LISTENING_FIELDS.map((f) => [f.value, f.label])),
};
export const ruleFieldLabel = (f: string): string => LABELS[f] ?? f.charAt(0).toUpperCase() + f.slice(1);

const KIND: Record<string, FieldKind> = {
  year: "number", duration: "duration", created_at: "date", updated_at: "date", favorite: "bool",
  play_count: "number", listened: "duration", last_played: "date", skips: "number", recent_plays: "number",
};
export const fieldKind = (field: string): FieldKind => KIND[field] ?? "text";

/** The comparisons a field offers, first one the default. */
export function opsFor(field: string): { value: RuleOp; label: string }[] {
  switch (fieldKind(field)) {
    case "number":
    case "duration": return [{ value: "gte", label: "At least" }, { value: "lte", label: "At most" }];
    case "date":
      return [
        { value: "within", label: "In the last" },
        { value: "not_within", label: "Not in the last" },
        ...(field === "last_played" ? [{ value: "never" as const, label: "Never" }] : []),
      ];
    case "bool": return [];
    default: return [{ value: "contains", label: "Contains" }, { value: "not", label: "Doesn't contain" }];
  }
}

export const UNITS: { value: RuleUnit; label: string }[] = [
  { value: "d", label: "Days" }, { value: "w", label: "Weeks" }, { value: "m", label: "Months" },
];
const UNIT_DAYS: Record<RuleUnit, number> = { d: 1, w: 7, m: 30 };

/** "1 h 30 min", "1h30m", "90 min", "1:30:00", "45:00" or a bare number of minutes, as seconds; null when unreadable. */
export function parseDuration(text: string): number | null {
  const t = text.trim().toLowerCase();
  if (!t) return null;
  if (/^\d+(:\d{1,2}){1,2}$/.test(t)) {
    return t.split(":").map(Number).reduce((acc, n) => acc * 60 + n, 0);
  }
  if (/^\d+(\.\d+)?$/.test(t)) return Math.round(Number(t) * 60);
  let total = 0;
  let found = false;
  for (const [, n, u] of t.matchAll(/(\d+(?:\.\d+)?)\s*(h|hr|hrs|hours?|m|min|mins|minutes?|s|sec|secs|seconds?)\b/g)) {
    found = true;
    total += Number(n) * (u!.startsWith("h") ? 3600 : u!.startsWith("m") ? 60 : 1);
  }
  return found ? Math.round(total) : null;
}

function numberOf(it: LibraryItem, field: string): number {
  switch (field) {
    case "year": return it.year != null && it.year !== "" ? Number(it.year) : NaN;
    case "duration": return it.duration ?? NaN;
    case "play_count": return it.play_count || 0;
    case "listened": return it.listened || 0;
    case "skips": return it.skips || 0;
    case "recent_plays": return it.recent_plays || 0;
    default: return NaN;
  }
}

function dateOf(it: LibraryItem, field: string): number | null {
  const v = field === "created_at" ? it.created_at : field === "updated_at" ? it.updated_at || it.created_at : field === "last_played" ? it.last_played : null;
  const ms = v ? Date.parse(v) : NaN;
  return Number.isFinite(ms) ? ms : null;
}

/** Whether a track passes one rule. `text` is the field's words (filter.ts `fieldText`), for the text kinds. */
export function matchRule(it: LibraryItem, f: PlaylistFilter, text: (it: LibraryItem, field: string) => string): boolean {
  const op = f.op;
  const kind = fieldKind(f.field);
  if (!op || kind === "text" || op === "contains" || op === "not") {
    if (kind === "bool" && op === undefined && (f.value === "yes" || f.value === "no")) return Boolean(it.favorite) === (f.value === "yes");
    const has = text(it, f.field).toLowerCase().includes(String(f.value).toLowerCase());
    return op === "not" ? !has : has;
  }
  if (kind === "number" || kind === "duration") {
    const n = numberOf(it, f.field);
    const want = Number(f.value);
    if (!Number.isFinite(n) || !Number.isFinite(want)) return false;
    return op === "lte" ? n <= want : n >= want;
  }
  if (kind === "date") {
    const at = dateOf(it, f.field);
    if (op === "never") return at === null;
    const cutoff = Date.now() - Number(f.value) * UNIT_DAYS[f.unit ?? "d"] * 86_400_000;
    // "Not in the last 3 months" includes never: a favourite never played has gone quiet too.
    return op === "within" ? at !== null && at >= cutoff : at === null || at < cutoff;
  }
  return true;
}

const UNIT_WORD: Record<RuleUnit, [string, string]> = { d: ["day", "days"], w: ["week", "weeks"], m: ["month", "months"] };

/** A rule in words, for its chip: "Plays ≥ 10", "Last Played in the last 4 weeks", "Genre doesn't contain Podcast". */
export function describeRule(f: PlaylistFilter): string {
  const label = ruleFieldLabel(f.field);
  const kind = fieldKind(f.field);
  if (kind === "bool" && (f.value === "yes" || f.value === "no")) return f.value === "yes" ? "Favorite" : "Not favorite";
  switch (f.op) {
    case "not": return `${label} doesn't contain ${f.value}`;
    case "gte":
    case "lte": {
      const v = kind === "duration" ? fmtTotal(Number(f.value)) : f.value;
      return `${label} ${f.op === "gte" ? "≥" : "≤"} ${v}`;
    }
    case "within":
    case "not_within": {
      const n = Number(f.value);
      const [one, many] = UNIT_WORD[f.unit ?? "d"];
      return `${label} ${f.op === "within" ? "in" : "not in"} the last ${n === 1 ? one : `${n} ${many}`}`;
    }
    case "never": return f.field === "last_played" ? "Never played" : `No ${label.toLowerCase()}`;
    default: return `${label}: ${f.value}`;
  }
}
