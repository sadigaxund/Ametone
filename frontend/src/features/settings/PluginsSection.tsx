import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Badge, Button, Input, SettingsRow, SettingsSection, Switch } from "my-you-eye";
import { addPlugin, getPlugins, patchPlugins, pluginsKey, removePlugin, restartServer, updatePlugins, type PluginsStatus } from "@/api";
import { confirm } from "@/app/confirm";
import { useConfig } from "@/app/configStore";
import { toastError, toastInfo } from "@/app/toast";
import { Desc } from "./Desc";

const MANAGED = { env: "From AMETONE_PLUGINS", added: "Added here", server: "Installed with the server" } as const;

/** Wait for the server to answer again after Restart Now, then reload the page. */
async function waitForServer() {
  const until = Date.now() + 120_000;
  await new Promise((r) => setTimeout(r, 1500));
  while (Date.now() < until) {
    try {
      if ((await fetch("/config", { cache: "no-store" })).ok) return window.location.reload();
    } catch {
      /* still restarting */
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  toastError("The server did not come back. Check it, then reload this page.");
}

/**
 * Settings › Plugins (docs/next-round-design.md, mock 9): the source plugins on the server, a switch per source,
 * Update / Remove, Update Plugins on Start, and Add Plugin with a warning. Changes build in the background and most
 * apply after a restart (plugins.py).
 */
export function PluginsSection() {
  const qc = useQueryClient();
  const reloadConfig = useConfig((s) => s.load);
  const [spec, setSpec] = useState("");
  const { data, error } = useQuery({
    queryKey: pluginsKey,
    queryFn: getPlugins,
    refetchInterval: (q) => (q.state.data?.job.state === "running" ? 1500 : false),
  });
  const set = (d: PluginsStatus) => qc.setQueryData(pluginsKey, d);
  const lastJob = useRef(0);

  // A build finished: tell what happened, and refresh what Import offers (a first plugin loads at once).
  useEffect(() => {
    const j = data?.job;
    if (!j || j.state === "running" || j.state === "idle" || j.at === lastJob.current) return;
    if (lastJob.current) (j.state === "error" ? toastError : toastInfo)(j.message);
    lastJob.current = j.at;
    void reloadConfig();
  }, [data?.job, reloadConfig]);

  if (!data)
    return (
      <SettingsSection title="Plugins" description="On the server. Sources add links and search to Import.">
        <p className="m-0 text-sm text-muted">
          {error ? `Could not load the plugins (${error instanceof Error ? error.message : String(error)}). A server older than this page has no plugins yet: restart it after updating.` : "Loading…"}
        </p>
      </SettingsSection>
    );
  const busy = data.job.state === "running";
  const act = async (fn: () => Promise<PluginsStatus>) => {
    try {
      set(await fn());
    } catch (e) {
      toastError(e instanceof Error ? e.message : String(e));
    }
  };
  const restart = async () => {
    try {
      await restartServer();
      toastInfo("Restarting the server…");
      await waitForServer();
    } catch (e) {
      toastError(e instanceof Error ? e.message : String(e));
    }
  };
  const remove = async (pkg: string) => {
    if (await confirm({ title: `Remove ${pkg}?`, description: "Its sources leave the Import tab after the restart. Saved tracks stay.", confirmLabel: "Remove" }))
      await act(() => removePlugin(pkg));
  };

  return (
    <SettingsSection title="Plugins" description="On the server. Sources add links and search to Import.">
      {data.restart_needed && (
        <SettingsRow label="Restart Needed" controlWidth="auto" description={<Desc>Plugin changes are ready and apply when the server restarts.</Desc>}>
          <Button variant="primary" size="sm" disabled={!data.can_install} onClick={() => void restart()}>Restart Now</Button>
        </SettingsRow>
      )}
      {data.plugins.length === 0 && (
        <p className="m-0 text-sm text-muted">No plugins. Import takes audio files; a source plugin adds links and search.</p>
      )}
      {data.plugins.map((p) => (
        <SettingsRow
          key={p.package}
          label={<span>{p.package} {p.version && <span className="text-muted">{p.version}</span>}</span>}
          controlWidth="auto"
          description={<Desc>{`${p.sources.length ? `Source: ${p.sources.map((s) => s.name).join(", ")}.` : "Not loaded yet (restart)."} ${MANAGED[p.managed]}.`}</Desc>}
        >
          <span className="flex items-center gap-3">
            {p.managed === "added" && (
              <Button variant="secondary" size="sm" disabled={busy || !data.can_install} onClick={() => void remove(p.package)}>Remove</Button>
            )}
            {p.sources.map((s) => (
              <Switch
                key={s.id} size="sm" aria-label={`Use ${s.name}`} checked={s.enabled}
                onCheckedChange={(on) => void act(async () => { const d = await patchPlugins({ sources: { [s.id]: on } }); void reloadConfig(); return d; })}
              />
            ))}
          </span>
        </SettingsRow>
      ))}
      {data.problems.map((p) => (
        <SettingsRow key={`${p.package}-problem`} label={p.package} controlWidth="auto" description={<Desc>{p.message}</Desc>}>
          <Badge size="sm" variant="danger" tone="soft">Not Loaded</Badge>
        </SettingsRow>
      ))}
      <SettingsRow label="Update Plugins" controlWidth="auto" description={<Desc>Fetches the newest versions; they apply after a restart.</Desc>}>
        <Button variant="secondary" size="sm" loading={busy} disabled={busy || !data.can_install || !data.plugins.length} onClick={() => void act(updatePlugins)}>Update</Button>
      </SettingsRow>
      <SettingsRow label="Update Plugins on Start" controlWidth="auto" htmlFor="plugins-auto" description={<Desc>Sources break when sites change, so keep them current.</Desc>}>
        <Switch id="plugins-auto" size="sm" checked={data.update_on_start} onCheckedChange={(on) => void act(() => patchPlugins({ update_on_start: on }))} />
      </SettingsRow>
      <SettingsRow
        label="Add Plugin"
        controlWidth="auto"
        description={<Desc>{data.can_install ? "Plugins run on the server with full access. Install only ones you trust." : "Turned off on this server: set AMETONE_PLUGINS in its environment."}</Desc>}
      >
        <span className="flex items-center gap-2">
          <Input
            size="sm" className="w-40" placeholder={data.known[0] ?? "Package name or Git address"} aria-label="Package name or Git address"
            value={spec} disabled={!data.can_install} onChange={(e) => setSpec(e.target.value)}
          />
          <Button
            variant="primary" size="sm" loading={busy} disabled={busy || !data.can_install || !spec.trim()}
            onClick={() => void act(async () => { const d = await addPlugin(spec.trim()); setSpec(""); return d; })}
          >
            Install
          </Button>
        </span>
      </SettingsRow>
      {(busy || data.job.state === "error") && <p className="m-0 text-sm text-muted" aria-live="polite">{data.job.message}</p>}
    </SettingsSection>
  );
}
