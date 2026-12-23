import type { CatHow, Source, PreviewRow, RowStatus as PreviewStatus } from "@/lib/data-import";
import { WEB_FLAG_OFF } from "@/lib/softone/web-price-core";
import { previewGroups, addChanges, diffOf, targetsOf, MATCHED, newItemNote, PRICE_LABEL, FLAG_LABEL, SOFTONE, ESHOP } from "@/lib/catalog/supplier-import-preview";
import { gtin14 } from "@/lib/data-import/values";
import { labelKey, normEan, barcodeKey, type ForeignRow, type MatchKind, type FixKey } from "@/lib/catalog/foreign-import/core";
import { parseMoney, priceFrom, type Rounding } from "@/lib/catalog/pricing/markup";
import { NO_CREATE_NOTE } from "@/lib/catalog/supplier-import-core";

/**
 * Σχέδιο εισαγωγής από ξένο Excel — καθαρές αποφάσεις (χωρίς βάση): κατάσταση γραμμής, διπλά νέα είδη, χαρακτηριστικά με
 * τα ονόματα της ομάδας, τιμή από κανόνα markup. Ο server.ts τις τροφοδοτεί με δεδομένα και εκτελεί.
 */
export type RowStatus = "update" | "unchanged" | "new" | "waiting" | "problem";
/** `was`: η τιμή web που έχει ήδη το είδος, όταν η εισαγωγή τη διορθώνει (αλλιώς το είδος δεν είχε τιμή) */
export type ForeignPrice = { cost: number; price: number; rule: string; capped: boolean; margin: number; was?: number };

/**
 * Γράφεται η τιμή; `blank` (προεπιλογή): όταν το είδος δεν έχει τιμή **ή η νέα είναι μεγαλύτερη** — η εισαγωγή διορθώνει
 * προς τα πάνω (ακρίβυνε ο προμηθευτής), ποτέ δεν ρίχνει τιμή μόνη της. `overwrite`: όποτε διαφέρει, και προς τα κάτω.
 */
export function priceApplies(mode: "off" | "blank" | "overwrite", current: number | null | undefined, next: number): boolean {
  if (mode === "off" || !(next > 0)) return false;
  const cur = current != null && current > 0 ? current : null;
  if (cur == null) return true;
  return mode === "overwrite" ? Math.abs(next - cur) >= 0.005 : next - cur >= 0.005;
}
export type ForeignPlanRow = {
  rowNo: number; title: string; status: RowStatus; mtrl?: number; code?: string;
  /** υπάρχον είδος: το όνομα της γραμμής στο αρχείο (δίπλα στο δικό μας) και με ποιο κλειδί βρέθηκε — για να φαίνεται λάθος ταίριασμα */
  fileName?: string; matchedBy?: MatchKind;
  /** πώς βρέθηκε η κατηγορία site ενός νέου είδους χωρίς κατηγορία στο αρχείο: καταρράκτης (μνήμη/διαδρομή/αδελφό/λέξεις) */
  categoryHow?: CatHow | "ai" | "column" | "sheet" | "row";
  /** αβέβαιη πρόταση του καταρράκτη (λέξεις/διαδρομή χωρίς μοναδικό ταίριασμα…): ΔΕΝ εφαρμόζεται — προτείνεται για αποδοχή */
  categoryHint?: { categoryId: string; how: CatHow; why: string; /** υποψήφιες για ρητή επιλογή στην προεπισκόπηση (καλύτερη πρώτη) */ candidates?: { categoryId: string; path: string; kinds: CatHow[] }[] };
  /** υπάρχον είδος με «Εξαίρεση Web» στο SoftOne (MTREXTRA.BOOL04): δεν ανεβαίνει στο site — μένει εκτός εισαγωγής εκτός αν το ζητήσει ο χρήστης */
  webExcluded?: boolean;
  /** ό,τι χρειάζεται η προεπισκόπηση της κάρτας (νέο είδος: από το αρχείο· υπάρχον: η κύρια φωτογραφία του και μετά οι νέες) — του eshop πέρα από τίτλο/τιμή (μάρκα, οι φωτογραφίες του αρχείου με τη σειρά τους — η πρώτη είναι η κύρια) */
  card?: { brand: string; images: string[]; category: string | null; /** υπάρχον είδος: η τιμή web που έχει σήμερα (η κάρτα δείχνει αυτήν όταν η εισαγωγή δεν την αλλάζει) */ current?: number | null };
  /** αλλαγές στο SoftOne («μόνο κενά») — στα νέα είδη τα πεδία που θα μπουν· `source`: η τιμή ήρθε από Icecat / EPREL, όχι από το αρχείο */
  changes: { label: string; from: string; to: string; source?: Source }[];
  /** αλλαγές μόνο στο κατάστημα (π.χ. διαθεσιμότητα προμηθευτή) — γράφονται και με το SoftOne σε αναμονή */
  shop?: { label: string; from: string; to: string }[];
  /** νέα πολυμέσα (υπάρχοντα: όσα δεν έχει ήδη το προϊόν· νέα: όλες οι διευθύνσεις) */
  media: number;
  price?: ForeignPrice;
  /** «Αρχική Τιμή Web» (MTREXTRA.NUM03, η διαγραμμένη) από στήλη του αρχείου· `was` = αυτή που έχει σήμερα το είδος */
  initialPrice?: { price: number; was?: number };
  /** «Εξαίρεση Web» υπάρχοντος είδους που θα αλλάξει (επιλογή του χρήστη): true = κρυφό */
  webFlag?: { from: boolean; to: boolean };
  problem?: string;
  /** γραμμή με πρόβλημα: τα κλειδιά της όπως ήρθαν από το αρχείο, για διόρθωση επί τόπου στην προεπισκόπηση */
  keys?: Partial<Record<FixKey, string>>;
  warnings: string[];
  /** σημειώσεις Icecat / EPREL («Icecat: 14 χαρακτηριστικά, 6 φωτογραφίες», «EPREL: βρέθηκε (μοντέλο X)», «Icecat/EPREL μετά την εκτέλεση») */
  notes?: string[];
};

