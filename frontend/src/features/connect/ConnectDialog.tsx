import { useEffect, useRef, useState, type ReactNode } from "react";
import { FolderOpen, Server } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button, Collapsible, Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, FormField, Input, SegmentedControl, StatusDot } from "my-you-eye";
import { useConfig } from "@/app/configStore";
import { desktop } from "@/app/desktop";
import { navigate } from "@/app/router";
import { toastFail } from "@/app/toastFail";
import type { HeaderRow } from "@/components/local/HeaderListEditor";
import { BackTitle } from "@/features/library/AddTracksDialog";
import { ExtraHeaders, headersInput } from "@/features/settings/ExtraHeaders";
import { addressNote, resolveAddress } from "@/util/address";
import { connectStep, finishConnect, says, type ConnectState } from "./says";
import { closeConnect, useConnectServer, type Step } from "./store";

/** Pick this computer's music folder. False: no folder chosen. The app restarts on it. */
export async function chooseFolder(): Promise<boolean> {
  try {
    const dir = await desktop!.chooseFolder();
    if (dir) await desktop!.setLibrary(dir);
    return !!dir;
  } catch (e) {
    toastFail("Could not use that folder", "Choose library folder failed", e);
    return false;
  }
}

const TITLE: Record<Step, string> = { where: "Where Is Your Music?", address: "Connect to Your Server", "sign-in": "Sign In", switch: "Switch to Your Server?" };
const hostOf = (url: string) => url.replace(/^https?:\/\//, "");

/**
 * Connecting the desktop app to a server, in one place (DSK-20): where the music is, the server's address, a sign-in
 * only when that server asks, and for an app that used a folder one question before it lets go of it. Nothing is kept
 * before the last step worked: closing it anywhere leaves everything as it was.
 */
export function ConnectDialog() {
  const s = useConnectServer();
  // A fresh form each time it opens.
  return s.open ? <Open key={s.first + String(s.again)} /> : null;
}

function Open() {
  const { step, first, folder, again } = useConnectServer();
  const config = useConfig((c) => c.config);
  const load = useConfig((c) => c.load);
  const qc = useQueryClient();
  const inUse = config?.library?.mode === "remote" ? config.library.server : null;
  const [address, setAddress] = useState("");
  const [rows, setRows] = useState<HeaderRow[]>([]);
  const [headers, setHeaders] = useState(false);
  const [how, setHow] = useState<"password" | "code">("password");
  const [name, setName] = useState(again ? config?.owner_name ?? "" : "");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<{ state: ConnectState; seconds?: number } | null>(null);
  const url = again ? inUse ?? "" : resolveAddress(address);
  const go = (to: Step) => { setProblem(null); useConnectServer.setState({ step: to }); };
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  // Closed while the server was still answering: what it then reaches is let go of again.
  const ask = async (who?: Parameters<typeof connectStep>[1]) => {
    setBusy(true);
    setProblem(null);
    const r = await connectStep(again ? null : { url, headers: headersInput(rows) }, who).catch(() => ({ state: "gone" as const }));
    if (!alive.current) {
      if (r.state === "connected" && !again) void finishConnect(false).catch(() => {});
      return null;
    }
    setBusy(false);
    return r;
  };
  const arrived = async () => {
    if (folder) return go("switch");
    setBusy(true);
    try {
      if (!again) await finishConnect(true);
      await load();
      await qc.invalidateQueries(); // another library: every list is that server's now
      if (!again) navigate("library");
      closeConnect();
    } catch (e) {
      setBusy(false);
      toastFail("Could not connect", "Connect to server failed", e);
    }
  };
  const submit = async () => {
    if (busy) return;
    const r = step === "address" ? await ask() : await ask(how === "code" ? { code } : { name: name.trim(), password });
    if (!r) return;
    if (r.state === "connected") return arrived();
    if (r.state === "sign-in") return go("sign-in");
    if (r.state === "login") setHeaders(true);
    setProblem(r);
  };
  const switchOver = async () => {
    setBusy(true);
    try {
      await finishConnect(true);
      await desktop!.setLibrary(null, "library"); // the app restarts and opens the Library
    } catch (e) {
      setBusy(false);
      toastFail("Could not switch to the server", "Set library failed", e);
    }
  };
  const close = () => {
    if (step === "switch") void finishConnect(false).catch(() => {});
    closeConnect();
  };

  const back = !busy && step !== first && step !== "switch" ? () => go(step === "sign-in" ? "address" : "where") : undefined;
  const ready = step === "address" ? !!address.trim() : how === "code" ? !!code.trim() : !!name.trim() && !!password;
  return (
    <Dialog open onOpenChange={(o) => !o && close()}>
      <DialogContent size="md">
        <DialogHeader>
          <BackTitle onBack={back}>{again && config?.owner_name ? "Sign In Again" : TITLE[step]}</BackTitle>
          <DialogDescription className="sr-only">Where this app finds your music.</DialogDescription>
        </DialogHeader>
        {step === "where" ? (
          <>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Choice icon={<FolderOpen aria-hidden className="size-4" />} title="This Computer" text="Keep your music in a folder you choose." onClick={() => void chooseFolder().then((ok) => ok && closeConnect())} />
              <Choice icon={<Server aria-hidden className="size-4" />} title="Ametone Server" text="Use the library on your own server." onClick={() => go("address")} />
            </div>
            <DialogFooter><Button variant="ghost" onClick={close}>Not Now</Button></DialogFooter>
          </>
        ) : step === "switch" ? (
          <>
            <p className="m-0 text-sm text-muted">
              You are connected to {hostOf(url)}. The app restarts and shows the library there. Your music folder stays on this computer, unchanged.
            </p>
            <DialogFooter>
              <Button variant="ghost" disabled={busy} onClick={close}>Cancel</Button>
              <Button variant="primary" loading={busy} onClick={() => void switchOver()}>Switch</Button>
            </DialogFooter>
          </>
        ) : (
          <form className="contents" onSubmit={(e) => { e.preventDefault(); if (ready) void submit(); }}>
            <DialogBody className="flex flex-col gap-4">
              {step === "address" ? (
                <>
                  <FormField label="Server Address" hint={addressNote(address) || undefined}>
                    <Input autoFocus inputMode="url" autoComplete="url" placeholder="music.example.com" disabled={busy} value={address} onChange={(e) => setAddress(e.target.value)} />
                  </FormField>
                  {problem && <Problem text={says(problem)} />}
                  <Collapsible title={<span className="text-sm">Extra Headers</span>} open={headers} onOpenChange={setHeaders}>
                    <div className="pt-2"><ExtraHeaders rows={rows} onChange={setRows} /></div>
                  </Collapsible>
                </>
              ) : (
                <>
                  <span className="flex min-w-0 items-center gap-2 text-sm text-muted">
                    <StatusDot size="sm" variant={problem?.state === "gone" ? "danger" : "success"} aria-label={problem?.state === "gone" ? "Not answering" : "Answers"} />
                    <span className="min-w-0 truncate">{hostOf(url)}</span>
                  </span>
                  <SegmentedControl<"password" | "code"> fullWidth size="sm" aria-label="Sign in with" value={how} onValueChange={(v) => { setHow(v); setProblem(null); }}
                    options={[{ value: "password", label: "Password" }, { value: "code", label: "Use a Code" }]} />
                  {how === "code" ? (
                    <FormField label="Code" hint="Find it on a signed-in device under Settings › Account › Connect a Device.">
                      <Input autoFocus autoCapitalize="characters" autoComplete="one-time-code" placeholder="ABCD-2345" disabled={busy} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} />
                    </FormField>
                  ) : (
                    <>
                      <FormField label="Username">
                        <Input autoFocus={!name} autoComplete="username" autoCapitalize="none" disabled={busy} value={name} onChange={(e) => setName(e.target.value)} />
                      </FormField>
                      <FormField label="Password">
                        <Input autoFocus={!!name} type="password" autoComplete="current-password" disabled={busy} value={password} onChange={(e) => setPassword(e.target.value)} />
                      </FormField>
                    </>
                  )}
                  {problem && <Problem text={says(problem)} />}
                </>
              )}
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={close}>Not Now</Button>
              <Button type="submit" variant="primary" loading={busy} disabled={!ready}>
                {step === "address" ? (busy ? "Connecting" : "Connect") : busy ? "Signing In" : "Sign In"}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

const Problem = ({ text }: { text: string }) => <p role="alert" className="m-0 text-sm text-danger">{text}</p>;

function Choice({ icon, title, text, onClick }: { icon: ReactNode; title: string; text: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick}
      className="focus-ring flex min-w-0 flex-1 flex-col gap-1 rounded-ui border border-border bg-surface p-4 text-left transition-colors hover:bg-secondary">
      <span className="flex items-center gap-2 whitespace-nowrap font-semibold text-fg">{icon}{title}</span>
      <span className="text-sm text-muted">{text}</span>
    </button>
  );
}
