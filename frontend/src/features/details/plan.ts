// What each found detail does to a song: the rows of the window, their words, and the song's new details.
import type { Answer, CoverSize, DetailChoice, DetailsFound, FillMode, LibraryItem, LibraryPatch, SongChoices } from "@/api";
import { albumsOf } from "@/features/library/edit/draft";
import { tokensOf } from "@/features/metadata/tags";

/** A song's own details, as the rows compare them. */
export interface Mine {
  title: string;
  subtitle: string;
  artists: string[];
  albums: string[];
  genres: string[];
  year: string;
  tags: { key: string; values: string[] }[];
  /** The picture's size; null: none, or not known. */
  cover: CoverSize;
}

export interface DetailRow {
  /** The detail as the sources call it. */
  field: string;
  /** What it is called here (a tag may have your own name). */
  name: string;
  tag: boolean;
  answers: Answer[];
  /** The answer shown. */
  at: number;
  mine: string[];
  /** It holds several values, so new ones can be added. */
  list: boolean;
  same: boolean;
  on: boolean;
  does: "" | "Fills" | "Adds to" | "Replaces";
}

const CORE = ["Cover", "Title", "Subtitle", "Artist", "Album", "Year", "Genre"] as const;
const LISTS = new Set(["Artist", "Album", "Genre"]);
/** Other names of a tag, so that yours is used when your library has one. */
const ALIASES: Record<string, string[]> = {
  Composer: ["Composers"], Label: ["Record Label", "Labels", "Publisher"], "Key Signature": ["Key", "Tonality"],
  Composed: ["Year Composed", "Date Composed", "Composition Year"], Instrument: ["Instruments", "Instrumentation"],
};

export const plainly = (s: string) => s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
export const listOf = (v: string | string[]) => (Array.isArray(v) ? v : v ? [v] : []);
export const sizeText = (s: CoverSize | undefined) => (s ? `${s[0]} × ${s[1]}` : "");

/** The tag names used in the library, the most used spelling first. */
export function tagKeys(items: readonly Pick<LibraryItem, "custom_fields">[]): string[] {
  const n = new Map<string, number>();
  for (const it of items) for (const k of Object.keys(it.custom_fields ?? {})) n.set(k, (n.get(k) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1]).map(([k]) => k);
}

/** What a found tag is called here: as chosen before, else your library's own spelling, else the source's. */
export function tagName(field: string, names: Record<string, string>, keys: readonly string[]): string {
  if (names[field]) return names[field];
  for (const n of [field, ...(ALIASES[field] ?? [])]) {
    const mine = keys.find((k) => k.toLowerCase() === n.toLowerCase());
    if (mine) return mine;
  }
  return field;
}

const mineOf = (m: Mine, field: string, name: string): string[] => {
  switch (field) {
    case "Cover": return m.cover ? [sizeText(m.cover)] : [];
    case "Title": return listOf(m.title.trim());
    case "Subtitle": return listOf(m.subtitle.trim());
    case "Artist": return m.artists;
    case "Album": return m.albums;
    case "Year": return listOf(m.year.trim());
    case "Genre": return m.genres;
    default: return m.tags.find((t) => t.key.trim().toLowerCase() === name.toLowerCase())?.values ?? [];
  }
};

/** Is every value of `v` there already? `whole`: and nothing else. */
const holds = (mine: string[], v: string[], whole: boolean) => {
  const have = new Set(mine.map(plainly));
  return v.length > 0 && v.every((x) => have.has(plainly(x))) && (!whole || mine.length === v.length);
};

/** The window's rows: the card's seven always, then the tags a source knows. */
export function rowsOf(found: DetailsFound | null, mine: Mine, listMode: FillMode, picks: SongChoices, names: Record<string, string>, keys: readonly string[]): DetailRow[] {
  const mode = picks.mode ?? listMode, answers = found?.answers ?? {};
  const fields = [...CORE, ...Object.keys(answers).filter((f) => !(CORE as readonly string[]).includes(f))];
  return fields.map((field) => {
    const tag = !(CORE as readonly string[]).includes(field), pick = picks.rows?.[field] ?? {};
    const name = tag ? pick.name || tagName(field, names, keys) : field;
    const all = answers[field] ?? [], at = Math.min(pick.at ?? 0, Math.max(0, all.length - 1)), a = all[at];
    const own = mineOf(mine, field, name), list = tag || LISTS.has(field);
    const same = !!a && (field === "Cover" ? !!a.same : holds(own, listOf(a.v), !list || mode === "replace"));
    const wanted = pick.on ?? (own.length === 0 || mode === "replace" || (mode === "add" && list));
    const on = !!a && !same && wanted;
    return { field, name, tag, answers: all, at, mine: own, list, same, on, does: !on ? "" : own.length === 0 ? "Fills" : list && mode !== "replace" ? "Adds to" : "Replaces" };
  });
}

