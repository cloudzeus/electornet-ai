import { AlertTriangle, Check } from "lucide-react";
import { erpDocNo, orderNum01, type ErpLogEntry } from "@/lib/softone/order-doc-core";
import { CopyValue } from "@/components/admin/settings/ui";
import { AccordionItem } from "@/components/admin/ui/Accordion";
import { Badge, dateTime, eur } from "@/components/admin/orders/ui";
import { dmy } from "@/components/admin/orders/chain/meta";

/**
 * Ο αριθμός του παραστατικού όπως φαίνεται ΜΕΣΑ στο SoftOne («PES 83»), με αντιγραφή. Το FINDOC είναι εσωτερικό id που το
 * προσωπικό δεν βλέπει στο ERP — φαίνεται μόνο όσο ο αριθμός δεν έχει διαβαστεί, και μέσα στις απαντήσεις από κάτω.
 */
export function ErpDocNo({ docNo, findoc, orderNumber }: { docNo: string | null; findoc: string; orderNumber: string }) {
  return (
    <div data-help="order.erp.docno">
      <CopyValue label="Αριθμός παραστατικού στο SoftOne" value={docNo ?? `FINDOC ${findoc}`}
        help={docNo
          ? <>Ο δικός του αριθμός της σειράς (το SoftOne δεν κρατά τον αριθμό της παραγγελίας μας εδώ) — με αυτόν τον βρίσκεις στο ERP. Αλλιώς ψάξε τον αριθμό μας στο πεδίο NUM01: <span className="font-mono select-all">{orderNum01(orderNumber) ?? orderNumber}</span></>
          : "Ο αριθμός της σειράς δεν έχει διαβαστεί ακόμη από το SoftOne — αυτό είναι το εσωτερικό του id (FINDOC), δεν φαίνεται στις οθόνες του ERP."} />
    </div>
  );
}

const num = (v: unknown) => { const x = Number(String(v ?? "").replace(",", ".")); return Number.isFinite(x) ? x : null; };

/**
 * Μετατρέπει την ωμή απάντηση του SoftOne (JSON) σε μία πρόταση στα ελληνικά. Οι απαντήσεις των getTable/calculate βγαίνουν
 * ήδη περιγραφικές από το ίδιο το `lib/softone/order-doc.ts` — εδώ μετατρέπονται μόνο οι ωμές (setData/getData), αλλιώς
 * μένει το αρχικό κείμενο. Σκοπός: να διαβάζεται η ιστορία χωρίς να ξέρει κανείς τι σημαίνει FINCODE/SERIESNUM/FINDOC.
 */
function describeLogEntry(step: string, text: string): string {
  let parsed: Record<string, unknown>;
  try { parsed = JSON.parse(text); } catch { return text; }
  if (typeof parsed !== "object" || parsed === null) return text;

  if (step.startsWith("Ανάγνωση του παραστατικού")) {
    if (parsed.success === false) return `Δεν ήταν δυνατή η ανάγνωση του παραστατικού από το SoftOne${parsed.error ? `: ${parsed.error}` : "."}`;
    const docNo = erpDocNo(parsed.FINCODE, parsed.SERIESNUM);
    const date = typeof parsed.TRNDATE === "string" ? dmy(parsed.TRNDATE) : null;
    const sum = num(parsed.SUMAMNT);
    const series = String(parsed.SERIES ?? "").split("|")[0] || "—";
    return `Το SoftOne επιβεβαιώνει το παραστατικό: αριθμός «${docNo ?? `FINDOC ${parsed.FINDOC}`}», σειρά ${series}${date ? `, ημερομηνία ${date}` : ""}${sum != null ? `, σύνολο ${eur(sum)}` : ""}.`;
  }
  if (step.startsWith("Νέα καρτέλα πελάτη")) {
    if (parsed.ok === false) return `Η καρτέλα πελάτη δεν άνοιξε στο SoftOne${parsed.error ? `: ${parsed.error}` : "."}`;
    return `Άνοιξε νέα καρτέλα πελάτη στο SoftOne: κωδικός ${parsed.code ?? "—"} (TRDR ${parsed.trdr ?? "—"}).`;
  }
  if (step.startsWith("Εγγραφή του παραστατικού")) {
    if (parsed.success === false) return `Το SoftOne αρνήθηκε το παραστατικό${parsed.error ? `: ${parsed.error}` : parsed.errorcode != null ? ` (κωδικός σφάλματος ${parsed.errorcode})` : "."}`;
    const warn = typeof parsed.message === "string" ? parsed.message.replace(/[\n\r]+/g, " ").trim() : "";
    return `Το SoftOne αποθήκευσε το παραστατικό (εσωτερικό αριθμό FINDOC ${parsed.id ?? "—"}).${warn ? ` Προειδοποίηση του SoftOne: «${warn}»` : ""}`;
  }
  return text;
}

/** Τι απάντησε το SoftOne σε κάθε βήμα κάθε αποστολής (ErpSync.log), σε απλά ελληνικά. Ανοιχτό όταν η αποστολή απέτυχε. */
export function ErpLog({ log, failed }: { log: unknown; failed: boolean }) {
  const rows = (Array.isArray(log) ? log : []) as ErpLogEntry[];
  if (!rows.length) return null;
  return (
    <div data-help="order.erp.log" className="print:hidden min-w-0">
      <AccordionItem title="Τι απάντησε το SoftOne, βήμα προς βήμα" summary={`${rows.length} ${rows.length === 1 ? "βήμα" : "βήματα"} · τελευταίο ${dateTime(rows[rows.length - 1].at)}`} defaultOpen={failed}
        badge={rows.some((e) => !e.ok) ? <Badge tone="bad">με σφάλμα</Badge> : <Badge tone="good">όλα εντάξει</Badge>}>
        <ol className="m-0 p-0 list-none grid gap-2">
          {rows.map((e, i) => (
            <li key={i} className="grid gap-1 min-w-0 text-[length:var(--fs-12)]">
              <span className="flex flex-wrap items-start gap-x-1.5 min-w-0">
                {e.ok ? <Check className="size-3.5 mt-0.5 shrink-0 text-eu-green" aria-hidden /> : <AlertTriangle className="size-3.5 mt-0.5 shrink-0 text-eu-red" aria-hidden />}
                <span className="font-bold text-eu-ink min-w-0 break-words grow basis-44">{e.step}<span className="sr-only">{e.ok ? ": εντάξει" : ": σφάλμα"}</span></span>
                <span className="text-eu-muted whitespace-nowrap tabular-nums pl-5">{dateTime(e.at)}</span>
              </span>
              <p className={`m-0 rounded-lg border px-2 py-1.5 break-words ${e.ok ? "bg-eu-surface border-eu-line text-eu-ink-2" : "bg-eu-red/5 border-eu-red/20 text-eu-ink"}`}>{describeLogEntry(e.step, e.text)}</p>
            </li>
          ))}
        </ol>
      </AccordionItem>
    </div>
  );
}
