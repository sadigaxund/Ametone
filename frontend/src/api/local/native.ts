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
  /** Known to the page with this size and time: not opened, nothing else sent. */
  same?: boolean;
}

/** What writeTags puts in a file. Strings are never null ("" clears a field). */
export interface FileTags {
  title: string;
  subtitle: string;
  album: string;
  year: string;
  artists: string[];
  genres: string[];
  custom: Record<string, string>;
  /** Custom tags the user removed. */
  removed: string[];
  /** A new cover, base64 JPEG. */
  cover?: string;
}

interface Plugin {
  /** `initial`: open the picker at this folder. */
  /** `kept` false: Android let the app read it now but not keep that after it closes (newer apps only). */
  pickFolder(o?: { initial?: string }): Promise<{ uri?: string; name?: string; kept?: boolean }>;
  /** Whether this install may still read / write a folder (lost on a reinstall: the backup brings no permissions). */
  access?(o: { uri: string }): Promise<{ read: boolean; write: boolean }>;
  /** `known`: "uri\tsize\tmodified\tcover" of files already read (an older app ignores it and reads all). */
  scan(o: { uri: string; known?: string[] }): Promise<{ files: ScannedFile[] }>;
  copyFolder(o: { uri: string; name: string }): Promise<{ uri: string }>;
  forget(o: { uri: string }): Promise<void>;
  /** Write a track's details into its file (the server's form); fails without write access to the folder. */
  writeTags(o: { uri: string; name: string; tags: FileTags }): Promise<{ size: number }>;
  /** The system save dialog; `uri` is missing when the user cancelled. */
  saveFile(o: { name: string; mime: string; data: string }): Promise<{ uri?: string }>;
  // Import
  /** Reading all audio on the phone (This Phone): "granted", "denied", "prompt"… */
  audioAccess(): Promise<{ state: string }>;
  requestAudioAccess(): Promise<{ state: string }>;
  /** Android's page for this app, to allow a permission it will not ask for again (newer apps only). */
  openAppSettings?(): Promise<void>;
  /** Audio on the phone matching the words (title, artist, album, file name), newest first, at most 200. */
  /** `exclude`: folders (storage-relative, e.g. "Music/Ametone/") whose files are left out. */
  /** `all`: every audio file; otherwise music only, without recordings (newer apps; older ones list everything). */
  listAudio(o: { query: string; exclude?: string[]; all?: boolean }): Promise<{ files: PhoneAudio[] }>;
  /** A search result's picture as a data URL ("" when none; newer apps only). */
  thumb?(o: { uri: string; size?: number }): Promise<{ url: string }>;
  /** The system picker for audio files; each comes back with its tags. */
  pickAudio(o: { multiple: boolean }): Promise<{ files: ScannedFile[] }>;
  describeFile(o: { uri: string }): Promise<ScannedFile>;
  /** Copy a file into the music folder under a free name; the copy is described like scan() does. */
  /** With `tags` the details are written into the copy as it is made (the new file is not reopened afterwards). */
  /** `tagsWritten` false: a kind the tag writer cannot handle; the file went in as it was (newer apps only). */
  copyInto(o: { folder: string; from: string; name: string; tags?: FileTags }): Promise<ScannedFile & { tagsWritten?: boolean }>;
  /** Save to Music Folder: download a server file into the folder under a free name; described like scan(). */
  downloadInto(o: { folder: string; url: string; name: string; headers?: Record<string, string>; tags?: FileTags }): Promise<ScannedFile>;
  /** Delete originals after an import (the phone's media: one system dialog for the batch). */
  deleteFiles(o: { uris: string[] }): Promise<{ deleted: boolean }>;
  /** The phone's Trash: move a Music Folder file into its hidden .trash, and back to `rel` (newer apps only). */
  trashFile?(o: { folder: string; uri: string }): Promise<{ uri: string }>;
  restoreFile?(o: { folder: string; uri: string; rel: string }): Promise<{ uri: string }>;
  /** Bytes free on the storage the app keeps its files on (newer apps only). */
  freeSpace?(): Promise<{ bytes: number }>;
  /** Which system pickers this device has (newer apps only). */
  pickers?(): Promise<{ folder: boolean; open: boolean; save: boolean; get: boolean }>;
}

/** A This Phone search result (MediaStore). */
export interface PhoneAudio {
  uri: string;
  name: string;
  title: string | null;
  artist: string | null;
  album: string | null;
  duration: number;
  size: number;
  /** Its folder on the phone (e.g. "Music/Concerts/"). */
  where: string | null;
}

type Cap = { Plugins?: { AmetoneLibrary?: Plugin }; convertFileSrc?: (u: string) => string };
const cap = () => (globalThis as { Capacitor?: Cap }).Capacitor;

export const phonePlugin = () => cap()?.Plugins?.AmetoneLibrary;

/** A phone file (content:// or file://) as an address the page can load (Capacitor's local server; seeking works). */
export const fileSrc = (uri: string) => cap()?.convertFileSrc?.(uri) ?? uri;