/** Η «Αρχική Τιμή Web» του SoftOne (MTREXTRA.NUM03) στην προεπισκόπηση και στο ιστορικό. */
export const INITIAL_PRICE_LABEL = "Αρχική τιμή web (διαγραμμένη)";

/** Νέα γραμμή που ο προμηθευτής δηλώνει καταργημένη: δεν γίνεται νέο είδος. */
export const OBSOLETE_NEW = "Καταργημένο από τον προμηθευτή — δεν δημιουργείται";
/** Νέα γραμμή (χωρίς είδος στο SoftOne) που δεν γίνεται είδος: καταργημένη από τον προμηθευτή, ή ο χρήστης διάλεξε «Μόνο συμπλήρωση». Η σημείωση της γραμμής, αλλιώς null. */
export function skipNewNote(supplierStatus: string | undefined | null, noCreate: boolean | undefined): string | null {
  return supplierStatus === "obsolete" ? OBSOLETE_NEW : noCreate ? NO_CREATE_NOTE : null;
}
/** Υπάρχον είδος που ο προμηθευτής δηλώνει καταργημένο: μπαίνει στη λίστα απενεργοποίησης του τελικού βήματος (ποτέ αυτόματα). */
export const OBSOLETE_EXISTING = "Καταργημένο από τον προμηθευτή — προτείνεται απενεργοποίηση στο τελικό βήμα.";

/**
 * Προτεραιότητα: πρόβλημα > (νέο καταργημένο από τον προμηθευτή → καμία αλλαγή) > νέο > αναμονή (SoftOne κλειστό και
 * υπάρχουν στοιχεία ή τιμή) > ενημέρωση > καμία αλλαγή. Οι φωτογραφίες μόνες είναι «ενημέρωση» ακόμη και με κλειστό SoftOne.
 */
export function rowStatus(r: { problem: boolean; mtrl: number | null; changes: number; price: boolean; photos: number; writeOn: boolean; shop?: number; obsolete?: boolean }): RowStatus {
  if (r.problem) return "problem";
  if (r.obsolete && r.mtrl == null) return "unchanged";
  if (r.mtrl == null) return "new";
  if (!r.writeOn && (r.changes > 0 || r.price)) return "waiting";
  return r.changes > 0 || r.price || r.photos > 0 || (r.shop ?? 0) > 0 ? "update" : "unchanged";
}

