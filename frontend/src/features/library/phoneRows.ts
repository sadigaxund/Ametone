import type { LibraryItem } from "@/api";
import { isPhoneLibrary } from "@/api/server";
import { onServer } from "./uploadPhone";

/** The list holds Music Folder files beside a server (On This Phone): "Not on Server" applies to it. */
export const hasPhoneRows = (items: LibraryItem[]) => !isPhoneLibrary() && items.some((it) => it.id < 0);

/** A Music Folder file beside a server that is not on the server yet. */
export const notOnServer = (it: LibraryItem) => it.id < 0 && !onServer(it.track_id ?? "");
