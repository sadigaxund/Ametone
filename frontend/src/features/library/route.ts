import { linkParam, parseShareLink, type GuestLink } from "@/features/guest/link";
// Hash sub-routes of `#/library` (back/forward and deep links).
//   #/library                      all tracks
//   #/library/favorites            favorites only
//   #/library/offline              tracks stored on this device
//   #/library/stats                a temporary list opened from the Stats tab
//   #/library/playlist/<id>        a playlist
//   #/library/folder/<key>         a folder on the phone (phone library)
//   #/library/shared/<token>       one share link's numbers (mock 5 A)
//   #/library/link/<address>       someone else's share link, as a guest (docs/plan.md 26)
//   #/library/trash                deleted tracks, kept 30 days
//   #/library/unresolved | browse[/<field>[/<value>]] | edit/<id> | batch     (step 5b screens)

export type ListSource = { type: "all" } | { type: "favorites" } | { type: "offline" } | { type: "stats" } | { type: "playlist"; id: string } | { type: "folder"; id: string };

export type Screen =
  | { kind: "list"; source: ListSource }
  | { kind: "unresolved" }
  | { kind: "trash" }
  | { kind: "browse"; field?: string; value?: string }
  | { kind: "edit"; id: number }
  | { kind: "batch" }
  | { kind: "shared"; token: string }
  | { kind: "link"; link: GuestLink };

export function parseScreen(rest: string[]): Screen {
  const [head, a, b] = rest;
  switch (head) {
    case "favorites": return { kind: "list", source: { type: "favorites" } };
    case "offline": return { kind: "list", source: { type: "offline" } };
    case "stats": return { kind: "list", source: { type: "stats" } };
    case "playlist": return a ? { kind: "list", source: { type: "playlist", id: a } } : { kind: "list", source: { type: "all" } };
    case "folder": return a ? { kind: "list", source: { type: "folder", id: a } } : { kind: "list", source: { type: "all" } };
    case "unresolved": return { kind: "unresolved" };
    case "trash": return { kind: "trash" };
    case "browse": return { kind: "browse", field: a, value: b };
    case "edit": return Number.isFinite(Number(a)) && a ? { kind: "edit", id: Number(a) } : { kind: "list", source: { type: "all" } };
    case "batch": return { kind: "batch" };
    case "shared": return a ? { kind: "shared", token: a } : { kind: "list", source: { type: "all" } };
    case "link": { const l = a ? parseShareLink(a) : null; return l ? { kind: "link", link: l } : { kind: "list", source: { type: "all" } }; }
    default: return { kind: "list", source: { type: "all" } };
  }
}

const seg = encodeURIComponent;

export const sourcePath = (s: ListSource): string =>
  s.type === "playlist" ? `library/playlist/${seg(s.id)}` : s.type === "folder" ? `library/folder/${seg(s.id)}` : s.type === "all" ? "library" : `library/${s.type}`;

export const paths = {
  all: "library",
  favorites: "library/favorites",
  offline: "library/offline",
  stats: "library/stats",
  unresolved: "library/unresolved",
  trash: "library/trash",
  browse: "library/browse",
  batch: "library/batch",
  browseField: (field: string) => `library/browse/${seg(field)}`,
  facet: (field: string, value: string) => `library/browse/${seg(field)}/${seg(value)}`,
  playlist: (id: string) => `library/playlist/${seg(id)}`,
  folder: (key: string) => `library/folder/${seg(key)}`,
  edit: (id: number) => `library/edit/${id}`,
  shared: (token: string) => `library/shared/${seg(token)}`,
  link: (l: GuestLink) => `library/link/${linkParam(l)}`,
};

/** Is `s` the entry highlighted for this screen? */
export const isListSource = (screen: Screen, s: ListSource["type"]) => screen.kind === "list" && screen.source.type === s;
