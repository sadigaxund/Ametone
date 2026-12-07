import { useState } from "react";
import { Button } from "my-you-eye";
import type { HeaderRow } from "@/components/local/HeaderListEditor";
import { pickAddress } from "@/api/addresses";
import { ExtraHeaders, rowsFromDevice, saveRowsToDevice } from "./ExtraHeaders";

/** One address's Extra Headers in the app's list: kept on this device, the address is checked again when saved. */
export function AddressHeaders({ url, onDone }: { url: string; onDone: () => void }) {
  const [rows, setRows] = useState<HeaderRow[]>(() => rowsFromDevice(url));
  return (
    <div className="flex min-w-0 flex-col gap-2 rounded-ui border border-border p-2">
      <ExtraHeaders rows={rows} onChange={setRows} />
      <div className="flex justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={onDone}>Cancel</Button>
        <Button size="sm" onClick={() => { saveRowsToDevice(url, rows); void pickAddress(); onDone(); }}>Save</Button>
      </div>
    </div>
  );
}
