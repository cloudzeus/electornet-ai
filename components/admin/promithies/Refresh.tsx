"use client";
import { useState, useTransition } from "react";
import { RefreshCw } from "lucide-react";
import { refreshFromSoftone } from "@/app/admin/(shell)/promithies/actions";
import { btn } from "@/components/synergaton/ui";

export function Refresh() {
  const [msg, setMsg] = useState<{ ok: boolean; message: string } | null>(null);
  const [busy, start] = useTransition();
  return (
    <div data-help="suppliers.refresh" className="grid justify-items-end gap-1">
      <button type="button" disabled={busy} onClick={() => start(async () => { setMsg(null); setMsg(await refreshFromSoftone()); })} className={btn("secondary")}><RefreshCw className={`size-4 ${busy ? "animate-spin motion-reduce:animate-none" : ""}`} aria-hidden />{busy ? "Διαβάζω το SoftOne, έως 1 λεπτό" : "Διάβασε ξανά από SoftOne"}</button>
      <p role="status" className={`m-0 text-[length:var(--fs-14)] ${msg?.ok ? "text-eu-green" : "text-[#b3261e]"}`}>{msg?.message}</p>
    </div>
  );
}
