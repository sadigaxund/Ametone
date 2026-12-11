import type { ReactNode } from "react";
import { Badge, Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, Spinner, Switch } from "my-you-eye";
import { ArrowUpCircle, FileText, Info, MoreVertical, Trash2, X } from "lucide-react";
import type { PluginsStatus } from "@/api";

const MANAGED = { env: "From AMETONE_PLUGINS", added: "Added here", server: "Installed with the server" } as const;
const norm = (n: string) => n.toLowerCase().replace(/[-_.]+/g, "-");

interface Props {
  data: PluginsStatus;
  /** Not an admin: the switches show their state only. */
  readOnly: boolean;
  onRemove: (pkg: string) => void;
  onUpdate: (pkg: string) => void;
  onDismiss: (pkg: string) => void;
  onDetails: (pkg: string) => void;
  onSource: (id: string, on: boolean) => void;
}

/** One action in a row's ⋮ menu. */
interface Action { label: string; icon: ReactNode; onSelect: () => void; disabled?: boolean; destructive?: boolean }

/**
 * Every row has the same slots (P1, owner 2026-12-09): the name and version on the first line; the state badge and
 * the source on the second; Update, What's New, Details, Remove in a ⋮ menu; the switch slot. The same at every
 * width, so nothing wraps into a line of its own (before, a badge or the buttons did on phones).
 */
function Row({ name, version, badge, line, actions, slot, dim }: {
  name: string; version?: string; badge?: ReactNode; line: string; actions?: Action[]; slot: ReactNode; dim?: boolean;
}) {
  const fade = dim ? "opacity-60" : "";
  const shown = (actions ?? []).filter(Boolean);
  return (
    <div className="flex min-w-0 items-center gap-2 py-3">
      <div className={`flex min-w-0 flex-1 flex-col gap-1 ${fade}`}>
        <span className="flex min-w-0 items-baseline gap-2 text-sm">
          <span className="truncate font-medium">{name}</span>
          {version && <span className="shrink-0 text-xs text-muted tabular-nums">{version}</span>}
        </span>
        {/* The badge leads the line and the text runs on after it, wrapping under both (never a line of its own). */}
        <span className="block min-w-0 text-xs leading-5 text-muted [overflow-wrap:anywhere]">
          {badge && <span className="mr-2 inline-flex align-middle">{badge}</span>}
          {line}
        </span>
      </div>
      {shown.length > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label={`${name}: actions`}><MoreVertical aria-hidden /></Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {shown.map((a) => (
              <DropdownMenuItem key={a.label} disabled={a.disabled} destructive={a.destructive} onSelect={a.onSelect}>{a.icon} {a.label}</DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      <span className="grid w-10 shrink-0 place-items-center">{slot}</span>
    </div>
  );
}

const offSwitch = (name: string) => <Switch size="sm" disabled checked={false} aria-label={`Use ${name}`} />;

/** Settings › Plugins rows: installed, installing, failed to install, failed to load. */
export function PluginRows({ data, readOnly, onRemove, onUpdate, onDismiss, onDetails, onSource }: Props) {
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
        const remove: Action | null = p.managed === "added"
          ? { label: "Remove", icon: <Trash2 aria-hidden />, destructive: true, disabled: busy || !can, onSelect: () => onRemove(p.package) }
          : null;
        const details: Action | null = can ? { label: "Details", icon: <FileText aria-hidden />, onSelect: () => onDetails(p.package) } : null;
        if (problem)
          return (
            <Row
              key={p.package} name={p.package} version={p.version}
              badge={<Badge size="sm" variant="danger" tone="soft">Failed to Load</Badge>}
              line="Installed, but it stopped with an error at start."
              actions={[details, remove].filter((a): a is Action => !!a)}
              slot={offSwitch(p.package)}
            />
          );
        const loaded = p.sources.length > 0;
        const update: Action | null = p.latest && p.can_update
          ? { label: `Update to ${p.latest}`, icon: <ArrowUpCircle aria-hidden />, disabled: busy || !can, onSelect: () => onUpdate(p.package) }
          : null;
        const notes: Action | null = p.latest && p.notes_url
          ? { label: "What's New", icon: <Info aria-hidden />, onSelect: () => void window.open(p.notes_url, "_blank", "noopener,noreferrer") }
          : null;
        return (
          <Row
            key={p.package} name={p.package} version={p.version}
            badge={!loaded
              ? <Badge size="sm" variant="warning" tone="soft">Restart Needed</Badge>
              : p.latest
                ? <Badge size="sm" variant="primary" tone="soft">Update to {p.latest}</Badge>
                : p.up_to_date && <Badge size="sm" variant="success" tone="soft">Up to Date</Badge>}
            line={`${loaded ? `Source: ${p.sources.map((s) => s.name).join(", ")}.` : "Installed. It loads at the next restart."} ${MANAGED[p.managed]}.${p.latest && p.managed === "env" ? " Change the version in AMETONE_PLUGINS to update." : ""}`}
            actions={[update, notes, remove].filter((a): a is Action => !!a)}
            dim={loaded && !p.sources.some((s) => s.enabled)}
            slot={loaded
              ? p.sources.map((s) => <Switch key={s.id} size="sm" aria-label={`Use ${s.name}`} checked={s.enabled} disabled={readOnly} onCheckedChange={(on) => onSource(s.id, on)} />)
              : offSwitch(p.package)}
          />
        );
      })}
      {problems.map((p) => (
        <Row
          key={`${p.package}-problem`} name={p.package} version={p.version}
          badge={<Badge size="sm" variant="danger" tone="soft">Failed to Load</Badge>}
          line="Installed, but it stopped with an error at start."
          actions={can ? [{ label: "Details", icon: <FileText aria-hidden />, onSelect: () => onDetails(p.package) }] : []}
          slot={offSwitch(p.package)}
        />
      ))}
      {installing && (
        <Row
          name={installing} badge={<Badge size="sm" variant="warning" tone="soft">Installing</Badge>} line="Downloading and checking…"
          actions={[]}
          slot={<Spinner size="sm" aria-label={`Installing ${installing}`} />}
        />
      )}
      {failed.map((f) => (
        <Row
          key={`${f.package}-failed`} name={f.package}
          badge={<Badge size="sm" variant="danger" tone="soft">{f.kind === "not_found" ? "Not Found" : "Install Failed"}</Badge>}
          line={f.kind === "not_found" ? "No package with this name. Check the name or paste a Git or zip link." : "The install stopped with an error."}
          actions={[
            { label: "Details", icon: <FileText aria-hidden />, onSelect: () => onDetails(f.package) },
            remembered.has(norm(f.package))
              ? { label: "Remove", icon: <Trash2 aria-hidden />, destructive: true, disabled: busy || !can, onSelect: () => onRemove(f.package) }
              : { label: "Dismiss", icon: <X aria-hidden />, disabled: !can, onSelect: () => onDismiss(f.package) },
          ]}
          slot={offSwitch(f.package)}
        />
      ))}
    </div>
  );
}
