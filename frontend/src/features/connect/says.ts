import { apiPost, type ServerInput } from "@/api";

/** What the server answered to a step (backend remote_connect.py). */
export type ConnectState =
  | "connected" | "sign-in" | "ok"
  | "none" | "certificate" | "login" | "other" | "home" | "new" | "no-library" | "client" | "old" | "newer" | "different"
  | "wrong" | "code" | "wait" | "gone";

interface Answer {
  state: ConnectState;
  seconds?: number;
}

/** One step: the address alone first, then with a name and password or a code. Nothing is kept until `finishConnect`. */
export const connectStep = (server: ServerInput | null, who?: { name: string; password: string } | { code: string }) =>
  apiPost<Answer>("/remote/connect", { ...(server ?? {}), ...who, hold: true });
export const finishConnect = (keep: boolean) => apiPost<{ ok: boolean }>("/remote/connect/finish", { keep });

const wait = (s: number) => (s < 60 ? `${Math.max(1, s)} second${s === 1 ? "" : "s"}` : `${Math.ceil(s / 60)} minute${Math.ceil(s / 60) === 1 ? "" : "s"}`);

/** Why it did not work, each case with its own sentence (DSK-21). */
export function says({ state, seconds = 60 }: Answer): string {
  switch (state) {
    case "none": return "No server answers at this address. Check the address, and that the server is running.";
    case "certificate": return "This computer does not trust the certificate of this server.";
    case "login": return "A login page stands in front of this server. Add the headers it asks for.";
    case "other": return "This address is not an Ametone server.";
    case "home": return "This server has no accounts, so it only answers at its home address.";
    case "new": return "This server is not set up yet. Open its address in a browser to create the first account.";
    case "no-library": return "This server has no music library. Choose This Computer to keep your music here.";
    case "client": return "This is an Ametone client, not a server.";
    case "old": return "This server is older than your app. Update the server, then connect again.";
    case "newer": return "This server is newer than your app. Update the app, then connect again.";
    case "different": return "This is a different server. Add only other addresses of the server you use.";
    case "wrong": return "Wrong username or password.";
    case "code": return "This code does not work. Get a new one on the other device.";
    case "wait": return `Too many tries. Try again in ${wait(seconds)}.`;
    default: return "The server stopped answering. Try again.";
  }
}