/** Νέα είδη (χωρίς MTRL) με ίδιο EAN ή ίδιο κωδικό / κωδικό κατασκευαστή σε 2+ γραμμές → μήνυμα προβλήματος για ΚΑΘΕ τέτοια γραμμή. */
export function newDuplicates(rows: ForeignRow[], mtrlOf: Map<number, number | null>): Map<number, string> {
  const groups = new Map<string, { label: string; rows: number[] }>();
  for (const r of rows) {
    if (mtrlOf.get(r.rowNo) != null) continue;
    const keys = new Map<string, string>();
    const e = barcodeKey(r.fields.barcode); // GTIN-14: «012345678905» = «0012345678905»· όχι EAN → το ίδιο το κείμενο
    if (e) keys.set(`e:${e}`, normEan(r.fields.barcode!) ? `Το EAN ${normEan(r.fields.barcode!)}` : `Το barcode ${e}`);
    for (const c of [r.fields.code, r.fields.factoryCode]) { const k = (c ?? "").trim().toLowerCase(); if (k && !keys.has(`c:${k}`)) keys.set(`c:${k}`, `Ο κωδικός «${c!.trim()}»`); }
    for (const [k, label] of keys) { const g = groups.get(k) ?? { label, rows: [] }; g.rows.push(r.rowNo); groups.set(k, g); }
  }
  const out = new Map<number, string>();
  for (const g of groups.values()) {
    if (g.rows.length < 2) continue;
    for (const n of g.rows) out.set(n, `${out.has(n) ? `${out.get(n)} · ` : ""}${g.label} υπάρχει σε περισσότερες νέες γραμμές: ${g.rows.join(", ")}`);
  }
  return out;
}

/** Χαρακτηριστικά με τις ετικέτες του χρήστη → με τα ονόματα της ομάδας (ίδια κανονικοποίηση με το supplier-sheet). Χωρίς ομάδα: μένουν ως έχουν. */
export function rekeySpecs(specs: Record<string, string>, groupSpecNames: string[] | null): { specs: Record<string, string>; warnings: string[] } {
  const out: Record<string, string> = {}, warnings: string[] = [];
  const byKey = groupSpecNames ? new Map(groupSpecNames.map((n) => [labelKey(n), n])) : null;
  for (const [label, raw] of Object.entries(specs)) {
    const value = raw.trim();
    if (!value) continue;
    if (!byKey) { out[label] = value; continue; }
    const name = byKey.get(labelKey(label));
    if (name) out[name] = value; else warnings.push(`Το χαρακτηριστικό «${label.trim()}» δεν υπάρχει στην ομάδα — αγνοείται.`);
  }
  return { specs: out, warnings };
}

const pct = (n: number) => `${String(Math.round(n * 100) / 100).replace(".", ",")}%`;

/** Σύντομη περιγραφή κανόνα markup για την προεπισκόπηση: «Γενικός 30%», «Μάρκα LG 25%», «Κατηγορία Ψυγεία 25%», «LG · Ψυγεία 20%». */
export function ruleLabel(rule: { percent: number; brandId: string | null; categoryId: string | null }, names: { brand?: string; category?: string }): string {
  const b = names.brand ?? "—", c = names.category ?? "—";
  if (rule.brandId && rule.categoryId) return `${b} · ${c} ${pct(rule.percent)}`;
  if (rule.brandId) return `Μάρκα ${b} ${pct(rule.percent)}`;
  if (rule.categoryId) return `Κατηγορία ${c} ${pct(rule.percent)}`;
  return `Γενικός ${pct(rule.percent)}`;
}

/** Τιμή από κόστος + κανόνα (με ΦΠΑ, πλαφόν στην ΤΛΤ). Χωρίς κόστος → τίποτα· κόστος που δεν είναι ποσό ή κανένας κανόνας → προειδοποίηση. */
export function planPrice(i: { cost: string | null; rrp: string | null; rule: { percent: number; rounding: Rounding } | null; label: string; vat: number }): { price?: ForeignPrice; warning?: string } {
  if (!i.cost?.trim()) return {};
  const cost = parseMoney(i.cost);
  if (cost == null) return { warning: `Το κόστος «${i.cost.trim()}» δεν είναι ποσό.` };
  if (!i.rule) return { warning: "Δεν υπάρχει κανόνας τιμολόγησης." };
  const p = priceFrom({ cost, percent: i.rule.percent, vat: i.vat, rounding: i.rule.rounding, rrp: i.rrp ? parseMoney(i.rrp) : null });
  return { price: { cost, price: p.price, rule: i.label, capped: p.capped, margin: p.margin } };
}

