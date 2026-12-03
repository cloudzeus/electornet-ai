/** Ιστορικό εκτελέσεων — καθαρά κείμενα της λίστας (κατάσταση αναίρεσης, «πότε» σε ώρα Αθήνας). */
export type RunTone = "ok" | "part" | "done" | "none";

const TZ = "Europe/Athens";
const dayOf = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: TZ });
const shortDay = (d: Date) => d.toLocaleDateString("el-GR", { day: "numeric", month: "numeric", timeZone: TZ });

/** Οι εκτελέσεις του χρονοπρογραμματισμού XML (όνομα εργασίας «XML · <προμηθευτής>»): φαίνονται, αλλά δεν αναιρούνται. */
export const XML_JOB_PREFIX = "XML · ";
/** Το όνομα μιας εκτέλεσης — ίδιος κανόνας για λίστα και server: πρώτα το `ImportJob.fileName` (κάθε XML έχει), μετά των
 *  γραμμών του ιστορικού (template / απενεργοποίηση δεν έχουν ImportJob· η έγκριση νέων γράφει γραμμές χωρίς όνομα). */
export const runName = (jobFileName: string | null | undefined, writeFileName: string | null | undefined) => jobFileName ?? writeFileName ?? null;
export const isAutoRun = (fileName: string | null | undefined) => !!fileName?.startsWith(XML_JOB_PREFIX);
export const AUTO_NO_UNDO = "Οι αυτόματες εισαγωγές XML δεν αναιρούνται από εδώ: η επόμενη ενημέρωση του feed θα τις ξανάγραφε.";

export function runStatus(r: { fields: number; undone: number; undoneAt: string | null; auto?: boolean }): { tone: RunTone; text: string; action: string | null } {
  if (r.auto) return { tone: "none", text: "Αυτόματη εισαγωγή XML", action: null };
  if (!r.fields) return { tone: "none", text: "Τίποτα για αναίρεση", action: null };
  if (!r.undone) return { tone: "ok", text: "Μπορεί να αναιρεθεί", action: "Επαναφορά" };
  if (r.undone >= r.fields) return { tone: "done", text: `Αναιρέθηκε${r.undoneAt ? ` ${shortDay(new Date(r.undoneAt))}` : ""}`, action: null };
  return { tone: "part", text: `Αναιρέθηκε εν μέρει · ${r.undone.toLocaleString("el-GR")} από ${r.fields.toLocaleString("el-GR")}`, action: "Επαναφορά υπολοίπων" };
}

export function whenLabel(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const time = d.toLocaleTimeString("el-GR", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: TZ });
  const day = dayOf(d), today = dayOf(now), yesterday = dayOf(new Date(now.getTime() - 86_400_000));
  return `${day === today ? "Σήμερα" : day === yesterday ? "Χθες" : shortDay(d)} ${time}`;
}
