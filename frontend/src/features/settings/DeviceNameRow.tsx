import { useState } from "react";
import { Input, SettingsRow } from "my-you-eye";
import { desktop } from "@/app/desktop";
import { useConfig } from "@/app/configStore";
import { defaultName, deviceName, setDeviceName } from "@/features/player/device";
import { reconnectShared } from "@/features/player/shared";
import { Desc } from "./Desc";

/** Account holds the device name when sign-in is on (next to the signed-in devices); Display holds it otherwise. */
export function useDeviceNameInAccount() {
  return !!useConfig((s) => s.config?.auth?.enabled) && !desktop;
}

/** This device's name in the device list of every player. */
export function DeviceNameRow() {
  const [name, setName] = useState(() => (deviceName() === defaultName() ? "" : deviceName()));
  return (
    <SettingsRow label="This Device's Name" description={<Desc>Shown in every player&apos;s device list.</Desc>}>
      <Input
        size="sm" aria-label="This device's name" placeholder={defaultName()} value={name}
        onChange={(e) => setName(e.target.value)}
        onBlur={() => { setDeviceName(name); reconnectShared(); }}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
      />
    </SettingsRow>
  );
}
