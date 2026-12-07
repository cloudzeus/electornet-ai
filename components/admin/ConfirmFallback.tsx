"use client";
import { useEffect, useState } from "react";

/**
 * Μερικά περιβάλλοντα (π.χ. ενσωματωμένο παράθυρο προεπισκόπησης) δεν δείχνουν το παράθυρο του confirm() και απαντούν
 * μόνα τους «Άκυρο»· τότε καμία διαγραφή ή δημοσίευση της διαχείρισης δεν γίνεται. Το αναγνωρίζουμε από τον χρόνο
 * (άνθρωπος δεν προλαβαίνει να πατήσει Άκυρο σε λίγα ms) και ζητάμε δεύτερο πάτημα του ίδιου κουμπιού ως επιβεβαίωση.
 * Σε κανονικό browser το confirm() δουλεύει όπως πάντα.
 */
export function ConfirmFallback() {
  const [ask, setAsk] = useState<string | null>(null);
  useEffect(() => {
    const native = window.confirm.bind(window);
    let pending: { msg: string; at: number } | null = null, timer = 0;
    window.confirm = (message?: string) => {
      const msg = String(message ?? ""), t = performance.now();
      if (pending && pending.msg === msg && t - pending.at < 8000) { pending = null; window.clearTimeout(timer); setAsk(null); return true; }
      const r = native(msg);
      if (r || performance.now() - t > 150) return r;
      pending = { msg, at: t }; setAsk(msg);
      window.clearTimeout(timer); timer = window.setTimeout(() => { pending = null; setAsk(null); }, 8000);
      return false;
    };
    return () => { window.confirm = native; window.clearTimeout(timer); };
  }, []);
  if (!ask) return null;
  return (
    <div role="alert" className="fixed z-[200] left-1/2 -translate-x-1/2 bottom-6 max-w-[min(36rem,calc(100vw-2rem))] rounded-2xl bg-eu-navy text-white px-4 py-3 shadow-[var(--shadow-overlay)] text-[length:var(--fs-14)]">
      <b className="block">Πάτα ξανά το ίδιο κουμπί για επιβεβαίωση</b>
      <span className="block opacity-85">{ask}</span>
    </div>
  );
}
