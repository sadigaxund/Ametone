import { useMeta } from "@/stores/downloadMeta";
import { isPhoneLibrary, PHONE, serverLink, setServerLink } from "@/api/server";
import { APP_BUILD } from "./appBuild";
import { create } from "zustand";
import { getConfig, sayDevice, type AppConfig } from "@/api";
import { setRelay } from "@/api/away";
import { desktop } from "./desktop";
import { switchAccountPrefs } from "./accountPrefs";
import { ApiError } from "@/api/client";
import { hasFeature } from "@/api/compat";

interface ConfigState {
  config: AppConfig | null;
  /** idle -> loading -> ready | failed (failed behaves as browser-download mode). */
  status: "idle" | "loading" | "ready" | "failed";
  /** The server started without its music folder and waits for it (backend folder.py): nothing else answers. */
  waiting: boolean;
  load: () => Promise<void>;
}

let reloading = false;

export const useConfig = create<ConfigState>((set, get) => ({
  config: null,
  status: "idle",
  waiting: false,
  load: async () => {
    if (get().status === "loading" || reloading) return;
    // A reload keeps "ready" (and the config) until the answer is here: screens wait for the first config only, so a
    // reload must not take them down. Settings did, and its Plugins section asked again on every return: a loop of
    // config, playlists and library requests, and Settings flashing empty (2026-12-08).
    if (get().status === "ready") reloading = true;
    else set({ status: "loading" });
    try {
      const config = await getConfig();
      const auth = config.auth;
      if (auth && (!auth.enabled || auth.user) && switchAccountPrefs(auth.enabled ? (auth.user?.id ?? "") : "")) return;
      // The Android app on a server without a library uses it for Import only (processing-only server): the phone
      // keeps its library. Found from the server's answer, both ways (a server can get a library later).
      const link = serverLink();
      const kind = config.processing ? config.server_library : config.library?.mode;
      if (APP_BUILD && link.base && link.base !== PHONE && kind && !!link.processing !== (kind === "none")) {
        setServerLink({ processing: kind === "none" });
        window.location.reload();
        return;
      }
      set({ config, status: "ready", waiting: false });
      if (auth?.enabled && auth.user) void sayDevice(config.server_id ?? "", auth.user.id);
      // The desktop app on another server's library: the banner and waiting changes while that server is away.
      const lib = config.library;
      setRelay(desktop !== undefined && lib?.mode === "remote", lib?.mode === "remote" ? lib.online : undefined, config);
      // The library's Tag Separator is the one every device uses (docs/plan.md 17.8).
      if (config.tag_separator && !isPhoneLibrary()) useMeta.getState().patch({ delimiter: config.tag_separator });
      // Remote library not reached yet (the owner's details, Compact among them, are missing): ask again shortly.
      if (config.library?.mode === "remote" && !config.owner_version) setTimeout(() => void get().load(), 5000);
    } catch (e) {
      const waiting = e instanceof ApiError && e.folderAway;
      set({ config: null, status: "failed", waiting });
      if (waiting) setTimeout(() => void get().load(), 5000);
    } finally {
      reloading = false;
    }
  },
}));

/** True when the backend saves to a directory (Library/Settings available). */
export const useServerSaveMode = () =>
  useConfig((s) => s.config !== null && !s.config.browser_download_mode);

/** Settings exist on every server, also one without a library: its Users, Plugins and Account are there (SET-50; until
 *  2026-12-12 its admin could not add a user). And always in the desktop app (where the library is set up). */
export const useSettingsAvailable = () => useConfig((s) => s.config !== null) || desktop !== undefined;

type ForRoles = { config: Pick<AppConfig, "auth" | "owner_auth" | "library"> | null };
const roleOf = (auth: AppConfig["auth"] | AppConfig["owner_auth"]): string => (auth?.enabled && auth.user ? auth.user.role : "admin");
/** The roles that count for the library: yours on this server and, when the library is another server's (the desktop
 *  app connected to one), yours there (ROL-07). */
const rolesIn = (s: ForRoles): string[] =>
  s.config?.library?.mode === "phone" ? [] : [roleOf(s.config?.auth), ...(s.config?.library?.mode === "remote" ? [roleOf(s.config.owner_auth)] : [])];

/** May change the shared library (import, tag edits, reprocess, batch edit, delete): sign-in off, the phone's own
 *  library, or an admin or editor (docs/plan.md 20). The server checks every request too; this only hides buttons. */
const canEditIn = (s: ForRoles) => rolesIn(s).every((r) => r !== "listener");
/** For good (Empty Trash, Delete for Good): an admin, sign-in off, or the phone's own library. */
export const useIsAdmin = () => useConfig((s) => rolesIn(s).every((r) => r === "admin"));
/** What only an admin of the server this page talks to sees (Server Storage, Sharing, Plugins, Tag Separator, Servers,
 *  SET-45). The desktop app's own server is this computer's: always. */
export const useIsServerAdmin = () => useConfig((s) => (s.config?.library?.mode === "phone" && !s.config.processing) || roleOf(s.config?.auth) === "admin");
export const useCanEdit = () => useConfig(canEditIn);
/** The same answer outside React. */
export const canEdit = () => canEditIn(useConfig.getState());

/** The server's music folder cannot be reached: one banner says so, and only tracks kept on this device play. */
export const useFolderAway = () => useConfig((s) => s.waiting || !!s.config?.library?.away);

/** The backend uses another Ametone server's library (remote.py). */
export const useRemoteLibrary = () => useConfig((s) => s.config?.library?.mode === "remote");

/** Does the server have this addition (api/compat.ts)? Hidden when it does not. */
export const useFeature = (name: string) => useConfig((s) => hasFeature(s.config, name));
