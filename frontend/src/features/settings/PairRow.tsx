import { useEffect, useState } from "react";
import { Copy } from "lucide-react";
import { Button, Input, SettingsRow } from "my-you-eye";
import { pairCode } from "@/api";
import { toastError, toastInfo } from "@/app/toast";
import { toastFail } from "@/app/toastFail";
import { copyText } from "@/util/copyText";
import { Desc } from "./Desc";
import { InfoLabel } from "./InfoLabel";

/**
 * Settings › Account › Connect a Device (docs/plan.md 15.8): a short code that signs another device (the Android app)
 * into this account without typing the password there. Shown until it ends (5 minutes) or is used.
 */
export function PairRow() {
  const [code, setCode] = useState<{ code: string; expires: number } | null>(null);
  const [now, setNow] = useState(() => Date.now() / 1000);
  useEffect(() => {
    if (!code) return;
    const t = setInterval(() => setNow(Date.now() / 1000), 1000);
    return () => clearInterval(t);
  }, [code]);
  const left = code ? Math.max(0, Math.round(code.expires - now)) : 0;
  const live = code && left > 0;
  const get = async () => {
    try {
      setCode(await pairCode());
      setNow(Date.now() / 1000);
    } catch (e) {
      toastFail("Could not make a code", "Pair code failed", e);
    }
  };
  const copy = (c: string) => copyText(c).then(() => toastInfo("Code copied"), () => toastError("Could not copy, select the code instead"));
  return (
    <SettingsRow
      label={<InfoLabel info="On the other device choose Use a Code when it asks to sign in, type this server's address and the code. It works once, for 5 minutes.">Connect a Device</InfoLabel>}
      controlWidth="auto"
      description={<Desc>{live ? `Type it on the other device. Ends in ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}.` : "Sign in a phone with a code."}</Desc>}
    >
      {/* Mock A (owner, 2026-12-12): the code in a field with its copy button; on a phone the field fills the line. */}
      <span className="flex min-w-0 items-center gap-2">
        {live && (
          <span className="w-44 @max-[36rem]/settings-row:w-auto @max-[36rem]/settings-row:min-w-0 @max-[36rem]/settings-row:flex-1">
            <Input
              readOnly size="sm" aria-label="Code" className="w-full font-mono font-semibold tracking-widest" value={code.code} onFocus={(e) => e.currentTarget.select()}
              trailing={<Button type="button" variant="ghost" size="icon-sm" aria-label="Copy code" onClick={() => void copy(code.code)}><Copy aria-hidden /></Button>}
            />
          </span>
        )}
        <Button variant="secondary" size="sm" className="shrink-0" onClick={() => void get()}>{live ? "New Code" : "Show a Code"}</Button>
      </span>
    </SettingsRow>
  );
}
