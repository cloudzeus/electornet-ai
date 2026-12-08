"use client";

import { useEffect, useState } from "react";
import { AlertTriangle } from "lucide-react";

/**
 * Επιβεβαίωση χωρίς το παράθυρο του browser. Ο ενσωματωμένος browser του Claude (και όποιος μπλοκάρει διαλόγους)
 * απαντά μόνος του «Άκυρο» στο confirm(), οπότε δημοσίευση και διαγραφή δεν περνούσαν ποτέ.
 * Εδώ το confirm() γίνεται «πάτα ξανά»: η πρώτη κλήση δείχνει το μήνυμα και γυρίζει false, η δεύτερη ίδια κλήση
 * μέσα σε 8″ γυρίζει true. Έτσι δουλεύουν όλα τα σημεία της διαχείρισης χωρίς αλλαγή στον κώδικά τους.
 */
export function ConfirmShim() {
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    const native = window.confirm;
    let last: { m: string; at: number } | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    window.confirm = (m?: string) => {
      const text = String(m ?? "");
      if (last && last.m === text && Date.now() - last.at < 8000) { last = null; if (timer) clearTimeout(timer); setMsg(null); return true; }
      last = { m: text, at: Date.now() };
      setMsg(text);
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => { last = null; setMsg(null); }, 8000);
      return false;
    };
    return () => { window.confirm = native; if (timer) clearTimeout(timer); };
  }, []);
  if (!msg) return null;
  return (
    <div role="alert" data-help="admin.confirm" className="fixed inset-x-0 bottom-4 z-[100] mx-auto w-[min(34rem,calc(100vw-2rem))] rounded-xl border-2 border-eu-amber bg-white px-4 py-3 shadow-[var(--shadow-overlay)] grid gap-1">
      <span className="inline-flex items-start gap-2 font-bold text-eu-ink text-[length:var(--fs-14)]"><AlertTriangle className="size-5 shrink-0 text-eu-amber" aria-hidden />{msg}</span>
      <span className="text-eu-ink-2 text-[length:var(--fs-13)]">Πάτα ξανά το ίδιο κουμπί για να γίνει. Αν δεν το πατήσεις, δεν αλλάζει τίποτα.</span>
    </div>
  );
}
