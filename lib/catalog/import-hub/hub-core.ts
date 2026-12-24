import type { FileKind } from "@/lib/data-import/detect";

/** Κέντρο εισαγωγής (Euronics) — καθαρές αποφάσεις: τι λέει η κάρτα αναγνώρισης και σε ποιον οδηγό συνεχίζει κάθε σκοπός. */
export type HubIntent = "upsert" | "fill" | "deactivate";
export type Check = { tone: "ok" | "info" | "warn"; text: string };
export type EnrichChoice = { icecat: boolean; eprel: boolean };
/** Ίδιο όριο στο ανέβασμα του Κέντρου (FileDrop) και στο route αναγνώρισης· 15 MB = το αυστηρότερο όριο των οδηγών που ακολουθούν. */
export const HUB_MAX_MB = 15;

const BASE = "/admin/catalog/templates";

/**
 * **Ο κανόνας, με τα ίδια λόγια σε κάθε οθόνη.** Ο χειριστής τον ρωτά σε κάθε αρχείο· αν τον διαβάζει αλλιώς κάθε φορά,
 * δεν τον μαθαίνει ποτέ. Λέγεται μία φορά ανά οθόνη, ποτέ δύο.
 */
export const RULE = "Όσα προϊόντα δεν υπάρχουν στο SoftOne, δημιουργούνται. Σε όσα υπάρχουν ήδη, συμπληρώνονται μόνο τα άδεια πεδία. Τίποτα δεν σβήνεται.";

/**
 * Πού συνεχίζει: απενεργοποίηση → οδηγός απενεργοποίησης· template → η «Εισαγωγή» των templates (μέχρι την προεπισκόπηση
 * του Task 13)· ξένο ή λίστα κλειδιών → οδηγός ξένου Excel. Το αρχείο το βρίσκει ο οδηγός με το `hub` (token του `handOff`).
 */
export function hubTarget(kind: FileKind["kind"], intent: HubIntent, hub: string, enrich: EnrichChoice): string {
  const q = new URLSearchParams({ hub });
  if (intent === "deactivate") return `${BASE}/apenergopoiisi?${q}`;
  q.set("intent", intent);
  q.set("enrich", JSON.stringify(enrich));
  return kind === "template" ? `${BASE}?${q}` : `${BASE}/import?${q}`;
}

const date = (iso: string) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? null : d.toLocaleDateString("el-GR", { day: "numeric", month: "numeric", timeZone: "Europe/Athens" }); };
const n = (x: number, one: string, many: string) => `${x.toLocaleString("el-GR")} ${x === 1 ? one : many}`;

/** Τα κείμενα της κάρτας αναγνώρισης — μόνο ό,τι ξέρουμε από το ίδιο το αρχείο (καμία κλήση SoftOne). */
export function detectedCard(k: FileKind, saved: { name: string } | null): { title: string; meta: string; memory?: string; checks: Check[]; next: string } {
  if (k.kind === "template") {
    const when = date(k.generatedAt);
    const info: Record<typeof k.sub, string> = {
      existing: `Template υπαρχόντων ειδών${when ? `, βγήκε ${when}: αν κάτι άλλαξε στο SoftOne από τότε, θα το δεις στον έλεγχο` : ""}`,
      new: "Template νέων ειδών",
      media: "Template φωτογραφιών και βίντεο: ανεβαίνουν στη βιβλιοθήκη, τα στοιχεία των ειδών δεν αλλάζουν",
    };
    return {
      title: "Δικό μας template",
      meta: [k.brand, k.groups.length ? n(k.groups.length, "ομάδα", "ομάδες") : null, n(k.rows, "είδος", "είδη"), when ? `βγήκε ${when}` : null].filter(Boolean).join(" · "),
      checks: [{ tone: "ok", text: "Έχει το κρυφό φύλλο που βάζουμε εμείς στα templates" }, { tone: "info", text: info[k.sub] }],
      next: k.sub === "media" ? "Επόμενο: έλεγχος αρχείου. Ανεβαίνουν μόνο φωτογραφίες, banners και βίντεο — κανένα είδος δεν δημιουργείται ούτε αλλάζει." : "Επόμενο: τι θα γίνει, μετά έλεγχος αρχείου. Δεν χρειάζεται αντιστοίχιση στηλών.",
    };
  }
  if (k.kind === "keys") return {
    title: "Λίστα κωδικών",
    meta: `${n(k.rows, "γραμμή", "γραμμές")} → προτείνεται απενεργοποίηση`,
    checks: [{ tone: "ok", text: `Μόνο στήλες κωδικών («${k.keyColumn}»). Καμία περιγραφή ή τιμή` }, { tone: "info", text: "Ποιο είδος είναι κάθε γραμμή και τι είναι σήμερα το βλέπεις στο επόμενο βήμα, πριν αλλάξει οτιδήποτε" }],
    next: "Αν ήθελες κάτι άλλο από απενεργοποίηση, το αλλάζεις στο επόμενο βήμα.",
  };
  const sheet = k.sheets.length === 1 ? `φύλλο «${k.sheets[0]}»` : n(k.sheets.length, "φύλλο", "φύλλα");
  return {
    title: "Excel προμηθευτή",
    meta: `${n(k.rows, "γραμμή", "γραμμές")} · ${sheet}`,
    ...(saved ? { memory: `Το έχω ξαναδεί: θα εφαρμόσω την αντιστοίχιση «${saved.name}».` } : {}),
    checks: [
      ...(k.vertical ? [{ tone: "ok" as const, text: `Κάθετος κατάλογος: κάθε προϊόν ήταν μια λίστα «χαρακτηριστικό — τιμή». Το γύρισα σε πίνακα: ${n(k.vertical.products, "προϊόν", "προϊόντα")}, ${n(k.vertical.labels, "χαρακτηριστικό", "χαρακτηριστικά")} ως στήλες` }] : []),
      { tone: "ok", text: `Οι τίτλοι των στηλών είναι στη γραμμή ${k.headerRow + 1}` },
      ...(saved ? [] : [{ tone: "info" as const, text: "Πρώτη φορά με αυτές τις στήλες: θα σου προτείνω τι είναι η καθεμία στο βήμα «Στήλες»" }]),
    ],
    next: "Επόμενο: τι θα γίνει, στήλες, προεπισκόπηση.",
  };
}
