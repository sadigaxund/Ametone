// The desktop shell's bridge (desktop/preload.js). Absent in a browser.
export interface DesktopBridge {
  /** libraryDir: a music folder on this computer, or null (an Ametone server, or nothing set up yet). */
  getLibrary(): Promise<{ libraryDir: string | null }>;
  chooseFolder(): Promise<string | null>;
  /** Saves the choice and restarts the backend; the window then reloads. */
  setLibrary(dir: string | null): Promise<{ libraryDir: string | null }>;
}

// youtifyDesktop: the bridge's old name, for a desktop shell from before the rename (drop with legacyKeys.ts).
const w = window as unknown as { ametoneDesktop?: DesktopBridge; youtifyDesktop?: DesktopBridge };
export const desktop: DesktopBridge | undefined = w.ametoneDesktop ?? w.youtifyDesktop;
