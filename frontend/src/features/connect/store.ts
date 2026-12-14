import { create } from "zustand";

/** Connect to Your Server (DSK-20), the desktop app's one dialog for it. */
export type Step = "where" | "address" | "sign-in" | "switch";

interface ConnectState {
  open: boolean;
  step: Step;
  /** Where it was opened: Back leads no further back than this. */
  first: Step;
  /** The app uses a folder on this computer: it lets go of it only after the server worked, and after one question. */
  folder: boolean;
  /** Sign In Again: the server in use signed this computer out. */
  again: boolean;
}

export const useConnectServer = create<ConnectState>(() => ({ open: false, step: "where", first: "where", folder: false, again: false }));

const openAt = (step: Step, more: Partial<ConnectState> = {}) => useConnectServer.setState({ open: true, step, first: step, folder: false, again: false, ...more });

export const askWhere = () => openAt("where");
export const connectToServer = (folder = false) => openAt("address", { folder });
export const signInAgain = () => openAt("sign-in", { again: true });
export const closeConnect = () => useConnectServer.setState({ open: false });
