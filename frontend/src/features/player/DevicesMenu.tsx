import { Globe, Monitor, Smartphone, Speaker } from "lucide-react";
import { Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger, Tooltip } from "my-you-eye";
import { postShared, type SharedDevice } from "@/api";
import { control } from "./handover";
import { usePlayer } from "@/stores/playerStore";
import { ControlLine } from "./ControlLine";
import { onOthersToo, useControlling } from "./controlState";
import { controlDevice, endControl } from "./controlling";
import { me, sharedPlaying, useShared } from "./shared";

const ICON = { desktop: Monitor, phone: Smartphone, browser: Globe } as const;
const KIND = { desktop: "Desktop app", phone: "Phone", browser: "Browser" } as const;

/** A device's kind icon (desktop app, phone, browser). */
export function DeviceIcon({ kind, className }: { kind: string; className?: string }) {
  const Icon = ICON[kind as keyof typeof ICON] ?? Globe;
  return <Icon aria-hidden className={className} />;
}

/** D1: the speaker button beside Sleep and Up Next; pink while another device plays. Its list moves the music. */
export function DevicesMenu() {
  const { state, connected } = useShared();
  const target = useControlling((s) => s.device);
  const onlyHere = usePlayer((s) => !!s.track && !onOthersToo(s.track));
  if (!connected || !state) return null;
  const elsewhere = target ? true : !!state.active && state.active !== me;
  const activeName = target?.name ?? state.devices.find((d) => d.id === state.active)?.name;
  const label = elsewhere && activeName ? `Playing on ${activeName}` : "Play on another device";
  const choose = (d: SharedDevice) => {
    if (target) {
      endControl();
      if (d.id === me) return;
    }
    if (d.id === state.active) return;
    if (d.id === me) control(() => {}, sharedPlaying(state)); // the music comes here, as it was (playing or paused)
    else void postShared("transfer", { device: me, target: d.id, version: state.version });
  };
  // Connected devices only (a closed tab lingers on the server for a minute), plus the playing one even when it
  // stops answering, so the list can say so.
  const devices = state.devices.filter((d) => d.online || d.id === state.active || d.id === me).sort((a, b) => (a.id === me ? -1 : b.id === me ? 1 : a.name.localeCompare(b.name)));
  return (
    <DropdownMenu>
      <Tooltip content={label}>
        <DropdownMenuTrigger asChild>
          <Button size="icon-sm" variant="ghost-soft" shape="round" aria-label={label}>
            <Speaker aria-hidden className={elsewhere ? "text-primary" : undefined} />
          </Button>
        </DropdownMenuTrigger>
      </Tooltip>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel>Play On</DropdownMenuLabel>
        {devices.map((d) => {
          const playing = !target && d.id === state.active;
          const kind = KIND[d.kind as keyof typeof KIND] ?? "Browser";
          return (
            <DropdownMenuItem
              key={d.id} onSelect={() => choose(d)}
              media={<span className={`grid size-full place-items-center rounded-ui-sm ${playing ? "bg-primary-soft text-primary" : "bg-secondary text-muted"}`}><DeviceIcon kind={d.kind} className="size-4" /></span>}
              // "This device" on the second line: beside the name it cut the name off.
              description={<span className={playing ? "text-primary" : undefined}>{[d.id === me ? "This device" : "", playing ? (d.online ? "Playing now" : "Not answering") : d.id === me ? "" : kind].filter(Boolean).join(" · ")}</span>}
              trailing={playing && d.online ? <Bars /> : <i aria-hidden className={`block size-2 shrink-0 rounded-full ${d.online ? "bg-success" : "bg-fg/25"}`} />}
            >
              <span className="font-medium">{d.name}</span>
            </DropdownMenuItem>
          );
        })}
        {(state.apart ?? []).map((d) => {
          const on = d.id === target?.id;
          return (
            <DropdownMenuItem
              key={d.id} disabled={onlyHere} onSelect={() => void (on || controlDevice(d))}
              description={<span className={on ? "text-primary" : undefined}>{onlyHere ? "This track is only on this device" : on ? "Controlling" : "Standalone"}</span>}
              media={<span className={`grid size-full place-items-center rounded-ui-sm ${on ? "bg-primary-soft text-primary" : "bg-secondary text-muted"}`}><DeviceIcon kind={d.kind} className="size-4" /></span>}
              trailing={on ? <Bars /> : <i aria-hidden className="block size-2 shrink-0 rounded-full bg-success" />}
            >
              <span className="font-medium">{d.name}</span>
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** "Playing now" glyph: three small bars. */
function Bars() {
  return (
    <span aria-hidden className="flex h-3 shrink-0 items-end gap-0.5">
      {[6, 12, 8].map((h, i) => <i key={i} className="block w-[3px] rounded-[1px] bg-primary" style={{ height: h }} />)}
    </span>
  );
}

/** D1: one pink line under the artist while another device plays (or does not answer). While shared playback is on,
 *  the line keeps its height when empty, so the controls below never move when it comes and goes. */
export function PlayingElsewhere() {
  const state = useShared((s) => (s.connected ? s.state : null));
  const target = useControlling((s) => s.device);
  if (target) return <ControlLine className="col-span-2 h-4" />;
  if (!state) return null;
  const d = state.active && state.active !== me ? state.devices.find((x) => x.id === state.active) : undefined;
  return (
    <span className="col-span-2 flex h-4 min-w-0 items-center gap-1.5 text-xs font-semibold text-primary" aria-hidden={!d}>
      {d && (
        <>
          <DeviceIcon kind={d.kind} className="size-3.5 shrink-0" />
          <span className="truncate">{d.online ? `Playing on ${d.name}` : `${d.name} is not answering`}</span>
        </>
      )}
    </span>
  );
}
