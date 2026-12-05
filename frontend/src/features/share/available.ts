import { useConfig } from "@/app/configStore";

/** Share links are made on the server that holds the library; a desktop app on a server passes them on (remote mode). */
export const useShareAvailable = () => useConfig((s) => s.config?.library?.mode === "local" || s.config?.library?.mode === "remote");