/** Η συχνότερη τιμή (τα null αγνοούνται)· ισοπαλία → αυτή που εμφανίστηκε πρώτη. */
export function mostCommon<T>(values: (T | null | undefined)[]): T | null {
  const n = new Map<T, number>();
  for (const v of values) if (v != null) n.set(v, (n.get(v) ?? 0) + 1);
  let best: T | null = null, max = 0;
  for (const [v, c] of n) if (c > max) { best = v; max = c; }
  return best;
}

/** Στην εκτέλεση: η φρέσκια αντιστοίχιση διαφέρει από αυτή που είδε ο χρήστης στον έλεγχο (άλλο είδος, ή νέο ↔ υπάρχον) → δεν εκτελείται. */
export function matchChanged(stored: { mtrl?: number } | undefined, fresh: { mtrl?: number }): boolean {
  return !stored || (stored.mtrl ?? null) !== (fresh.mtrl ?? null);
}

/** Γραμμές του αρχείου που δείχνουν στο ίδιο είδος (ίδιο μήνυμα με το resolveMatches) — για όταν ξαναϋπολογίζεται μόνο ένα μέρος των γραμμών. */
export function sameItemRows(mtrlOf: Map<number, number | null>): Map<number, string> {
  const per = new Map<number, number[]>();
  for (const [rowNo, m] of mtrlOf) if (m != null) per.set(m, [...(per.get(m) ?? []), rowNo]);
  const out = new Map<number, string>();
  for (const [m, rows] of per) if (rows.length > 1) for (const n of rows) out.set(n, `Το ίδιο είδος (MTRL ${m}) βρέθηκε σε περισσότερες γραμμές: ${[...rows].sort((a, b) => a - b).join(", ")}`);
  return out;
}

/** Κομμάτια το πολύ n στοιχείων (για λίστες `in` κάτω από το όριο παραμέτρων της βάσης). */
export function chunks<T>(list: T[], n: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += n) out.push(list.slice(i, i + n));
  return out;
}

export const SECTION_TITLE = "Γραμμή χωρίς κωδικό και κόστος — μάλλον τίτλος ενότητας.";

/**
 * Νέα γραμμή που μοιάζει με τίτλο ενότητας του τιμοκαταλόγου (π.χ. «IP VIDEO DOOR PHONES»), όχι με είδος: χωρίς έγκυρο
 * κόστος ΚΑΙ (κανένα κλειδί — κωδικός / κωδικός κατασκευαστή / EAN — ή ένα μόνο κείμενο σε όλη τη γραμμή, όπως ένα
 * συγχωνευμένο κελί ή ο τίτλος στη στήλη «Part Number»). Ρητό MTRL = υπάρχον είδος, ποτέ τίτλος.
 */
export function sectionTitle(r: ForeignRow): boolean {
  const t = (s?: string | null) => (s ?? "").trim();
  if (t(r.fields.mtrl)) return false;
  if (r.cost && parseMoney(r.cost) != null) return false;
  if (!t(r.fields.code) && !t(r.fields.factoryCode) && !t(r.fields.barcode)) return true;
  const texts = [...Object.values(r.fields), ...Object.values(r.specs), r.cost, r.rrp, ...r.media.image, ...r.media.banner, ...r.media.video].map(t).filter(Boolean);
  return new Set(texts).size <= 1;
}

/** Σημειώσεις για νέο είδος με barcode που χάλασε από το Excel (`pickLostBarcodes`). */
export const LOST_BARCODE = {
  icecat: "Barcode από το Icecat: ταιριάζει με τα ψηφία που έμειναν στο αρχείο.",
  none: "Το barcode χάλασε από το Excel και δεν βρέθηκε στο Icecat κάποιο που να ταιριάζει — μένει κενό.",
  many: "Το barcode χάλασε από το Excel και ταιριάζουν πολλά barcode του Icecat — μένει κενό.",
  taken: "Το barcode του Icecat υπάρχει ήδη σε άλλο είδος ή σε άλλη γραμμή — μένει κενό.",
  off: "Το barcode χάλασε από το Excel — μένει κενό (η συμπλήρωση από Icecat είναι κλειστή).",
} as const;

