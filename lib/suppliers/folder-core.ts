import type { Target } from "@/lib/catalog/foreign-import/core";

/**
 * **Τι έχει και τι λείπει μια γραμμή του φακέλου** — καθαρή λογική (χωρίς βάση).
 *
 * Ο φάκελος του προμηθευτή κρατά μία γραμμή ανά προϊόν και ο χειριστής πρέπει να βλέπει με μια ματιά **γιατί** κάτι
 * δεν μπορεί να σταλεί ακόμη: λείπει κατηγορία, τιμή, χαρακτηριστικά ή φωτογραφία. Αυτό δεν είναι ιδιότητα του
 * αρχείου αλλά της **γραμμής**, γιατί τα κομμάτια έρχονται από διαφορετικές παραδόσεις: τιμές σήμερα, φωτογραφίες
 * αύριο. Ό,τι έχει ήδη το προϊόν στον κατάλογό μας δεν λείπει (`has`) — ένα υπάρχον είδος που παίρνει μόνο νέα τιμή
 * είναι έτοιμο.
 */

/** Ό,τι μπορεί να λείπει από μια γραμμή. Το όνομα και η μάρκα δεν είναι εδώ: χωρίς αυτά η γραμμή έχει `problem`. */
export type Need = "category" | "price" | "specs" | "photos";

export const NEED_LABEL: Record<Need, string> = {
  category: "κατηγορία",
  price: "τιμή",
  specs: "χαρακτηριστικά",
  photos: "φωτογραφίες",
};

/** Ίδιο κείμενο με το `parse-core` (τοπικό αντίγραφο ώστε να μην μπαίνει ο XML parser σε client component). */
const CATEGORY_PAIR = "Κατηγορία (πλήρης)";

/** Ποιες επικεφαλίδες του αρχείου φέρνουν τι. Κλειδί είναι η **πραγματική** επικεφαλίδα, όπως και στο `payload`. */
export interface NeedCols { category: string[]; price: string[]; specs: string[] }

const KIND: Partial<Record<Target["kind"], keyof NeedCols>> = {
  category: "category",
  cost: "price", rrp: "price", webPrice: "price", initialPrice: "price",
  spec: "specs", specCell: "specs", composite: "specs",
};

/**
 * Από την αντιστοίχιση στηλών (όπως τη δίνει το `configForHeaders`) στις επικεφαλίδες ανά ανάγκη. Η κατηγορία έχει την
 * ίδια εφεδρεία με το `roles()` του feed: η έτοιμη στήλη «Κατηγορία (πλήρης)» μετρά και χωρίς ρητή αντιστοίχιση.
 */
export function needCols(columns: Record<number | string, Target>, headers: string[]): NeedCols {
  const out: NeedCols = { category: [], price: [], specs: [] };
  for (const [i, t] of Object.entries(columns ?? {})) {
    const need = KIND[t?.kind];
    const h = headers[Number(i)];
    if (need && h && !out[need].includes(h)) out[need].push(h);
  }
  if (!out.category.length && headers.includes(CATEGORY_PAIR)) out.category.push(CATEGORY_PAIR);
  return out;
}

export interface FolderRow {
  payload?: Record<string, string> | null;
  /** οι διορθώσεις του χρήστη υπερισχύουν του `payload` — και μετρούν ως τιμή που υπάρχει */
  edits?: Record<string, string> | null;
  images?: unknown[] | null;
  /** τι έχει ήδη το προϊόν στον κατάλογό μας (υπάρχον είδος): ό,τι έχει, δεν λείπει */
  has?: Partial<Record<Need, boolean>> | null;
  problem?: string | null;
  status?: string | null;
  appliedAt?: Date | string | null;
  /** νέα παράδοση ή διόρθωση που δεν έχει περάσει ακόμη σε SoftOne / eshop */
  pendingApply?: boolean | null;
  /** Τι βρήκε ο έλεγχος SoftOne: "problem" δεν περνά, "new" θέλει έγκριση στα «Νέα είδη» (εκτός αν εγκρίθηκε ήδη). */
  s1Status?: string | null;
  softone?: boolean | null;
  /** Τι ακριβώς είπε ο έλεγχος — αυτό διαβάζει ο χειριστής, όχι τη λέξη «problem». */
  s1Problem?: string | null;
  /**
   * Η κατηγορία του προμηθευτή δείχνει σε δική μας κατηγορία; `false` σημαίνει «την έχει το αρχείο αλλά δεν ξέρουμε
   * πού πάει», που είναι η συχνότερη αιτία να μη φεύγει τίποτα. `null` = η πηγή δεν έχει χάρτη κατηγοριών.
   */
  catMapped?: boolean | null;
}

export interface RowState {
  /** "problem" = ο έλεγχος SoftOne δεν το περνά· "new" = νέο είδος που περιμένει έγκριση. */
  s1?: "problem" | "new" | null;
  /** μπορεί να μπει τώρα στην ουρά */
  ready: boolean;
  /** έχει ήδη περάσει σε SoftOne / eshop */
  sent: boolean;
  missing: Need[];
}

