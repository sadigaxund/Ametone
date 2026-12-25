import { useState } from "react";
import { Bell, ChevronDown } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger, Switch } from "my-you-eye";
import { mixById } from "@/features/ambient/mixes";
import { usePlaylists } from "@/features/library/data";
import { Box } from "@/features/stats/parts";
import { ListRow } from "./ListRow";
import { MixList } from "./MixList";
import { setStudyPrefs, useStudyPrefs, type SoundKind } from "./prefs";
import { RadioList } from "./RadioList";
import { pickSound } from "./sound";
import { chooseKind, closeList, openList } from "./study";
import { KIND_ICON } from "./StudyIsland";

const KINDS: { id: SoundKind; name: string }[] = [{ id: "radio", name: "Radio" }, { id: "playlist", name: "Playlist" }, { id: "ambience", name: "Ambience" }, { id: "none", name: "None" }];

function Playlists() {
  const { playlists, status } = usePlaylists();
  const picked = useStudyPrefs((s) => s.playlist?.id);
  return (
    <ul aria-label="Playlists" className="m-0 h-64 list-none overflow-y-auto p-0">
      {!playlists.length && <li className="px-2.5 py-2 text-sm text-muted">{status === "pending" ? "Loading" : status === "error" ? "Your playlists can't be reached" : "No playlists yet"}</li>}
      {playlists.map((p) => <ListRow key={p.id} name={p.name} on={picked === p.id} onPick={() => pickSound({ playlist: { id: p.id, name: p.name } })} />)}
    </ul>
  );
}

/** What sounds while you study, and the bell. The same two rows for all four kinds. */
export function SoundCard() {
  const p = useStudyPrefs();
  const [open, setOpen] = useState(false);
  const Icon = KIND_ICON[p.sound], none = p.sound === "none";
  const name = { radio: p.station?.name ?? "Choose a Station", playlist: p.playlist?.name ?? "Choose a Playlist", ambience: p.order === "one" ? mixById(p.mix)?.name : p.order === "turn" ? "All in Turn" : "Shuffle", none: "No Sound" }[p.sound];
  const change = (o: boolean) => {
    setOpen(o);
    if (o) return openList();
    // The station heard as the list closes joins your stations.
    const { station, stations, sound } = useStudyPrefs.getState();
    if (sound === "radio" && station && !stations.some((s) => s.id === station.id)) setStudyPrefs({ stations: [...stations, station] });
    closeList();
  };
  return (
    <Box title="Sound">
      <div role="radiogroup" aria-label="Sound" className="grid grid-cols-4 gap-2">
        {KINDS.map(({ id, name: label }) => {
          const I = KIND_ICON[id];
          return (
            <button key={id} type="button" role="radio" aria-checked={p.sound === id} data-on={p.sound === id ? "" : undefined} onClick={() => chooseKind(id)} className="study-tile flex min-w-0 flex-col items-center gap-1.5 py-2.5 text-xs">
              <I aria-hidden className="size-4" />
              <span className="max-w-full truncate">{label}</span>
            </button>
          );
        })}
      </div>
      <Popover open={open} onOpenChange={change}>
        <PopoverTrigger asChild>
          <button type="button" disabled={none} aria-label={`Change ${none ? "sound" : name}`} className="mt-2 flex min-h-11 w-full min-w-0 cursor-pointer items-center gap-3 border-b border-border text-left text-sm focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-default disabled:opacity-50">
            <Icon aria-hidden className="size-4 shrink-0" />
            <span className="min-w-0 flex-1 truncate">{name}</span>
            <ChevronDown aria-hidden className="size-4 shrink-0" />
          </button>
        </PopoverTrigger>
        <PopoverContent side="top" align="center" className="w-88 max-w-[calc(100vw-2rem)]">
          {p.sound === "radio" ? <RadioList /> : p.sound === "playlist" ? <Playlists /> : <MixList />}
        </PopoverContent>
      </Popover>
      <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
        <Bell aria-hidden className="size-4 shrink-0" />
        <span className="min-w-0 flex-1">Bell After Each Round</span>
        <Switch size="sm" aria-label="Bell After Each Round" checked={p.bell} onCheckedChange={(bell) => setStudyPrefs({ bell })} />
      </label>
    </Box>
  );
}