/**
 * Νέα είδη με χαλασμένο barcode: `cands[i]` = τα EAN του Icecat που ταιριάζουν με τα ψηφία που έμειναν (`sciMatches`).
 * Μπαίνει μόνο όταν είναι ακριβώς ένα, δεν υπάρχει σε είδος του SoftOne (`taken`, GTIN-14) και δεν βγαίνει σε 2+ γραμμές.
 */
export function pickLostBarcodes(cands: string[][], taken: Set<string | null>): { ean: string | null; note: string }[] {
  const seen = new Map<string | null, number>();
  for (const m of cands) if (m.length === 1) seen.set(gtin14(m[0]), (seen.get(gtin14(m[0])) ?? 0) + 1);
  return cands.map((m) => {
    if (m.length > 1) return { ean: null, note: LOST_BARCODE.many };
    if (!m.length) return { ean: null, note: LOST_BARCODE.none };
    const g = gtin14(m[0]);
    return taken.has(g) || seen.get(g) !== 1 ? { ean: null, note: LOST_BARCODE.taken } : { ean: m[0], note: LOST_BARCODE.icecat };
  });
}

/** Σημείωση στις γραμμές με τιμή όταν η εγγραφή τιμής web (S1_WEB_PRICE_WRITE) είναι κλειστή. */
export const PRICE_OFF_NOTE = "Η τιμή δεν θα γραφτεί — η εγγραφή τιμής δεν έχει ενεργοποιηθεί.";

const words = (s: string) => new Set(s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/ς/g, "σ").split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 3));

/** Το όνομα του αρχείου και το δικό μας δεν έχουν ΚΑΜΙΑ κοινή λέξη ≥3 χαρακτήρων (χωρίς τόνους/πεζά) → μάλλον λάθος ταίριασμα. Χωρίς τέτοιες λέξεις δεν κρίνεται. */
export function namesDiffer(ours: string, file: string): boolean {
  const a = words(ours ?? ""), b = words(file ?? "");
  if (!a.size || !b.size) return false;
  for (const w of a) if (b.has(w)) return false;
  return true;
}

export const ALREADY_PENDING = "Υπάρχει ήδη στη λίστα «Νέα είδη»";

/**
 * Νέες γραμμές που υπάρχουν ΗΔΗ ανοιχτές (pending / error / creating) στα «Νέα είδη» από άλλη εισαγωγή ή γραμμή: ίδιος
 * κωδικός (πεζά/κεφαλαία) ή ίδιο EAN (GTIN-14). Η ίδια εισαγωγή + γραμμή είναι ξανα-εκτέλεση — την καλύπτει το unique.
 */
export function openDuplicates(jobId: string, rows: { rowNo: number; code?: string; barcode?: string }[], open: { jobId: string; rowNo: number; code: string; fields: unknown }[]): Map<number, string> {
  const byCode = new Map<string, { jobId: string; rowNo: number }>(), byEan = new Map<string, { jobId: string; rowNo: number }>();
  for (const p of open) {
    const c = (p.code ?? "").trim().toLowerCase(); if (c && !byCode.has(c)) byCode.set(c, p);
    const f = p.fields && typeof p.fields === "object" && !Array.isArray(p.fields) ? (p.fields as Record<string, unknown>) : {};
    const e = typeof f.barcode === "string" ? barcodeKey(f.barcode) : null; if (e && !byEan.has(e)) byEan.set(e, p);
  }
  const out = new Map<number, string>();
  for (const r of rows) {
    const c = (r.code ?? "").trim().toLowerCase(), e = barcodeKey(r.barcode);
    const hit = [c ? byCode.get(c) : undefined, e ? byEan.get(e) : undefined].find((h) => h && !(h.jobId === jobId && h.rowNo === r.rowNo));
    if (hit) out.set(r.rowNo, `${ALREADY_PENDING} (${c && byCode.get(c) === hit ? `κωδικός ${r.code!.trim()}` : normEan(r.barcode!) ? `EAN ${normEan(r.barcode!)}` : `barcode ${e}`}) — δεν μπήκε δεύτερη φορά.`);
  }
  return out;
}

/** Το σταθερό κομμάτι του σφάλματος «είδος χωρίς web κατηγορία»: η λίστα του feed το αναγνωρίζει και προσφέρει «Διάλεξε κατηγορία». */
export const NO_WEB_CATEGORY = "δεν έχει web κατηγορία στο SoftOne";