/** Η τιμή που βλέπει ο χρήστης σε μια στήλη: πρώτα η δική του διόρθωση, μετά το αρχείο. */
export const valueOf = (row: FolderRow, header: string): string =>
  (row.edits?.[header] ?? row.payload?.[header] ?? "").trim();

/** Γραμμές που δεν περιμένουν τον χειριστή: είναι ήδη στην ουρά, πέρασαν, παραλείφθηκαν ή χάλασαν. */
const BUSY = new Set(["queued", "importing", "done", "error", "skipped"]);
/**
 * **Τι μπλοκάρει πραγματικά.** Χωρίς κατηγορία και τιμή το προϊόν δεν στέκει στο site. Τα χαρακτηριστικά και οι
 * φωτογραφίες λείπουν σχεδόν πάντα από τα αρχεία των προμηθευτών: αν τα κρατούσαμε εμπόδιο, τίποτα δεν θα έφευγε ποτέ.
 * Φαίνονται ως σημείωση και μπαίνουν όποτε βρεθούν.
 */
const BLOCK = new Set<Need>(["category", "price"]);
/** Το κείμενο του ελέγχου SoftOne για την πιο συχνή αιτία (ίδιο με το `NO_WEB_CATEGORY` της μηχανής). */
export const CATEGORY_PROBLEM = "δεν έχει web κατηγορία στο SoftOne";

export function rowState(row: FolderRow, cols: NeedCols): RowState {
  const filled = (hs: string[]) => hs.some((h) => valueOf(row, h) !== "");
  const missing: Need[] = [];
  // Κατηγορία που υπάρχει στο αρχείο αλλά δεν δείχνει πουθενά δεν μετράει: το είδος δεν θα πάρει web κατηγορία.
  const catOk = !!row.has?.category || (filled(cols.category) && row.catMapped !== false);
  if (!catOk) missing.push("category");
  if (!row.has?.price && !filled(cols.price)) missing.push("price");
  if (!row.has?.specs && !filled(cols.specs)) missing.push("specs");
  if (!row.has?.photos && !(row.images?.length)) missing.push("photos");
  const sent = !!row.appliedAt || row.status === "done";
  const busy = BUSY.has(row.status ?? "") || !!row.problem;
  // Γραμμή που έχει ήδη σταλεί ξαναμπαίνει μόνο αν κάτι άλλαξε από τότε (νέα παράδοση ή διόρθωση).
  const blocked = missing.some((m) => BLOCK.has(m));
  // Ό,τι δεν θα δεχόταν η ουρά δεν μετριέται «έτοιμο»: το κουμπί δεν λέει ποτέ μεγαλύτερο νούμερο από όσα φεύγουν.
  // Το παλιό «πρόβλημα κατηγορίας» του ελέγχου λύνεται εδώ, μόλις αντιστοιχιστεί η κατηγορία — δεν περιμένει νέο έλεγχο.
  const stale = row.s1Status === "problem" && catOk && !!row.s1Problem?.includes(CATEGORY_PROBLEM);
  const s1 = row.s1Status === "problem" && !stale ? "problem" : row.s1Status === "new" && row.softone !== true ? "new" : null;
  return { ready: !busy && !blocked && !s1 && (!sent || !!row.pendingApply), sent, missing, s1 };
}

/**
 * **Ο σωρός κάθε γραμμής.** Κάθε προϊόν ανήκει σε έναν και μόνο σωρό, και κάθε σωρός έχει μία κίνηση. Έτσι ο
 * χειριστής βλέπει «τρία πράγματα να κάνω», όχι 2.900 γραμμές με φίλτρα.
 */
export type Pile = "ready" | "category" | "price" | "new" | "problem" | "busy";
export const PILE: Record<Pile, { title: string; what: string }> = {
  ready: { title: "Έτοιμα για αποστολή", what: "Δεν περιμένουν τίποτα — φεύγουν με ένα κουμπί." },
  category: { title: "Χωρίς δική μας κατηγορία", what: "Η κατηγορία του προμηθευτή δεν δείχνει σε δική μας· χωρίς αυτήν δεν μπαίνουν στο site." },
  price: { title: "Χωρίς τιμή", what: "Ούτε το αρχείο ούτε ο κατάλογος δίνει τιμή." },
  new: { title: "Νέα είδη — θέλουν έγκριση", what: "Δεν υπάρχουν στο SoftOne· εγκρίνονται στην οθόνη των νέων ειδών." },
  problem: { title: "Κολλάνε στον έλεγχο SoftOne", what: "Ο έλεγχος βρήκε κάτι άλλο· η γραμμή λέει τι." },
  busy: { title: "Στην ουρά ή ήδη σταλμένα", what: "Δεν ζητούν τίποτα αυτή τη στιγμή." },
};
export function pileOf(st: RowState): Pile {
  if (st.ready) return "ready";
  if (st.missing.includes("category")) return "category";
  if (st.missing.includes("price")) return "price";
  if (st.s1 === "new") return "new";
  if (st.s1 === "problem") return "problem";
  return "busy";
}

