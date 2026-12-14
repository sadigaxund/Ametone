// The desktop shell's bridge (desktop/preload.js). Absent in a browser.
export interface DesktopBridge {
  /** libraryDir: a music folder on this computer, or null (an Ametone server, or nothing set up yet). */
  getLibrary(): Promise<{ libraryDir: string | null }>;
  chooseFolder(): Promise<string | null>;
  /** Saves the choice and restarts the backend; the window then reloads on Settings, or on the Library (`view`). */
  setLibrary(dir: string | null, view?: "library"): Promise<{ libraryDir: string | null }>;
  /** A dropped or picked file's place on disk ("" when unknown). Older shells lack it. */
  pathForFile?(file: File): string;
  /** Delete After Import: delete these originals (never inside the library folder). */
  deleteFiles?(paths: string[]): Promise<{ deleted: number }>;
  /** The window icon as a PNG data URL (null: the default). Older shells lack it. */
  setIcon?(dataUrl: string | null): Promise<void>;
}

export const desktop: DesktopBridge | undefined = (window as unknown as { ametoneDesktop?: DesktopBridge }).ametoneDesktop;