const stems = (s: string) => new Set(s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().split(/[^a-zα-ω0-9]+/).filter((w) => w.length >= 4).map((w) => w.slice(0, 5)));
/**
 * Ποια κατηγορία ταιριάζει σε αυτά τα προϊόντα, χωρίς AI: η κατηγορία της οποίας το όνομα (τελευταίο σκέλος της διαδρομής)
 * μοιάζει περισσότερο με λέξεις των ονομάτων («Κλιματιστικό 9.000 BTU» → «… › Κλιματιστικά»). Σε ισοπαλία προηγείται όποια
 * βρίσκεται κάτω από την κατηγορία που είχε διαλέξει ο χρήστης (`under`). Καμία ομοιότητα → `null`, δεν μαντεύουμε.
 */
export function guessCategory(names: string[], options: { id: string; path: string }[], under = ""): string | null {
  const words = names.map(stems);
  let best: { id: string; score: number } | null = null;
  for (const o of options) {
    const leaf = [...stems(o.path.split("›").pop() ?? "")];
    if (!leaf.length) continue;
    const hits = words.reduce((a, w) => a + leaf.filter((x) => w.has(x)).length / leaf.length, 0);
    if (!hits) continue;
    const score = hits + (under && o.path.startsWith(under) ? 0.5 : 0);
    if (!best || score > best.score) best = { id: o.id, score };
  }
  return best?.id ?? null;
}

/** Σήμανση επιλογής κατηγορίας που δεν έχει ομάδα χαρακτηριστικών: φαίνεται στη λίστα επιλογών και ανάβει προειδοποίηση στο βήμα «Κατηγορίες». */
export const NO_GROUP_HINT = "χωρίς ομάδα χαρακτηριστικών";

/** «Εξαίρεση Web» υπάρχοντος είδους: keep = καμία αλλαγή, hide = κρύψ' το (BOOL04=1), show = εμφάνισέ το (BOOL04=0· οι κανόνες δημοσίευσης ισχύουν πάντα) */
export type WebExcludedChoice = "keep" | "hide" | "show";
export type WebExcludedOpts = { file: WebExcludedChoice; rows?: Record<number, WebExcludedChoice> };
/** Η τιμή που πρέπει να γραφτεί (true = κρυφό) ή null όταν δεν χρειάζεται αλλαγή (keep, ίδια τιμή, άγνωστη τρέχουσα). Η παράκαμψη γραμμής υπερισχύει. */
export function wantedWebExcluded(current: boolean | null, file: WebExcludedChoice, override?: WebExcludedChoice): boolean | null {
  const c = override ?? file;
  if (c === "keep" || current == null) return null;
  const want = c === "hide";
  return want === current ? null : want;
}

/** Παρακάμψεις ανά γραμμή πάνω στις αποθηκευμένες: και το «keep» μένει ρητό (αλλιώς η γραμμή θα έπαιρνε την επιλογή του αρχείου). */
export const mergeRowFlags = (cur: WebExcludedOpts | undefined, rows: Record<number, WebExcludedChoice>): WebExcludedOpts =>
  ({ file: cur?.file ?? "keep", rows: { ...cur?.rows, ...rows } });

/** Γραμμή «Σε αναμονή» (κλειστή εγγραφή στο SoftOne): στην προεπισκόπηση είναι ενημέρωση με τα επίπεδα SoftOne σε αναμονή. */
export const WAITING_NOTE = "Σε αναμονή: η εγγραφή στο SoftOne είναι κλειστή — όσα γράφονται εκεί δεν γράφονται τώρα.";
export const PREVIEW_STATUS: Record<RowStatus, PreviewStatus> = { new: "create", update: "update", waiting: "update", unchanged: "unchanged", problem: "problem" };
export const CAT_SOURCE: Record<NonNullable<ForeignPlanRow["categoryHow"]>, string> = { memory: "μνήμη", path: "διαδρομή κελιού", sibling: "παρόμοιο είδος", keywords: "λέξεις του ονόματος", file: "ίδια με γνωστά είδη του αρχείου", specs: "τα χαρακτηριστικά του", icecat: "Icecat", eprel: "EPREL", synonym: "συνώνυμο (λεξικό)", folder: "ίδιος φάκελος του αρχείου", ai: "AI (το διάλεξες)", column: "στήλη του αρχείου", sheet: "φύλλο του αρχείου", row: "το διάλεξες για αυτό το είδος" };
/** Νέο είδος με αβέβαιη πρόταση κατηγορίας: δεν εφαρμόζεται χωρίς ρητή επιλογή από τις υποψήφιες. */
export const NO_CATEGORY_YET = "Χωρίς κατηγορία: διάλεξε μία από τις προτάσεις";
/** νέο είδος χωρίς καμία πρόταση: ο χρήστης διαλέγει από όλο το δέντρο */
export const NO_CATEGORY_NONE = "Χωρίς κατηγορία: άνοιξε τη γραμμή και διάλεξε";
const eur = (n: number) => `${n.toLocaleString("el-GR", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })} €`;
const yesNo = (b: boolean) => (b ? "Ναι" : "Όχι");

