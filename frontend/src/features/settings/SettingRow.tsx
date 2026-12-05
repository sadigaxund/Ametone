import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { RotateCcw } from "lucide-react";
import { Button, Input, SettingsRow, Tooltip } from "my-you-eye";
import { getSettings, patchSettings, settingsKey } from "@/api";
import { toastError, toastInfo } from "@/app/toast";
import { Desc } from "./Desc";
import { InfoLabel } from "./InfoLabel";

interface Props {
  /** Key in `GET /settings` (settings.py SPECS). */
  settingKey: string;
  /** After a saved change (e.g. refetch what depends on it). */
  onSaved?: () => void;
  /** Overrides the backend's label and help, where the same setting means something more specific. */
  label?: string;
  help?: string;
  /** One-line 12 px description (the reworked Settings page). */
  short?: boolean;
  /** The longer explanation, behind an (i) by the label (settings rule D2). */
  info?: string;
}

/**
 * One numeric runtime setting as a Settings row: a number field that saves on Enter or when it loses focus, and a
 * reset to the default. A setting fixed by an environment variable is shown read-only with the variable's name.
 */
export function SettingRow({ settingKey, onSaved, label: labelOverride, help: helpOverride, short, info }: Props) {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: settingsKey, queryFn: getSettings });
  const [draft, setDraft] = useState<string | null>(null);
  const found = data?.settings.find((x) => x.key === settingKey);
  if (!found || found.kind !== "number") return null; // a numeric row; text settings get their own control
  const s = { ...found, label: labelOverride ?? found.label, help: helpOverride ?? found.help };

  const save = async (value: number | null) => {
    try {
      qc.setQueryData(settingsKey, await patchSettings({ [s.key]: value }));
      onSaved?.();
      toastInfo(
        value === null
          ? `${s.label} reset to ${s.default} ${s.unit}`
          : `${s.label} set to ${value} ${s.unit}`,
      );
    } catch (e) {
      toastError(e instanceof Error ? e.message : String(e));
    } finally {
      setDraft(null);
    }
  };
  const commit = () => {
    if (draft === null) return;
    const v = Number(draft);
    if (draft.trim() === "" || !Number.isFinite(v) || v === s.value)
      return setDraft(null);
    void save(v);
  };

  const locked = s.locked ? `Set by the ${s.env} environment variable.` : "";
  const more = [info, locked].filter(Boolean).join(" ");
  const description = short ? s.help : [s.help, locked].filter(Boolean).join(" ");
  return (
    <SettingsRow
      label={short && more ? <InfoLabel info={more}>{s.label}</InfoLabel> : s.label}
      description={short ? <Desc>{description}</Desc> : description}
    >
      <div className="flex w-full items-center gap-2 sm:justify-end">
        {/* A reset slot on every row, to the field's left so every control ends on the same edge; the icon shows while the value differs from the default. */}
        <span className="grid size-8 shrink-0 place-items-center">
          {!s.locked && s.value !== s.default && (
            <Tooltip content={`Back to ${s.default} ${s.unit}`}>
              <Button type="button" variant="ghost" size="icon-sm" aria-label={`Reset ${s.label} to ${s.default} ${s.unit}`} onClick={() => void save(null)}>
                <RotateCcw aria-hidden />
              </Button>
            </Tooltip>
          )}
        </span>
        <div className="w-28">
          <Input
            size="sm"
            type="number"
            inputMode="decimal"
            aria-label={`${s.label} in ${s.unit}`}
            min={s.min}
            max={s.max}
            step={0.5}
            value={draft ?? String(s.value)}
            disabled={s.locked}
            trailing={<span className="text-xs text-muted">{s.unit}</span>}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === "Enter") commit();
              if (e.key === "Escape") setDraft(null);
            }}
          />
        </div>
      </div>
    </SettingsRow>
  );
}
