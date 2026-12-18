"use client";
import { useState, useTransition } from "react";
import { RefreshCw } from "lucide-react";
import { refreshFromSoftone } from "@/app/admin/(shell)/promithies/actions";
import { focusRing } from "@/components/synergaton/ui";

export function Refresh() {
  const [msg, setMsg] = useState<{ ok: boolean; message: string } | null>(null);
  const [busy, start] = useTransition();
  return (
    <div data-help="suppliers.refresh" className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[length:var(--fs-11)]">
      <button type="button" disabled={busy} onClick={() => start(async () => { setMsg(null); setMsg(await refreshFromSoftone()); })} className={`inline-flex min-h-7 items-center gap-1.5 font-semibold text-eu-blue underline underline-offset-2 disabled:opacity-60 ${focusRing}`}><RefreshCw className={`size-3.5 ${busy ? "animate-spin motion-reduce:animate-none" : ""}`} aria-hidden />{busy ? "Διαβάζω το SoftOne…" : "Διάβασε ξανά προμηθευτές και email από το SoftOne"}</button>
      <span role="status" className={msg?.ok ? "text-eu-green" : "text-[#b3261e]"}>{msg?.message}</span>
    </div>
  );
}