/**
 * Μία γραμμή του ξένου Excel (`previewForeign` / `planForeign`) → γραμμή προεπισκόπησης. `fieldLabels`: ετικέτες πεδίων του
 * είδους (τα υπόλοιπα είναι χαρακτηριστικά). `priceOn` / `flagOn`: διακόπτες εγγραφής τιμής web / «Εξαίρεσης Web» — κλειστός
 * = η ομάδα φαίνεται σε αναμονή, όχι σαν να γράφεται.
 */
export function foreignRowPreview(r: ForeignPlanRow, fieldLabels: Set<string>, sw: { priceOn: boolean; flagOn: boolean }): PreviewRow {
  const isNew = r.status === "new", g = previewGroups(), T = targetsOf(true);
  addChanges(g, r.changes, fieldLabels, T, isNew);
  if (r.price) {
    const p = r.price;
    g.get("webPrice").diffs.push({ field: "webPrice", label: PRICE_LABEL, before: p.was != null ? eur(p.was) : "", after: eur(p.price), targets: T.webPrice, reason: isNew ? "new" : p.was != null ? "changed" : "blank", note: `${p.rule} · κόστος ${eur(p.cost)}${p.capped ? " · περιορίστηκε στην ΤΛΤ" : ""}` });
  }
  if (r.initialPrice) {
    const p = r.initialPrice;
    g.get("webPrice").diffs.push({ field: "initialWebPrice", label: INITIAL_PRICE_LABEL, before: p.was != null ? eur(p.was) : "", after: eur(p.price), targets: T.webPrice, reason: isNew ? "new" : p.was != null ? "changed" : "blank", note: "η διαγραμμένη τιμή δίπλα στην τιμή web" });
  }
  if (r.webFlag) g.get("webFlag").diffs.push({ field: "webFlag", label: FLAG_LABEL, before: yesNo(r.webFlag.from), after: yesNo(r.webFlag.to), targets: T.webFlag, reason: "changed" });
  if (r.media > 0) g.get("photos").diffs.push({ field: "media", label: "Φωτογραφίες και πολυμέσα", before: "", after: `${r.media} νέα`, targets: T.photos, reason: isNew ? "new" : "blank" });
  for (const s of r.shop ?? []) g.get("eshop").diffs.push(diffOf(s, T.eshop, isNew));
  const off = (k: "webPrice" | "webFlag", note: string) => { const x = g.list().find((y) => y.key === k); if (x) { x.state = "pending"; x.stateNote = note; } };
  if (!sw.priceOn) off("webPrice", PRICE_OFF_NOTE);
  if (!sw.flagOn) off("webFlag", WEB_FLAG_OFF);
  const out = g.list();
  if (r.status === "waiting") for (const x of out) if (!x.state && x.diffs.some((d) => d.targets.includes(SOFTONE))) { x.state = "pending"; x.stateNote = WAITING_NOTE; }
  return {
    key: String(r.rowNo), rowNo: r.rowNo, title: r.title,
    ...(r.fileName ? { subtitle: `Στο αρχείο: ${r.fileName}` } : r.code ? { subtitle: `Κωδικός ${r.code}` } : {}),
    // υπάρχον που μόνο συμπληρώνει κενά = «Συμπλήρωση»· «Αλλαγή» μόνο όταν κάποια τιμή αντικαθίσταται
    status: PREVIEW_STATUS[r.status] === "update" && !out.some((x) => x.diffs.some((d) => d.reason === "changed")) ? "fill" : PREVIEW_STATUS[r.status],
    ...(r.mtrl != null ? { ref: { label: `MTRL ${r.mtrl}` } } : {}),
    ...(r.matchedBy ? { matchedBy: MATCHED[r.matchedBy] } : {}),
    ...(r.card?.category ? { category: { label: r.card.category, ...(r.categoryHow ? { source: CAT_SOURCE[r.categoryHow] } : {}) } }
      : r.categoryHint?.candidates?.length ? { category: { label: NO_CATEGORY_YET, pending: true, candidates: r.categoryHint.candidates.map((c) => ({ id: c.categoryId, label: c.path, evidence: [...new Set(c.kinds.map((k) => CAT_SOURCE[k]))] })) } }
      : isNew ? { category: { label: NO_CATEGORY_NONE, pending: true } } : {}),
    groups: out,
    notes: [...(r.notes ?? []), ...(r.categoryHint ? [`Πρόταση κατηγορίας (δεν εφαρμόστηκε): ${r.categoryHint.why}`] : []), ...(isNew ? [newItemNote(sw.flagOn)] : [])],
    warnings: r.status === "waiting" ? [WAITING_NOTE, ...r.warnings] : r.warnings,
    errors: r.problem ? [r.problem] : [],
  };
}

