// Switch off the Electron features the desktop app never uses, in the bundled binary itself (Electron fuses), so they
// cannot be turned on from outside either: running the binary as plain Node, NODE_OPTIONS, the inspector flags and
// file:// pages' extra rights. The app loads its page from its own backend over http://127.0.0.1 and starts the
// backend with Python, so none of them is needed.
// Usage: node desktop/fuses.mjs <path to the electron binary> (packaging/build-desktop.sh runs it)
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
