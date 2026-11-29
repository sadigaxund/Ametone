import { SettingsSection } from "my-you-eye";
import { SettingRow } from "./SettingRow";

/** Preview rendering: the size of the chunk cache (oldest chunks are removed beyond it). */
export function PreviewSection() {
  return (
    <SettingsSection title="Preview" description="Effect previews are rendered in short chunks and kept for replay and seeking.">
      <SettingRow settingKey="preview_cache_gb" />
    </SettingsSection>
  );
}
