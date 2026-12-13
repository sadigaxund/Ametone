import { create } from "zustand";
import { PHONE, setServerLink } from "@/api/server";

/** The Android app's "Connect to a Server" page is open over the phone library or the server in use (Settings ›
 *  Library: Connect to a Server, Change Server). What is in use stays until the new server worked. */
export const useConnect = create<{ open: boolean }>(() => ({ open: false }));
export const openConnect = () => useConnect.setState({ open: true });
export const closeConnectPage = () => useConnect.setState({ open: false });

/** Back to the phone's own library (from the connect page, or away from a server). */
export function switchToPhoneLibrary() {
  setServerLink({ base: PHONE, token: "", mediaKey: "" });
  window.location.reload();
}
