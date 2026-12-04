import { create } from "zustand";
import { PHONE, setServerLink } from "@/api/server";

/** The Android app's "Connect to a Server" page is open over the phone library (Settings › Library). */
export const useConnect = create<{ open: boolean }>(() => ({ open: false }));
export const openConnect = () => useConnect.setState({ open: true });

/** Back to the phone's own library (from the connect page, or away from a server). */
export function switchToPhoneLibrary() {
  setServerLink({ base: PHONE, token: "", mediaKey: "" });
  window.location.reload();
}
