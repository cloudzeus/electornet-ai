/**
 * Δουλειά του οδηγού εισαγωγής σε εξέλιξη (ImportDraft): το στιγμιότυπο των επιλογών που σώζεται στον server και η σύνοψη
 * για τη λίστα «Σε εξέλιξη». Καθαρές συναρτήσεις — χωρίς βάση, για tests.
 */

/** Όσο κρατιέται μια δουλειά χωρίς αλλαγή. */
export const DRAFT_TTL_DAYS = 30;
/** Ίδιο όριο με τον έλεγχο αρχείου (inspect). */
export const DRAFT_MAX_FILE = 15 * 1024 * 1024;
/** Το στιγμιότυπο είναι μόνο επιλογές (όχι δεδομένα του αρχείου): πάνω από αυτό κάτι πήγε στραβά. */
export const DRAFT_MAX_STATE = 2 * 1024 * 1024;

/** Οι επιλογές του οδηγού, σε μορφή JSON (τα Set γίνονται πίνακες). Ό,τι λείπει = προεπιλογή του οδηγού. */
export type DraftState = {
  v: 1;
  sheetIdx: number;
  headerRow: number;
  /** «Μόνο συμπλήρωση» / Icecat-EPREL από το Κέντρο: αλλιώς χάνονται στη συνέχεια (το URL δεν τα έχει πια) */
  hub?: { noCreate: boolean; enrich?: string } | null;
  [k: string]: unknown;
};

export type DraftProgress = { rows: number; paths: number; decided: number; excluded: number };

export type DraftListItem = {
  id: string; fileName: string; step: number; progress: DraftProgress | null;
  createdAt: string; updatedAt: string; createdBy: string | null; updatedBy: string | null;
  /** πότε εκτελέστηκε εισαγωγή για το ίδιο αρχείο ΜΕΤΑ την έναρξη της δουλειάς — η δουλειά μάλλον τελείωσε και ξέμεινε */
  appliedAt: string | null;
};

/**
 * **Ίδιο όνομα αρχείου = μία δουλειά, με εκδόσεις.** Ο χειριστής διορθώνει το αρχείο και το ξανανεβάζει (δύο
 * «TCL-nea-…v4-barcodes.xlsx» με δύο λεπτά διαφορά): σήμερα γίνονται δύο πανομοιότυπες γραμμές και διαλέγει στην τύχη.
 * Μπροστά μπαίνει η νεότερη· οι προηγούμενες μένουν από κάτω της και σβήνονται μαζί.
 */
export function byFile(drafts: DraftListItem[]): { head: DraftListItem; older: DraftListItem[] }[] {
  const by = new Map<string, DraftListItem[]>();
  for (const d of drafts) by.set(d.fileName, [...(by.get(d.fileName) ?? []), d]);
  return [...by.values()].map((g) => {
    const [head, ...older] = [...g].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return { head, older };
  });
}

/** Η πιο πρόσφατη εκτέλεση (ImportJob «applied», ίδιο όνομα αρχείου) μετά την έναρξη της δουλειάς, αλλιώς null. */
export function latestAppliedAfter(draft: { fileName: string; createdAt: Date }, jobs: { fileName: string; createdAt: Date }[]): string | null {
  const ts = jobs.filter((j) => j.fileName === draft.fileName && j.createdAt > draft.createdAt).map((j) => j.createdAt.getTime());
  return ts.length ? new Date(Math.max(...ts)).toISOString() : null;
}

/** Στο βήμα 4–5 χρειάζεται νέα προεπισκόπηση (υπολογίζεται στον server): η συνέχεια ανοίγει στο 3. */
export const resumeStep = (step: number) => Math.min(3, Math.max(1, Math.trunc(step) || 1));

/** Set → πίνακας και πίσω, για όσα πεδία του στιγμιοτύπου είναι σύνολα. */
export const toArr = <T,>(s: Set<T>) => [...s];
export const toSet = <T,>(x: unknown): Set<T> => new Set(Array.isArray(x) ? (x as T[]) : []);
/** Record<string, Set> ↔ Record<string, string[]> */
export const recToArr = (r: Record<string, Set<string>>) => Object.fromEntries(Object.entries(r).map(([k, s]) => [k, [...s]]));
export const recToSet = (x: unknown): Record<string, Set<string>> =>
  x && typeof x === "object" ? Object.fromEntries(Object.entries(x as Record<string, unknown>).map(([k, a]) => [k, toSet<string>(a)])) : {};

/** Πόσες διαδρομές έχουν απόφαση (κατηγορία, «χωρίς κατηγορία» ρητά ή εξαίρεση) — για τη μπάρα της λίστας. */
export function draftProgress(rows: number, paths: { key: string; raws: string[] }[] | null, decidedKeys: Set<string>, excludedRaws: Set<string>): DraftProgress {
  const list = paths ?? [];
  const excluded = list.filter((p) => p.raws.some((r) => excludedRaws.has(r))).length;
  const decided = list.filter((p) => decidedKeys.has(p.key) && !p.raws.some((r) => excludedRaws.has(r))).length;
  return { rows: Math.max(0, rows), paths: list.length, decided, excluded };
}

/** Έλεγχος του σώματος PATCH/POST: στιγμιότυπο αντικείμενο με v=1, βήμα 1–5, σύνοψη αριθμών. */
export function parseDraftBody(raw: unknown): { state: DraftState; step: number; progress: DraftProgress | null } | { error: string } {
  if (!raw || typeof raw !== "object") return { error: "Μη έγκυρη αποθήκευση." };
  const b = raw as Record<string, unknown>, st = b.state as DraftState | undefined;
  if (!st || typeof st !== "object" || st.v !== 1 || !Number.isInteger(st.sheetIdx) || !Number.isInteger(st.headerRow)) return { error: "Μη έγκυρη αποθήκευση." };
  if (JSON.stringify(st).length > DRAFT_MAX_STATE) return { error: "Η αποθήκευση είναι πολύ μεγάλη." };
  const step = Number(b.step);
  if (!Number.isInteger(step) || step < 1 || step > 5) return { error: "Μη έγκυρο βήμα." };
  const p = b.progress as Record<string, unknown> | null | undefined;
  const num = (x: unknown) => (typeof x === "number" && Number.isFinite(x) && x >= 0 ? Math.trunc(x) : 0);
  const progress = p && typeof p === "object" ? { rows: num(p.rows), paths: num(p.paths), decided: num(p.decided), excluded: num(p.excluded) } : null;
  return { state: st, step, progress };
}

/** «πριν 4′» / «πριν 2 ώρες» / ημερομηνία — για τη λίστα και την ένδειξη αποθήκευσης. */
export function ago(iso: string, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 60) return `πριν ${s}″`;
  if (s < 3600) return `πριν ${Math.round(s / 60)}′`;
  if (s < 86400) { const h = Math.round(s / 3600); return `πριν ${h} ${h === 1 ? "ώρα" : "ώρες"}`; }
  return new Date(iso).toLocaleString("el-GR", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Athens" });
}