/** Το πλήθος του «Στείλε τα έτοιμα (N)». */
export const countReady = (rows: FolderRow[], cols: NeedCols): number =>
  rows.reduce((n, r) => n + (rowState(r, cols).ready ? 1 : 0), 0);

/**
 * Όταν N = 0: τι λείπει από τα περισσότερα προϊόντα, ώστε η οθόνη να λέει **μία** κίνηση αντί για λίστα ελλείψεων.
 * Μετρά μόνο γραμμές που περιμένουν τον χειριστή.
 */
export function missingTally(rows: FolderRow[], cols: NeedCols): Map<Need, number> {
  const tally = new Map<Need, number>();
  for (const r of rows) {
    const s = rowState(r, cols);
    if (s.ready || BUSY.has(r.status ?? "")) continue;
    for (const m of s.missing) tally.set(m, (tally.get(m) ?? 0) + 1);
  }
  return tally;
}

/** Το ίδιο, σε μία πρόταση. Ο φάκελος με πολλές πηγές αθροίζει πρώτα τους πίνακες και μετά παίρνει το `topOf`. */
export function topOf(tally: Map<Need, number>): { need: Need; items: number } | null {
  const best = [...tally].sort((a, b) => b[1] - a[1])[0];
  return best ? { need: best[0], items: best[1] } : null;
}

export const topMissing = (rows: FolderRow[], cols: NeedCols) => topOf(missingTally(rows, cols));

/**
 * **Δύο παραδόσεις, μία γραμμή.** Η νεότερη παράδοση νικά σε ό,τι φέρνει· ό,τι δεν φέρνει μένει από την προηγούμενη.
 * Το `payload` κρατά μόνο μη κενές τιμές, άρα ένα κενό κελί δεν σβήνει ποτέ τιμή που έφερε άλλο αρχείο.
 */
export const mergeDelivery = (prev: Record<string, string>, next: Record<string, string>): Record<string, string> =>
  ({ ...prev, ...next });

/** Από ποια παράδοση ήρθε κάθε στήλη. Ανά στήλη και όχι ανά κελί: ένα αρχείο φέρνει ολόκληρη στήλη. */
export interface FieldSource { file: string; at: string }
export type Sources = Record<string, FieldSource>;

export const noteSources = (prev: Sources | null | undefined, headers: string[], file: string, at: string): Sources => {
  const out: Sources = { ...(prev ?? {}) };
  for (const h of headers) if (h) out[h] = { file, at };
  return out;
};

/**
 * Η πηγή της τιμής που φαίνεται σε μια ομάδα στηλών (π.χ. «τιμή»): η πιο πρόσφατη παράδοση ανάμεσα στις στήλες που
 * έχουν τιμή. `null` όταν την τιμή την έγραψε ο χρήστης ή όταν δεν υπάρχει τιμή — τότε η οθόνη λέει «δική σου τιμή».
 */
export function sourceFor(row: FolderRow, headers: string[], from: Sources | null | undefined): FieldSource | null {
  let best: FieldSource | null = null;
  for (const h of headers) {
    if (!valueOf(row, h)) continue;
    if (row.edits?.[h] !== undefined) return null;
    const s = from?.[h];
    if (s && (!best || s.at > best.at)) best = s;
  }
  return best;
}

/** Γραμμή του φακέλου: ανήκει σε μια πηγή (feed) και έχει το δικό μας κλειδί. */
export interface FolderLine extends FolderRow {
  /** Το όνομα που ξέρει ο κατάλογός μας, όταν το αρχείο φέρνει μόνο κωδικό και τιμή. */
  title?: string | null; id?: string; feedId: string; sku: string }

/**
 * **Το ένα τελικό βήμα.** Ποιες γραμμές φεύγουν με το «Στείλε τα έτοιμα», ομαδοποιημένες ανά πηγή — η ουρά δουλεύει
 * ανά feed, ο φάκελος όμως είναι ένας για όλες τις πηγές του προμηθευτή. Ό,τι δεν είναι έτοιμο μένει στον φάκελο.
 */
export function pickSend(lines: FolderLine[], cols: Record<string, NeedCols>): { feedId: string; skus: string[] }[] {
  const by = new Map<string, string[]>();
  for (const l of lines) {
    const c = cols[l.feedId];
    if (!c || !l.sku.trim() || !rowState(l, c).ready) continue;
    const list = by.get(l.feedId) ?? [];
    if (!list.includes(l.sku)) list.push(l.sku);
    by.set(l.feedId, list);
  }
  return [...by].map(([feedId, skus]) => ({ feedId, skus }));
}
