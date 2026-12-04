import type { ReactNode } from "react";
import { Badge, Button, SettingsRow, Spinner, Switch } from "my-you-eye";
import type { PluginsStatus } from "@/api";
import { Desc } from "./Desc";

const MANAGED = { env: "From AMETONE_PLUGINS", added: "Added here", server: "Installed with the server" } as const;
const norm = (n: string) => n.toLowerCase().replace(/[-_.]+/g, "-");

interface Props {
  data: PluginsStatus;
  onRemove: (pkg: string) => void;
  onDismiss: (pkg: string) => void;
  onDetails: (pkg: string) => void;
  onSource: (id: string, on: boolean) => void;
}

/** Every row has the same slots (mock 8): name, version and state badge; one line; actions; the switch slot. */
function Row({ name, version, badge, line, actions, slot }: { name: string; version?: string; badge?: ReactNode; line: string; actions?: ReactNode; slot: ReactNode }) {
  return (
    <SettingsRow
      label={<span className="inline-flex flex-wrap items-center gap-2">{name}{version && <span className="text-muted">{version}</span>}{badge}</span>}
      controlWidth="auto"
      description={<Desc>{line}</Desc>}
    >
      <span className="flex items-center gap-3">
        {actions}
        <span className="grid w-10 place-items-center">{slot}</span>
      </span>
    </SettingsRow>
  );
}

const offSwitch = (name: string) => <Switch size="sm" disabled checked={false} aria-label={`Use ${name}`} />;

/** Settings › Plugins rows: installed, installing, failed to install, failed to load. */
export function PluginRows({ data, onRemove, onDismiss, onDetails, onSource }: Props) {
  const busy = data.job.state === "running";
  const can = data.can_install;
  const broken = new Map(data.problems.map((p) => [norm(p.package), p]));
  const installing = busy && data.job.package && !data.plugins.some((p) => norm(p.package) === norm(data.job.package!)) ? data.job.package : "";
  const failed = (data.failures ?? []).filter((f) => norm(f.package) !== norm(installing));
  // A remembered plugin whose install failed shows once, as the failure (it was never installed); its button forgets it.
  const failedNames = new Set(failed.map((f) => norm(f.package)));
  const remembered = new Set(data.plugins.filter((p) => p.managed === "added").map((p) => norm(p.package)));
  const shown = data.plugins.filter((p) => p.sources.length > 0 || !failedNames.has(norm(p.package)));
  const problems = data.problems.filter((p) => !data.plugins.some((q) => norm(q.package) === norm(p.package)));
  if (!shown.length && !problems.length && !installing && !failed.length) return null;
  // One block under Add Plugin: the section's line above it, none between the plugins (owner, 2026-12-04).
  return (
    <div className="flex flex-col">
      {data.plugins.filter((p) => p.sources.length > 0 || !failedNames.has(norm(p.package))).map((p) => {
        const problem = broken.get(norm(p.package));
        const remove = p.managed === "added" && (
          <Button variant="secondary" size="sm" disabled={busy || !can} onClick={() => onRemove(p.package)}>Remove</Button>
        );
        if (problem)
          return (
            <Row
              key={p.package} name={p.package} version={p.version}
              badge={<Badge size="sm" variant="danger" tone="soft">Failed to Load</Badge>}
              line="Installed, but it stopped with an error at start."
              actions={<>{can && <Button variant="secondary" size="sm" onClick={() => onDetails(p.package)}>Details</Button>}{remove}</>}
              slot={offSwitch(p.package)}
            />
          );
        const loaded = p.sources.length > 0;
        return (
          <Row
            key={p.package} name={p.package} version={p.version}
            badge={loaded
              ? p.sources.some((s) => s.enabled) && <Badge size="sm" variant="primary" tone="soft">Active</Badge>
              : <Badge size="sm" variant="warning" tone="soft">Restart Needed</Badge>}
            line={`${loaded ? `Source: ${p.sources.map((s) => s.name).join(", ")}.` : "Installed; it loads at the next restart."} ${MANAGED[p.managed]}.`}
            actions={remove}
            slot={loaded
              ? p.sources.map((s) => <Switch key={s.id} size="sm" aria-label={`Use ${s.name}`} checked={s.enabled} onCheckedChange={(on) => onSource(s.id, on)} />)
              : offSwitch(p.package)}
          />
        );
      })}
      {problems.map((p) => (
        <Row
          key={`${p.package}-problem`} name={p.package} version={p.version}
          badge={<Badge size="sm" variant="danger" tone="soft">Failed to Load</Badge>}
          line="Installed, but it stopped with an error at start."
          actions={can && <Button variant="secondary" size="sm" onClick={() => onDetails(p.package)}>Details</Button>}
          slot={offSwitch(p.package)}
        />
      ))}
      {installing && (
        <Row
          name={installing} badge={<Badge size="sm" variant="warning" tone="soft">Installing</Badge>} line="Downloading and checking…"
          actions={<Button variant="secondary" size="sm" disabled>Remove</Button>}
          slot={<Spinner size="sm" aria-label={`Installing ${installing}`} />}
        />
      )}
      {failed.map((f) => (
        <Row
          key={`${f.package}-failed`} name={f.package}
          badge={<Badge size="sm" variant="danger" tone="soft">{f.kind === "not_found" ? "Not Found" : "Install Failed"}</Badge>}
          line={f.kind === "not_found" ? "No package with this name. Check the name or paste a Git or zip link." : "The install stopped with an error."}
          actions={<><Button variant="secondary" size="sm" onClick={() => onDetails(f.package)}>Details</Button>{remembered.has(norm(f.package))
            ? <Button variant="secondary" size="sm" disabled={busy || !can} onClick={() => onRemove(f.package)}>Remove</Button>
            : <Button variant="secondary" size="sm" disabled={!can} onClick={() => onDismiss(f.package)}>Dismiss</Button>}</>}
          slot={offSwitch(f.package)}
        />
      ))}
    </div>
  );
}
