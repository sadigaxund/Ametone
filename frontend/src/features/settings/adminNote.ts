import { useIsAdmin } from "@/app/configStore";

/** Ends a section's description when this account may only read it (owner 2026-12-12: read-only, said once under the title). */
export const useAdminNote = () => (useIsAdmin() ? "" : " Only an admin can change these.");
