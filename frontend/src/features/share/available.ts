import { useConfig } from "@/app/configStore";

/** Share links are made on the server that holds the library (not through a desktop app's remote library yet). */
export const useShareAvailable = () => useConfig((s) => s.config?.library?.mode === "local");
