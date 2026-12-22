import { EllipsisVertical } from "lucide-react";
import { Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, SettingsRow, Tooltip } from "my-you-eye";
import { useAway } from "@/api/away";
import { isPhoneLibrary, isProcessing } from "@/api/server";
import { confirm } from "@/app/confirm";
import { openConnect, switchToPhoneLibrary } from "@/app/connect";
import { AppAddresses } from "./AppAddresses";
import { Desc } from "./Desc";

/** Settings › Library › Server in the Android app: Connect, or the connected server's addresses with a menu for Change
 *  Server and Disconnect. */
export function ServerRow() {
  const away = useAway((s) => s.away);
  const only = isProcessing(), none = isPhoneLibrary() && !only;
  const leave = () =>
    void confirm({
      title: "Disconnect from the server?",
      description: only ? "Import goes back to this phone's files only. Your library stays as it is." : "The app plays your Music Folder then. The server keeps its library, and you can connect again any time.",
      confirmLabel: "Disconnect",
    }).then((ok) => { if (ok) switchToPhoneLibrary(); });
  if (none) {
    return (
      <SettingsRow label="Server" controlWidth="auto" description={<Desc>Not Connected</Desc>}>
        <Button variant="secondary" size="sm" onClick={openConnect}>Connect</Button>
      </SettingsRow>
    );
  }
  const note = [away && "Can't be reached.", only && "For imports and effects only."].filter(Boolean).join(" ");
  return (
    <AppAddresses
      title="Server" info="The addresses of your server. The first that answers is used." note={note || undefined}
      menu={
        <DropdownMenu>
          <Tooltip content="Server actions">
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label="Server actions"><EllipsisVertical aria-hidden /></Button>
            </DropdownMenuTrigger>
          </Tooltip>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={openConnect}>Change Server</DropdownMenuItem>
            <DropdownMenuItem destructive onSelect={leave}>Disconnect</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      }
    />
  );
}
