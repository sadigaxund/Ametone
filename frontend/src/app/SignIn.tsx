import { useState } from "react";
import { Button, Card, CardContent, Collapsible, FormField, Input, SegmentedControl } from "my-you-eye";
import { askAt, serverLink, setServerLink, signIn, type AppConfig, type SignedIn } from "@/api";
import { says } from "@/features/connect/says";
import { PHONE } from "@/api/server";
import { extraHeadersFor } from "@/api/extraHeaders";
import type { HeaderRow } from "@/components/local/HeaderListEditor";
import { ExtraHeaders, saveRowsToDevice } from "@/features/settings/ExtraHeaders";
import { APP_BUILD } from "./appBuild";
import { agreeToLeave, forgetOldServer, isSameServer, sameServerAt } from "./changeServer";
import { closeConnectPage, switchToPhoneLibrary, useConnect } from "./connect";
import { addressNote, resolveAddress } from "@/util/address";
import { Logo } from "@/app/Logo";
import { useBackToClose } from "@/util/useBackToClose";
import { useConfig } from "./configStore";

/** True in an app whose page is bundled on the device (the Android app): it asks for the server's address too. */
export const isAppShell = () => !!(globalThis as { __AMETONE_APP__?: boolean }).__AMETONE_APP__;

/**
 * The sign-in page (auth.py): shown instead of the app while the server has sign-in on and this device is signed
 * out. In the Android app it also asks for the server's address, and keeps a year-long session as a token.
 */
/**
 * Why an address gave no Ametone answer. Ametone never redirects /config, so a redirect means a login page in front
 * of it (Cloudflare Access and the like), which an app cannot get through (2026-12-07).
 */
async function whyNoAnswer(base: string): Promise<string> {
  const r = await fetch(`${base}/config`, { headers: extraHeadersFor(base), redirect: "manual", signal: AbortSignal.timeout(6000) }).catch(() => null);
  if (r && (r.type === "opaqueredirect" || (r.status >= 300 && r.status < 400)))
    return "This address leads to a login page in front of Ametone (Cloudflare Access, for example), which the app cannot get through. Let Ametone through it: in Cloudflare Zero Trust, a Bypass policy for this address.";
  if (r?.ok && ((await r.json().catch(() => null)) as AppConfig | null)?.client) return says({ state: "client" });
  return "No Ametone server answers at this address.";
}

export function SignIn() {
  const app = isAppShell();
  const load = useConfig((s) => s.load);
  const [server, setServer] = useState(serverLink().base === PHONE ? "" : serverLink().base);
  const over = useConnect((s) => s.open); // opened from Settings, over the phone's library or a server in use
  useBackToClose(over, closeConnectPage);
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  // The app can sign in with a code shown on a signed-in device (Settings › Account › Connect a Device).
  const [how, setHow] = useState<"password" | "code">("password");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [rows, setRows] = useState<HeaderRow[]>([]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (!app) {
        await signIn(name.trim(), password);
        return await load();
      }
      const base = resolveAddress(server);
      if (rows.length) saveRowsToDevice(base, rows); // before the first request: the server may sit behind a login proxy
      // Asked at its own address: what the app uses now (a server, the phone's library) stays until this one worked.
      const label = "Ametone for Android";
      const st = await askAt<{ enabled: boolean }>(base, "/auth/status").catch(async () => { throw new Error(await whyNoAnswer(base)); });
      const was = serverLink(), same = await isSameServer(base);
      // A server without sign-in needs no name: connect and go. The same server at another address with no name typed:
      // this device is signed in there already.
      const still = same && how === "password" && !name.trim() && !!was.token;
      const s = !st.enabled || still ? null
        : how === "code" ? await askAt<SignedIn>(base, "/auth/pair/claim", { code, label })
        : await askAt<SignedIn>(base, "/auth/login", { name: name.trim(), password, app: true, label });
      const token = s?.token ?? (still ? was.token : ""), mediaKey = s?.media_key ?? (still ? was.mediaKey : "");
      if (same) sameServerAt(base, token, mediaKey);
      else {
        if (!(await agreeToLeave())) {
          if (token) void fetch(`${base}/auth/logout`, { method: "POST", headers: { ...extraHeadersFor(base), Authorization: `Bearer ${token}` } }).catch(() => {});
          return;
        }
        await forgetOldServer();
        setServerLink({ base, token, mediaKey });
      }
      // Another server than this page last used: start the page over, so nothing cached from the old one (library,
      // playlists, settings) lingers.
      if (base !== was.base) {
        history.replaceState(null, "", "#/library"); // its Library, as on the desktop (DSK-20)
        return window.location.reload();
      }
      closeConnectPage();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-dvh place-items-center px-4 py-10">
      <Card className="w-full max-w-sm">
        <CardContent className="flex flex-col gap-5 pt-panel">
          <div className="flex items-center gap-3">
            <Logo className="size-10" />
            <div className="flex flex-col">
              <span className="font-display text-xl font-extrabold">Ametone</span>
              <span className="text-sm text-muted">{app ? "Connect to your server" : "Sign in to your library"}</span>
            </div>
          </div>
          <form className="flex flex-col gap-4" onSubmit={(e) => void submit(e)}>
            {app && (
              <FormField label="Server Address" hint={addressNote(server) || undefined}>
                <Input inputMode="url" autoComplete="url" placeholder="e.g. music.example.com" value={server} onChange={(e) => setServer(e.target.value)} required />
              </FormField>
            )}
            {app && (
              <Collapsible title={<span className="text-sm">Extra Headers (Optional)</span>}>
                <div className="pt-2"><ExtraHeaders rows={rows} onChange={setRows} /></div>
              </Collapsible>
            )}
            {app && (
              <SegmentedControl<"password" | "code"> fullWidth size="sm" aria-label="Sign in with" value={how} onValueChange={setHow}
                options={[{ value: "password", label: "Password" }, { value: "code", label: "Use a Code" }]} />
            )}
            {app && how === "code" ? (
              <FormField label="Code" hint="Settings › Account › Connect a Device, on a signed-in device.">
                <Input autoCapitalize="characters" autoComplete="one-time-code" placeholder="ABCD-2345" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} required />
              </FormField>
            ) : (
              <>
                <FormField label="Username">
                  <Input autoComplete="username" autoCapitalize="none" value={name} onChange={(e) => setName(e.target.value)} required={!app} />
                </FormField>
                <FormField label="Password">
                  <Input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required={!app} />
                </FormField>
              </>
            )}
            {error && <p role="alert" className="m-0 text-sm text-danger">{error}</p>}
            <Button type="submit" variant="primary" loading={busy}>{app ? "Connect" : "Sign In"}</Button>
            {app && how === "password" && <p className="m-0 text-xs text-muted">Only needed when the server has sign-in.</p>}
            {APP_BUILD && (
              // Opened over a server in use (Change Server): Cancel goes back to it.
              <Button type="button" variant="ghost" onClick={() => (over ? closeConnectPage() : switchToPhoneLibrary())}>
                {over && serverLink().base !== PHONE ? "Cancel" : "Use This Phone's Library"}
              </Button>
            )}
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
