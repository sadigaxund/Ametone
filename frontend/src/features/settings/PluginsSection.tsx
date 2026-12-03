import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Input, SettingsRow, SettingsSection, Switch } from "my-you-eye";
import { addPlugin, dismissPlugin, getPlugins, patchPlugins, pluginsKey, removePlugin, restartServer, updatePlugins, type PluginsStatus } from "@/api";
import { confirm } from "@/app/confirm";
import { useConfig } from "@/app/configStore";
import { toastError, toastInfo } from "@/app/toast";
import { Desc } from "./Desc";
import { InfoLabel } from "./InfoLabel";
import { PluginLogDialog } from "./PluginLogDialog";
import { PluginRows } from "./PluginRows";

const ADD_INFO =
  "A plugin is a Python package. Type its package name to install it from PyPI (the public Python package index), or paste a Git or zip link to install it from there. It is added to your plugins only when the install works; Ametone itself lists or recommends none.";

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
  const [details, setDetails] = useState<string | null>(null);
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
      {data.plugins.length === 0 && data.failures.length === 0 && data.job.state !== "running" && (
        <p className="m-0 text-sm text-muted">No plugins. Import takes audio files; a source plugin adds links and search.</p>
      )}
      <PluginRows
        data={data}
        onRemove={(pkg) => void remove(pkg)}
        onDismiss={(pkg) => void act(() => dismissPlugin(pkg))}
        onDetails={setDetails}
        onSource={(id, on) => void act(async () => { const d = await patchPlugins({ sources: { [id]: on } }); void reloadConfig(); return d; })}
      />
      <SettingsRow label="Update Plugins" controlWidth="auto" description={<Desc>Fetches the newest versions; they apply after a restart.</Desc>}>
        <Button variant="secondary" size="sm" loading={busy} disabled={busy || !data.can_install || !data.plugins.length} onClick={() => void act(updatePlugins)}>Update</Button>
      </SettingsRow>
      <SettingsRow label="Update Plugins on Start" controlWidth="auto" htmlFor="plugins-auto" description={<Desc>Sources break when sites change, so keep them current.</Desc>}>
        <Switch id="plugins-auto" size="sm" checked={data.update_on_start} onCheckedChange={(on) => void act(() => patchPlugins({ update_on_start: on }))} />
      </SettingsRow>
      <SettingsRow
        label={<InfoLabel info={ADD_INFO}>Add Plugin</InfoLabel>}
        controlWidth="auto"
        description={<Desc>{data.can_install ? "Plugins run on the server with full access. Install only ones you trust." : "Turned off on this server: set AMETONE_PLUGINS in its environment."}</Desc>}
      >
        <span className="flex items-center gap-2">
          <Input
            size="sm" className="w-52" placeholder="Package name or link" aria-label="Package name or link"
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
      <PluginLogDialog pkg={details} onClose={() => setDetails(null)} />
    </SettingsSection>
  );
}
