import { useEffect, useState } from "react";
import { Button, SettingsRow } from "my-you-eye";
import { pairCode } from "@/api";
import { toastFail } from "@/app/toastFail";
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
  return (
    <SettingsRow
      label={<InfoLabel info="On the other device choose Use a Code when it asks to sign in, type this server's address and the code. It works once, for 5 minutes.">Connect a Device</InfoLabel>}
      controlWidth="auto"
      description={<Desc>{live ? `Type it on the other device. Ends in ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}.` : "Sign in a phone with a code."}</Desc>}
    >
      <span className="flex items-center gap-3">
        {live && <span className="font-mono text-lg font-semibold tracking-widest tabular-nums" aria-label={`Code ${code.code.split("").join(" ")}`}>{code.code}</span>}
        <Button variant="secondary" size="sm" onClick={() => void get()}>{live ? "New Code" : "Show a Code"}</Button>
      </span>
    </SettingsRow>
  );
}
