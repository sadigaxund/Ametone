// Hash sub-routes of `#/library` (back/forward and deep links).
//   #/library                      all tracks
//   #/library/favorites            favorites only
//   #/library/playlist/<id>        a playlist
//   #/library/unresolved | browse[/<field>[/<value>]] | edit/<id> | batch     (step 5b screens)

export type ListSource = { type: "all" } | { type: "favorites" } | { type: "playlist"; id: string };

export type Screen =
  | { kind: "list"; source: ListSource }
  | { kind: "unresolved" }
  | { kind: "browse"; field?: string; value?: string }
  | { kind: "edit"; id: number }
  | { kind: "batch" };

export function parseScreen(rest: string[]): Screen {
  const [head, a, b] = rest;
  switch (head) {
    case "favorites": return { kind: "list", source: { type: "favorites" } };
    case "playlist": return a ? { kind: "list", source: { type: "playlist", id: a } } : { kind: "list", source: { type: "all" } };
    case "unresolved": return { kind: "unresolved" };
    case "browse": return { kind: "browse", field: a, value: b };
    case "edit": return Number.isFinite(Number(a)) && a ? { kind: "edit", id: Number(a) } : { kind: "list", source: { type: "all" } };
    case "batch": return { kind: "batch" };
    default: return { kind: "list", source: { type: "all" } };
  }
}

const seg = encodeURIComponent;

export const sourcePath = (s: ListSource): string =>
  s.type === "all" ? "library" : s.type === "favorites" ? "library/favorites" : `library/playlist/${seg(s.id)}`;

export const paths = {
  all: "library",
  favorites: "library/favorites",
  unresolved: "library/unresolved",
  browse: "library/browse",
  batch: "library/batch",
  browseField: (field: string) => `library/browse/${seg(field)}`,
  facet: (field: string, value: string) => `library/browse/${seg(field)}/${seg(value)}`,
  playlist: (id: string) => `library/playlist/${seg(id)}`,
  edit: (id: number) => `library/edit/${id}`,
};

/** Is `s` the entry highlighted for this screen? */
export const isListSource = (screen: Screen, s: ListSource["type"]) => screen.kind === "list" && screen.source.type === s;
