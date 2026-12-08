"use client";

import { useState, useTransition } from "react";
import { RefreshCw } from "lucide-react";
import { syncConnectionNow } from "@/app/synergaton/actions";
import { btn, Callout } from "./ui";

/** «Συγχρονισμός τώρα»: τρέχει άμεσα τη λήψη και δείχνει το αποτέλεσμα με απλά λόγια. */
export function SyncNowButton({ connectionId }: { connectionId: string }) {
  const [msg, setMsg] = useState<{ tone: "good" | "bad" | "warn" | "info"; text: string } | null>(null);
  const [pending, start] = useTransition();
  function run() {
    setMsg(null);
    start(async () => {
      const r = await syncConnectionNow(connectionId);
      if (!r.ok) { setMsg({ tone: "bad", text: r.error }); return; }
      const d = r.run;
      setMsg(
        d.outcome === "ok" ? { tone: "good", text: `Ενημερώθηκε: ${d.rowsValid.toLocaleString("el-GR")} προϊόντα, ${d.changes.toLocaleString("el-GR")} αλλαγές.` }
        : d.outcome === "unchanged" ? { tone: "info", text: "Το αρχείο σας δεν έχει αλλάξει από την τελευταία ανάγνωση." }
        : d.outcome === "quarantined" ? { tone: "warn", text: d.error ?? "Η ανάγνωση μπήκε σε καραντίνα — κρατήθηκε η προηγούμενη εικόνα." }
        : { tone: "bad", text: d.error ?? "Ο συγχρονισμός απέτυχε." },
      );
    });
  }
  return (
    <div className="grid gap-2 justify-items-end">
      <button type="button" onClick={run} disabled={pending} className={btn("secondary", "sm")}>
        <RefreshCw className={`size-4 ${pending ? "animate-spin" : ""}`} aria-hidden /> {pending ? "Διαβάζουμε το απόθεμά σας…" : "Συγχρονισμός τώρα"}
      </button>
      {msg && <div className="w-full"><Callout tone={msg.tone}>{msg.text}</Callout></div>}
    </div>
  );
}
