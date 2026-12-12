import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Input, SettingsRow, SettingsSection } from "my-you-eye";
import { addPlugin, dismissPlugin, getPlugins, patchPlugins, pluginsKey, removePlugin, restartServer, updatePlugin, type PluginsStatus } from "@/api";
import { confirm } from "@/app/confirm";
import { retryServer, useAway } from "@/api/away";
import { apiUrl, authHeaders } from "@/api/server";
import { queryClient } from "@/app/queryClient";
import { useConfig, useIsAdmin } from "@/app/configStore";
import { toastError, toastInfo } from "@/app/toast";
import { serverSaid, toastFail } from "@/app/toastFail";
import { useAdminNote } from "./adminNote";
import { Desc } from "./Desc";
import { InfoLabel } from "./InfoLabel";
import { PluginLogDialog } from "./PluginLogDialog";
import { PluginRows } from "./PluginRows";

const ADD_INFO =
  "A plugin is a Python package. Type its package name to install it from PyPI (the public Python package index), or paste a Git or zip link to install it from there. It is added to your plugins only when the install works. Ametone itself lists or recommends none.";

/**
 * Wait for the restarted server after Restart Now, then load its config and lists again in place: the page stays, so
 * the music plays on (it reloaded until 2026-12-12, which left the track paused).
 */
async function waitForServer() {
  const until = Date.now() + 120_000;
  let down = false;
  while (Date.now() < until) {
    await new Promise((r) => setTimeout(r, 700));
    try {
      // The server's own address: the app's page lives elsewhere. The old process may still answer for a moment, and
      // says so: the restart is still needed there.
      const r = await fetch(apiUrl("/plugins"), { cache: "no-store", headers: authHeaders() });
      if (!r.ok || (!down && ((await r.json()) as PluginsStatus).restart_needed)) continue;
      if (useAway.getState().away) retryServer(); // the banner goes at once, not at its next check
      await useConfig.getState().load();
      // full-refetch: the server started anew, with other plugins: everything it answers may differ.
      await queryClient.invalidateQueries();
      toastInfo("The server is back");
      return;
    } catch {
      down = true; // restarting
    }
  }
  toastError("The server did not come back, check it and reload this page");
}

/**
 * Settings › Plugins (docs/next-round-design.md, mock 9; updates: mock A / A1, 2026-12-08): the source plugins on the
 * server, a switch per source, each with its newer release and Update (never installed by itself), Remove, and Add
 * Plugin with a warning. Changes build in the background and most
 * apply after a restart (plugins.py).
 */
export function PluginsSection() {
  const qc = useQueryClient();
  const reloadConfig = useConfig((s) => s.load);
  const auth = useConfig((s) => s.config?.auth);
  const admin = useIsAdmin(), note = useAdminNote();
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
      <SettingsSection align="center" title="Plugins" description="Plugins run on the server. A source plugin adds links and search to Import.">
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
      // toast-passthrough: the server's short reason for a refusal (a wrong name, another change running)
      toastError(serverSaid(e, "The plugin change did not work"));
    }
  };
  const restart = async () => {
    try {
      await restartServer();
      toastInfo("Restarting the server…");
      await waitForServer();
    } catch (e) {
      toastFail("Could not restart the server", "Restart failed", e);
    }
  };
  const remove = async (pkg: string) => {
    if (await confirm({ title: `Remove ${pkg}?`, description: "Its sources leave the Import tab after the restart. Saved tracks stay.", confirmLabel: "Remove" }))
      await act(() => removePlugin(pkg));
  };

  return (
    <SettingsSection align="center" title="Plugins" description={`Plugins run on the server. A source plugin adds links and search to Import.${data.check_off ? "" : " Checked for updates when the server starts."}${note}`}>
      {data.restart_needed && (
        <SettingsRow label="Restart Needed" controlWidth="auto" description={<Desc>Plugin changes apply after a restart.</Desc>}>
          <Button variant="primary" size="sm" disabled={!data.can_install} onClick={() => void restart()}>Restart Now</Button>
        </SettingsRow>
      )}
      {data.plugins.length === 0 && !data.failures?.length && data.job.state !== "running" && (
        <SettingsRow label="Installed" controlWidth="auto" description={<Desc>None yet, so Import takes audio files only.</Desc>}>{null}</SettingsRow>
      )}
      <SettingsRow
        label={<InfoLabel info={ADD_INFO}>Add Plugin</InfoLabel>}
        controlWidth="auto"
        // Why it is off, and what turns it on (owner, 2026-12-06: a greyed field with no reason was confusing).
        description={<Desc>{data.can_install || !admin ? "Runs on the server with full access." : !auth?.enabled ? "Turn on sign-in under Account to add plugins from here." : "Only an admin can add plugins."}</Desc>}
      >
        {/* On a phone the field takes the rest of the full-width line beside Install (layout A). */}
        <span className="flex items-center gap-2">
          <Input
            size="sm" className="w-52 @max-[36rem]/settings-row:w-auto @max-[36rem]/settings-row:min-w-0 @max-[36rem]/settings-row:flex-1" placeholder="Package name or link" aria-label="Package name or link"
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
      <PluginRows
        data={data} readOnly={!admin}
        onRemove={(pkg) => void remove(pkg)}
        onUpdate={(pkg) => void act(() => updatePlugin(pkg))}
        onDismiss={(pkg) => void act(() => dismissPlugin(pkg))}
        onDetails={setDetails}
        onSource={(id, on) => void act(async () => { const d = await patchPlugins({ sources: { [id]: on } }); void reloadConfig(); return d; })}
      />
      <PluginLogDialog pkg={details} onClose={() => setDetails(null)} />
    </SettingsSection>
  );
}
