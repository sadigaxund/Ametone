import { useState } from "react";
import { Button, Card, CardContent, FormField, Input } from "my-you-eye";
import { openServer, setServerLink, setupAuth } from "@/api";
import { Logo } from "@/app/Logo";
import { InfoTip } from "@/features/settings/InfoLabel";
import { useConfig } from "./configStore";
import { isAppShell } from "./SignIn";

/**
 * A fresh server's first start (mock A, owner 2026-12-08): the admin account before anything else, in the sign-in
 * page's look. "Continue without accounts" is the deliberate other way (needs the same setup code); AMETONE_AUTH=off
 * on the server skips this page altogether. The server answers nothing else until one is done (auth.setup_pending).
 */
export function FirstStart() {
  const load = useConfig((s) => s.load);
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState<"admin" | "open" | null>(null);
  const [error, setError] = useState("");

  const run = async (what: "admin" | "open", work: () => Promise<void>) => {
    setBusy(what);
    setError("");
    try {
      await work();
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const createAdmin = (e: React.FormEvent) => {
    e.preventDefault();
    void run("admin", async () => {
      const s = await setupAuth(name.trim(), password, isAppShell(), code.trim());
      if (isAppShell()) setServerLink({ token: s.token, mediaKey: s.media_key });
    });
  };
  const withoutAccounts = () => {
    if (!code.trim()) return setError("Enter the setup code first: it is needed for this too.");
    void run("open", async () => void (await openServer(code.trim())));
  };

  return (
    <div className="grid min-h-dvh place-items-center px-4 py-10">
      <Card className="w-full max-w-sm">
        <CardContent className="flex flex-col gap-5 pt-panel">
          <div className="flex items-center gap-3">
            <Logo className="size-10" />
            <div className="flex flex-col">
              <span className="font-display text-xl font-extrabold">Ametone</span>
              <span className="text-sm text-muted">Set up your server</span>
            </div>
          </div>
          <form className="flex flex-col gap-4" onSubmit={createAdmin}>
            <FormField label="Username">
              <Input autoComplete="username" autoCapitalize="none" placeholder="Letters, digits, . _ -" pattern="[A-Za-z0-9._\-]+" value={name} onChange={(e) => setName(e.target.value)} required />
            </FormField>
            <FormField label="Password">
              <Input type="password" autoComplete="new-password" placeholder="At least 8 characters" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} required />
            </FormField>
            {/* FormField's label is text only: the (i) with where the code is sits at the end of the field. */}
            <FormField label="Setup Code">
              <Input
                autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="From the server's log" value={code} onChange={(e) => setCode(e.target.value)} required
                trailing={<InfoTip info="Printed in the server's log each time it starts: docker logs with your container's name, or the terminal running Ametone. It keeps anyone else on your network from setting up the server first." />}
              />
            </FormField>
            {error && <p role="alert" className="m-0 text-sm text-danger">{error}</p>}
            <Button type="submit" variant="primary" loading={busy === "admin"} disabled={busy !== null}>Create Admin Account</Button>
            <span className="flex items-center justify-center gap-1">
              <Button type="button" variant="ghost" size="sm" loading={busy === "open"} disabled={busy !== null} onClick={withoutAccounts}>
                Continue without accounts
              </Button>
              <InfoTip info="No sign-in: anyone who can reach this server on your home network can use and change it. You can still create the admin later in Settings › Account." />
            </span>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
