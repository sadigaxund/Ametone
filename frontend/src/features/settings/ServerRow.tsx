import { Button, SettingsRow } from "my-you-eye";
import { useAway } from "@/api/away";
import { isPhoneLibrary, isProcessing, serverLink } from "@/api/server";
import { confirm } from "@/app/confirm";
import { openConnect, switchToPhoneLibrary } from "@/app/connect";
import { Desc } from "./Desc";

/** Settings › Library › Server in the Android app: whether a server is connected, with Connect, or Change
 *  Server and Disconnect. */
export function ServerRow() {
  const away = useAway((s) => s.away);
  const only = isProcessing(), none = isPhoneLibrary() && !only;
  const host = serverLink().base.replace(/^https?:\/\//, "");
  const [dot, state] = none ? ["bg-muted", "Not Connected"] : away ? ["bg-warning", "Can't be reached"] : ["bg-success", "Connected"];
  const leave = () =>
    void confirm({
      title: "Disconnect from the server?",
      description: only ? "Import goes back to this phone's files only. Your library stays as it is." : "The app plays your Music Folder then. The server keeps its library, and you can connect again any time.",
      confirmLabel: "Disconnect",
    }).then((ok) => { if (ok) switchToPhoneLibrary(); });
  return (
    <SettingsRow
      label="Server" controlWidth="auto"
      description={
        <span className="block">
          <span className="flex items-center gap-1.5 text-xs"><span aria-hidden className={`size-1.5 shrink-0 rounded-full ${dot}`} />{state}</span>
          {!none && <Desc>{host}</Desc>}
          {only && <Desc>For imports and effects only.</Desc>}
        </span>
      }
    >
      {none ? <Button variant="secondary" size="sm" onClick={openConnect}>Connect</Button> : (
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" size="sm" onClick={openConnect}>Change Server</Button>
          <Button variant="secondary" size="sm" onClick={leave}>Disconnect</Button>
        </div>
      )}
    </SettingsRow>
  );
}
