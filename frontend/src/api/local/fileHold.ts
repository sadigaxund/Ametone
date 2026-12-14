// Writing tags empties a phone file and writes it again, which fails a player reading it. The player registers a hold:
// it lets go of the file meanwhile and picks it up at the same place.
type Hold = (id: number) => () => void;
let hook: Hold | null = null;

export const setFileHold = (h: Hold) => void (hook = h);

/** Called before a file is written; the returned function is called once it is written (or the write failed). */
export const holdFile = (id: number): (() => void) => hook?.(id) ?? (() => {});
