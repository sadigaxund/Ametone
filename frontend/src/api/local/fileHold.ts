// Writing tags into a phone file empties it and writes it again from the start, so a player reading it at that moment
// fails ("data source error", 2026-12-06 on the Honor after a new cover). The player registers a hold: it lets go of
// the file while it is written and picks it up again at the same place afterwards.
type Hold = (id: number) => () => void;
let hook: Hold | null = null;

export const setFileHold = (h: Hold) => void (hook = h);

/** Called before a file is written; the returned function is called once it is written (or the write failed). */
export const holdFile = (id: number): (() => void) => hook?.(id) ?? (() => {});
