// The Android app's AmetoneLibrary plugin (ametone-android: AmetoneLibraryPlugin.java): folders on the phone.

export interface ScannedFile {
  uri: string;
  name: string;
  rel: string;
  size: number;
  modified: number;
  title?: string | null;
  artist?: string | null;
  albumartist?: string | null;
  album?: string | null;
  genre?: string | null;
  year?: string | null;
  track?: string | null;
  duration?: number;
  cover?: string;
  error?: string;
}

interface Plugin {
  pickFolder(): Promise<{ uri?: string; name?: string }>;
  scan(o: { uri: string }): Promise<{ files: ScannedFile[] }>;
  copyFolder(o: { uri: string; name: string }): Promise<{ uri: string }>;
  forget(o: { uri: string }): Promise<void>;
}

type Cap = { Plugins?: { AmetoneLibrary?: Plugin }; convertFileSrc?: (u: string) => string };
const cap = () => (globalThis as { Capacitor?: Cap }).Capacitor;

export const phonePlugin = () => cap()?.Plugins?.AmetoneLibrary;

/** A phone file (content:// or file://) as an address the page can load (Capacitor's local server; seeking works). */
export const fileSrc = (uri: string) => cap()?.convertFileSrc?.(uri) ?? uri;
