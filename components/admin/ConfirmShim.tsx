"use client";

import { useEffect, useRef, useState } from "react";
import { AlertTriangle } from "lucide-react";

/**
 * Επιβεβαίωση χωρίς το παράθυρο του browser. Ο ενσωματωμένος browser του Claude (και όποιος μπλοκάρει διαλόγους)
 * απαντά μόνος του «Άκυρο» στο confirm(), οπότε δημοσίευση και διαγραφή δεν περνούσαν ποτέ.
 * Εδώ το confirm() ανοίγει δικό μας παράθυρο με «Ναι» / «Άκυρο»: η πρώτη κλήση γυρίζει false και θυμάται ποιο κουμπί
 * πατήθηκε· το «Ναι» ξαναπατά εκείνο το κουμπί και τότε το confirm() γυρίζει true. Κανένα σημείο της διαχείρισης δεν αλλάζει.
 */
export function ConfirmShim() {
  const [msg, setMsg] = useState<string | null>(null);
  const target = useRef<HTMLElement | null>(null);
  const yes = useRef(false);
  useEffect(() => {
    const native = window.confirm;
    let clicked: HTMLElement | null = null;
    const onClick = (e: MouseEvent) => { clicked = e.target instanceof HTMLElement ? e.target : null; };
    document.addEventListener("click", onClick, true);
    window.confirm = (m?: string) => {
      if (yes.current) return true;
      target.current = clicked;
      setMsg(String(m ?? ""));
      return false;
    };
    return () => { window.confirm = native; document.removeEventListener("click", onClick, true); };
  }, []);
  if (msg == null) return null;
  const close = () => setMsg(null);
  const go = () => {
    const el = target.current;
    close();
    if (!el?.isConnected) return; // το κουμπί έφυγε από τη σελίδα: δεν γίνεται τίποτα, ο χρήστης το ξαναπατά
    yes.current = true;
    try { el.click(); } finally { yes.current = false; }
  };
  return (
    <div role="alertdialog" aria-modal="true" aria-label="Επιβεβαίωση" data-help="admin.confirm" className="fixed inset-0 z-[1000] grid place-items-start justify-items-center bg-black/40 p-4 pt-24" onKeyDown={(e) => { if (e.key === "Escape") close(); }}>
      <div className="w-[min(30rem,100%)] rounded-xl border-2 border-eu-amber bg-white p-4 shadow-[var(--shadow-overlay)] grid gap-3">
        <span className="inline-flex items-start gap-2 font-bold text-eu-ink text-[length:var(--fs-15)]"><AlertTriangle className="size-5 shrink-0 text-eu-amber" aria-hidden />{msg}</span>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={close} className="min-h-11 rounded-full border border-eu-line px-4 font-bold text-eu-ink-2 cursor-pointer text-[length:var(--fs-14)]">Άκυρο</button>
          <button type="button" autoFocus onClick={go} className="min-h-11 rounded-full bg-eu-navy px-5 font-bold text-white cursor-pointer text-[length:var(--fs-14)]">Ναι</button>
        </div>
      </div>
    </div>
  );
}
