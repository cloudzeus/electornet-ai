"use client";

import { useEffect, useState } from "react";
import { Check, CircleAlert, History, Loader2 } from "lucide-react";
import { ago } from "@/lib/catalog/import-hub/draft-core";
import type { DraftMatch, DraftStatus } from "./useImportDraft";

const btn = "inline-flex items-center justify-center gap-1.5 rounded-full px-4 min-h-11 md:min-h-9 font-bold text-[length:var(--fs-14)] transition-colors";

/** Κάτω από τα βήματα του οδηγού: «Αποθηκεύτηκε · πριν 3″», ή η ερώτηση για δουλειά που υπάρχει ήδη στο ίδιο αρχείο. */
export function DraftBar({ status, match, onResume, onFresh }: { status: DraftStatus; match: DraftMatch | null; onResume: () => void; onFresh: () => void }) {
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 15_000); return () => clearInterval(t); }, []);

  if (match) return (
    <div data-help="foreign.draft" role="status" className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-eu-blue/30 bg-eu-chip px-3 py-2">
      <History className="size-5 text-eu-blue shrink-0" aria-hidden />
      <p className="m-0 min-w-0 flex-1 text-eu-navy text-[length:var(--fs-14)]">
        <b>Υπάρχει δουλειά σε εξέλιξη για αυτό το αρχείο</b> (βήμα {Math.min(match.step, 3)}, {ago(match.updatedAt)}{match.updatedBy ? ` · ${match.updatedBy}` : ""}). Μέχρι να διαλέξεις, δεν σώζεται τίποτα.
      </p>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={onResume} className={`${btn} bg-eu-navy text-white hover:bg-eu-blue`}>Συνέχεια</button>
        <button type="button" onClick={onFresh} className={`${btn} border-2 border-eu-navy text-eu-navy hover:bg-white`}>Ξεκίνα από την αρχή</button>
      </div>
    </div>
  );
  return (
    <p data-help="foreign.draft" role="status" aria-live="polite" className="m-0 flex items-center justify-end gap-1.5 min-h-6 text-[length:var(--fs-13)] font-bold">
      {status.kind === "saving" && <><Loader2 className="size-4 animate-spin text-eu-ink-3" aria-hidden /><span className="text-eu-ink-3">Αποθηκεύεται…</span></>}
      {status.kind === "saved" && <><Check className="size-4 text-eu-green" aria-hidden /><span className="text-eu-green">Αποθηκεύτηκε · {ago(status.at)}</span><span className="sr-only">— η δουλειά συνεχίζεται από τη λίστα «Σε εξέλιξη» του Κέντρου εισαγωγής</span></>}
      {status.kind === "error" && <><CircleAlert className="size-4 text-eu-red" aria-hidden /><span className="text-eu-red">Δεν αποθηκεύτηκε: {status.message} Θα ξαναδοκιμάσει στην επόμενη αλλαγή.</span></>}
    </p>
  );
}
