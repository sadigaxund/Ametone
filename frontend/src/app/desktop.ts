// The desktop shell's bridge (desktop/preload.js). Absent in a browser.
export interface HandedFile {
  path: string;
  name: string;
  /** From the file's tags; only `track_id` when it is a track of the library, empty when nothing could be read. */
  details: { track_id?: string; title?: string; artists?: string[]; album?: string; genres?: string[]; year?: string; duration?: number; cover?: string };
  bytes: Uint8Array<ArrayBuffer> | null;
}

export interface DesktopBridge {
  /** Started with --performance. */
  performance?: boolean;
  /** libraryDir: a music folder on this computer, or null (an Ametone server, or nothing set up yet). */
  getLibrary(): Promise<{ libraryDir: string | null }>;
  chooseFolder(): Promise<string | null>;
  /** Saves the choice and restarts the backend; the window then reloads on Settings, or on the Library (`view`). */
  setLibrary(dir: string | null, view?: "library"): Promise<{ libraryDir: string | null }>;
  /** A dropped or picked file's place on disk ("" when unknown). Older shells lack it. */
  pathForFile?(file: File): string;
  /** Delete After Import: delete these originals (never inside the library folder). */
  deleteFiles?(paths: string[]): Promise<{ deleted: number }>;
  /** An audio file opened with the app (DSK-24). Older shells lack these. */
  onFile?(fn: () => void): void;
  fileWaiting?(): Promise<boolean>;
  readFile?(): Promise<HandedFile | null>;
  /** The window icon as a PNG data URL (null: the default). Older shells lack it. */
  setIcon?(dataUrl: string | null): Promise<void>;
  /** Keep Playing When Closed (DSK-25); `can`: this desktop shows app icons in its bar. Older shells lack these. */
  getKeepPlaying?(): Promise<{ on: boolean; can: boolean }>;
  setKeepPlaying?(on: boolean): Promise<void>;
  onMini?(fn: () => void): void;
  showMini?(height: number): Promise<void>;
  hideMini?(): Promise<void>;
  showApp?(): Promise<void>;
}

export const desktop: DesktopBridge | undefined = (window as unknown as { ametoneDesktop?: DesktopBridge }).ametoneDesktop;