/** A row's value put into what the song has. */
function valueOf(r: DetailRow): string[] {
  const v = listOf(r.answers[r.at]!.v);
  if (r.does !== "Adds to") return v;
  const have = new Set(r.mine.map(plainly));
  return [...r.mine, ...v.filter((x) => !have.has(plainly(x)))];
}

/** The song's details with the ticked rows taken; the picture is not among them (`coverOf`). */
export function applied(m: Mine, rows: DetailRow[]): Mine {
  const out: Mine = { ...m, tags: m.tags.map((t) => ({ ...t })) };
  for (const r of rows) {
    if (!r.on || r.field === "Cover") continue;
    const v = valueOf(r);
    if (r.field === "Title") out.title = v[0]!;
    else if (r.field === "Subtitle") out.subtitle = v[0]!;
    else if (r.field === "Year") out.year = v[0]!;
    else if (r.field === "Artist") out.artists = v;
    else if (r.field === "Album") out.albums = v;
    else if (r.field === "Genre") out.genres = v;
    else {
      const had = out.tags.find((t) => t.key.trim().toLowerCase() === r.name.toLowerCase());
      if (had) had.values = v;
      else out.tags.push({ key: r.name, values: v });
    }
  }
  return out;
}

/** The picked picture's id, when its row is ticked. */
export const coverOf = (rows: DetailRow[]) => {
  const r = rows.find((x) => x.field === "Cover");
  return r?.on ? (r.answers[r.at]!.v as string) : undefined;
};

export const mineOfTrack = (it: LibraryItem, cover: CoverSize = null): Mine => ({
  title: it.title || "", subtitle: it.subtitle || "", artists: [...(it.artists ?? [])], albums: albumsOf(it), genres: [...(it.genres ?? [])],
  year: it.year == null ? "" : String(it.year), cover,
  tags: Object.entries(it.custom_fields ?? {}).map(([key, v]) => ({ key, values: tokensOf(v, it.delimiter) })),
});

/** The changed details as a PATCH, with what they were (`base`). */
export function patchOf(was: Mine, now: Mine, delimiter: string): LibraryPatch & { base?: LibraryPatch } {
  const out: LibraryPatch = {}, base: LibraryPatch = {};
  const put = <K extends "title" | "subtitle" | "artists" | "albums" | "genres" | "year">(k: K) => {
    if (JSON.stringify(was[k]) === JSON.stringify(now[k])) return;
    Object.assign(out, { [k]: now[k] });
    Object.assign(base, { [k]: was[k] });
  };
  (["title", "subtitle", "artists", "albums", "genres", "year"] as const).forEach(put);
  const tags = (m: Mine) => m.tags.filter((t) => t.key.trim() && t.values.length).map((t) => ({ key: t.key.trim(), value: t.values.join(delimiter) }));
  if (JSON.stringify(tags(was)) !== JSON.stringify(tags(now))) {
    out.custom_tags = tags(now);
    base.custom_tags = tags(was);
  }
  return Object.keys(out).length ? { ...out, base } : out;
}

/** A song's line in the list of several: what it gets, and how much differs. */
export function summary(rows: DetailRow[]): string {
  const of = (does: DetailRow["does"]) => rows.filter((r) => r.does === does).map((r) => r.name);
  const say = (word: string, names: string[]) => (names.length ? [`${word} ${names.length > 2 ? names.length : names.join(", ")}`] : []);
  const differ = rows.filter((r) => !r.on && !r.same && r.answers.length > 0 && r.mine.length > 0).length;
  return [...say("Fills", of("Fills")), ...say("Adds to", of("Adds to")), ...say("Replaces", of("Replaces")), ...(differ ? [`${differ} differ${differ === 1 ? "s" : ""}`] : [])].join(" · ") || "Nothing new";
}

/** One row's choice changed. */
export const choose = (p: SongChoices, field: string, c: DetailChoice): SongChoices => ({ ...p, rows: { ...p.rows, [field]: { ...p.rows?.[field], ...c } } });

/** Another way of saving: it ticks the rows anew, the picked answers and names stay. */
export const withMode = (p: SongChoices, mode: FillMode): SongChoices => ({
  mode, rows: Object.fromEntries(Object.entries(p.rows ?? {}).map(([f, c]) => [f, { at: c.at, name: c.name }])),
});