export const SITE_SPECS_LATER = "Τα χαρακτηριστικά «μόνο στο site» γράφονται όταν το είδος γίνει προϊόν του καταστήματος — ξανατρέξε τότε την εισαγωγή.";
/** Νέο είδος: τα «μόνο στο site» μένουν μαζί του στα «Νέα είδη» και γράφονται στο κατάστημα με την έγκριση. */
export const SITE_SPECS_NEW = "Τα χαρακτηριστικά «μόνο στο site» μένουν με το νέο είδος και γράφονται στη σελίδα του προϊόντος μόλις εγκριθεί (ποτέ στο SoftOne).";
const SOURCE_NAME: Record<string, string> = { "s1-desc": "το SoftOne", icecat: "το Icecat", channel3: "το Channel3" };
/** Κλειδί που υπάρχει ήδη από άλλη πηγή: δεν αγγίζεται — η προεπισκόπηση το λέει. */
export const siteSkipNote = (s: { key: string; source: string }) => `«${s.key}» (μόνο στο site): δεν γράφεται — υπάρχει ήδη από ${SOURCE_NAME[s.source] ?? "άλλη πηγή"}.`;
/** Ομάδα των χαρακτηριστικών «μόνο στο site» — ίδια σύμβαση με την εισαγωγή προμηθευτή (supplier-import). */
export const SITE_SPEC_GROUP = "Τεχνικά χαρακτηριστικά";
export type SiteSpecWrites = {
  create: { key: string; value: string; groupName: string; sortNo: number; source: "import" }[];
  update: { id: string; key: string; from: string; value: string }[];
  /** κλειδιά που υπάρχουν ήδη από άλλη πηγή (SoftOne, χειροκίνητα) — δεν τα αγγίζουμε */
  skipped: { key: string; source: string }[];
};
/**
 * «Μόνο στο site» → εγγραφές Spec στη βάση μας (καθαρό, χωρίς βάση). Ταίριασμα με κλειδί (labelKey): ίδιο κλειδί source "import"
 * → ενημέρωση αν άλλαξε· ίδιο κλειδί άλλης πηγής → παράλειψη· αλλιώς νέα γραμμή. Ξανατρέξιμο = καμία αλλαγή, κανένα διπλό.
 * Δεν παράγει ποτέ εγγραφή SoftOne: το SoftOne βλέπει μόνο το `row.specs`.
 */
export function siteSpecWrites(existing: { id: string; key: string; value: string; source: string }[], incoming: Record<string, string>): SiteSpecWrites {
  const byKey = new Map(existing.map((e) => [labelKey(e.key), e] as const));
  const out: SiteSpecWrites = { create: [], update: [], skipped: [] };
  const seen = new Set<string>();
  for (const [rawKey, rawValue] of Object.entries(incoming)) {
    const key = rawKey.trim().replace(/\s+/g, " "), value = rawValue.trim(), k = labelKey(key);
    if (!key || !value || seen.has(k)) continue;
    seen.add(k);
    const cur = byKey.get(k);
    if (!cur) out.create.push({ key, value, groupName: SITE_SPEC_GROUP, sortNo: 900, source: "import" });
    else if (cur.source !== "import") out.skipped.push({ key: cur.key, source: cur.source });
    else if (cur.value.trim() !== value) out.update.push({ id: cur.id, key: cur.key, from: cur.value, value });
  }
  return out;
}
