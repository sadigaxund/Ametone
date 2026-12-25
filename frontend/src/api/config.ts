import { apiGet } from "./client";

export interface AppConfig {
  browser_download_mode: boolean;
  save_directory: string | null;
  /** Where the library lives: this server ("local"), another Ametone server ("remote"), or none (browser mode). */
  library?: ({ mode: "local" | "none" | "phone" } | { mode: "remote"; server: string | null; online: boolean; addresses: string[] }) & {
    /** Its music folder cannot be reached (a drive that is not connected). */
    away?: boolean;
  };
  /** The server makes Compact (Opus) copies, so `?q=compact` can be asked for. */
  compact?: boolean;
  /** This server's version; `owner_version` is the library owner's in remote mode (null while unreachable). */
  version?: string;
  owner_version?: string | null;
  /** Remote mode: the library server's own id and additions, once it has answered. */
  owner_id?: string | null;
  owner_features?: string[] | null;
  /** Source plugins on the server that the Import box offers (links, and search where `search`). Empty: files only. */
  sources?: SourceDesc[];
  /** Settings › Library › Public Address: the base of every share link (null: the address this page uses). */
  public_url?: string | null;
  /** The library's tag separator. */
  tag_separator?: string;
  /** Remote mode: the library server's address, for share links when it has no Public Address. */
  share_base?: string | null;
  /** This server's own id (instance.py), the same at every address. */
  server_id?: string;
  /** Sign-in: on once the first admin exists. Signed out, the rest of this config is left out. */
  /** setup: a fresh server, nothing set up yet (the first-start card). */
  auth?: { enabled: boolean; setup?: boolean; user: { id: string; name: string; role: "admin" | "editor" | "listener" | "member"; picture?: string } | null };
  /** Remote library mode: the library server's sign-in, as this app sees it (remote.py). */
  owner_auth?: { enabled: boolean; user: { id: string; name: string; role: "admin" | "editor" | "listener" | "member"; picture?: string } | null } | null;
  /** Remote library mode: who this app was signed in as there, also once that server signed it out. */
  owner_name?: string | null;
  /** This server only uses another one's library: it serves its own page and nothing else (SRV-41). */
  client?: boolean;
  /** The Android app on a processing-only server (api/processing.ts): the phone's library with that server's Import.
   *  `server_library` is the server's own library mode, `server_version` its version. */
  processing?: boolean;
  server_library?: string;
  server_version?: string;
  /** Compatibility (api/compat.ts): the API number and the additions this server has. Absent: a server from before. */
  api?: number;
  features?: string[];
  /** A relay on another server's library: whether that server suits this relay (backend api.owner_compat). */
  owner_compat?: "ok" | "owner-old" | "owner-new";
}

export interface SourceDesc {
  id: string;
  name: string;
  hint: string;
  search: boolean;
  /** A link to several (an album, a playlist, a show) can list its tracks (`/source-items`). */
  items?: boolean;
  /** Tells from a link's address whether it names a list (`/source-kind`). */
  lists?: boolean;
}

export const getConfig = () => apiGet<AppConfig>("/config");
