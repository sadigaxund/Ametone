import { useConfig } from "@/app/configStore";
import { hasFeature } from "@/api/compat";

/** Share links are made on the server that holds the library; a desktop app on a server passes them on (remote mode). */
export const useShareAvailable = () => useConfig((s) => s.config?.library?.mode === "local" || s.config?.library?.mode === "remote");

/** Keep Up to Date and New Shared List: the server that makes the links knows them (a desktop app only passes them on,
 *  so there its server's own list of additions counts too). */
export const useShareFollow = () => useConfig(({ config: c }) =>
  hasFeature(c, "share-follow") && (c?.library?.mode !== "remote" || !!c.owner_features?.includes("share-follow")));
