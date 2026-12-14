// Switches off Electron features the app does not use, in the binary itself: plain Node mode, NODE_OPTIONS, the inspector
// and extra rights of file:// pages. Usage: node desktop/fuses.mjs <electron binary> (run by build-desktop.sh)
import { flipFuses, FuseVersion, FuseV1Options } from "@electron/fuses";

const bin = process.argv[2];
if (!bin) throw new Error("usage: node desktop/fuses.mjs <electron binary>");
await flipFuses(bin, {
  version: FuseVersion.V1,
  [FuseV1Options.RunAsNode]: false,
  [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,
  [FuseV1Options.EnableNodeCliInspectArguments]: false,
  [FuseV1Options.GrantFileProtocolExtraPrivileges]: false,
});
console.log(`fuses set: ${bin}`);
