import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Input, SettingsRow } from "my-you-eye";
import { getSettings, patchSettings, settingsKey } from "@/api";
import { useIsAdmin } from "@/app/configStore";
import { toastError, toastInfo } from "@/app/toast";
import { serverSaid } from "@/app/toastFail";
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
  const admin = useIsAdmin(); // the server takes settings from admins only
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
      // toast-passthrough: the server says which value it refuses and the range
      toastError(serverSaid(e, "Could not change that setting"));
    } finally {
      setDraft(null);
    }
  };
  const commit = () => {
    if (draft === null) return;
    const v = Number(draft);
    if (draft.trim() === "" || !Number.isFinite(v) || v === s.value)
      return setDraft(null);
    if ((s.min != null && v < s.min) || (s.max != null && v > s.max)) {
      toastError(`${s.label}: between ${s.min ?? 0} and ${s.max} ${s.unit}`);
      return setDraft(null);
    }
    void save(v);
  };

  const locked = s.locked ? `Set by the ${s.env} environment variable.` : "";
  // The default lives in the (i) hint (owner, 2026-12-05: no reset button); typing it is the reset.
  const more = [info, `Default: ${s.default} ${s.unit}.`, locked].filter(Boolean).join(" ");
  const description = short ? s.help : [s.help, locked].filter(Boolean).join(" ");
  return (
    // A short number field stays beside its label at every width (owner, 2026-12-09: it dropped under on phones).
    <SettingsRow
      label={<InfoLabel info={more}>{s.label}</InfoLabel>}
      description={short ? <Desc>{description}</Desc> : description}
      controlWidth="auto"
    >
      {/* data-short: a number, so it keeps to the name's line on phones (layout A treats text fields as wide). */}
      <div className="flex items-center gap-2" data-short>
        <div className="w-28">
          {/* A plain text field (no spinner arrows; owner, 2026-12-05), checked on commit. */}
          <Input
            size="sm"
            type="text"
            inputMode="decimal"
            aria-label={`${s.label} in ${s.unit}`}
            value={draft ?? String(s.value)}
            disabled={s.locked || !admin}
            trailing={<span className="text-xs text-muted">{s.unit}</span>}
            onChange={(e) => setDraft(e.target.value.replace(/[^0-9.,]/g, "").replace(",", "."))}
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
