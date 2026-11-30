/**
 * Σετ ειδών ως προϊόντα — καθαρή λογική (χωρίς βάση): κωδικοί, τιμή, απόθεμα, «Πωλείται και μόνο του», τίτλος.
 * Στο SoftOne το σετ δεν έχει τιμή: το κύριο είδος έχει την τιμή όλου του σετ και τα μέλη 0, οπότε το άθροισμα των
 * μελών ισούται με την τιμή του κύριου. Προδιαγραφή: docs/superpowers/specs/2026-10-16-item-sets-design.md
 */
const SET_PREFIX = "SET-";

export const setErp = (spcs: number) => `${SET_PREFIX}${spcs}`;
export function spcsOf(erpCode: string | null | undefined): number | null {
  if (!erpCode?.startsWith(SET_PREFIX)) return null;
  const n = Number(erpCode.slice(SET_PREFIX.length));
  return Number.isInteger(n) && n > 0 ? n : null;
}

/**
 * Τιμή σετ με ΦΠΑ = τιμή web του κύριου είδους × την ποσότητά του. Έτσι είναι στημένο το SoftOne: το κύριο έχει την τιμή
 * όλου του σετ και στο παραστατικό τα υπόλοιπα μέλη (εξαρτήματα, δώρα) γράφονται με 0 — άρα το «άθροισμα των μελών».
 * Διπλή γραμμή κύριου (λάθος στο ERP) μετρά μία φορά.
 */
export function setPrice(members: { price: number | null; qty: number; isMain?: boolean }[], kind: "parts" | "gift" = "parts"): number {
  void kind;
  const main = members.find((m) => m.isMain);
  const sum = main ? (main.price ?? 0) * (main.qty || 1) : 0;
  return Math.round((sum + Number.EPSILON) * 100) / 100;
}

/** Έγκυρο σετ: περιέχει το κύριο είδος και τουλάχιστον ένα άλλο. */
export const validSet = (lines: { mtrl: number }[], main: number) => lines.some((l) => l.mtrl === main) && lines.some((l) => l.mtrl !== main);

/** Πόσα πλήρη σετ βγαίνουν από το απόθεμα των μελών. Και στα σετ με δώρο το δώρο απαιτείται. */
export function setStock(members: { stock: number; qty: number; isMain: boolean }[], kind: "parts" | "gift"): number {
  void kind;
  if (!members.length) return 0;
  return Math.max(0, Math.min(...members.map((m) => Math.floor(Math.max(0, m.stock) / (m.qty || 1)))));
}

/** «Πωλείται και μόνο του»: yes / no ρητά από τη διαχείριση· auto → όχι μόνο όταν είναι κύριο σε σετ εξαρτημάτων. */
export const soldAloneFor = (mode: string, mainOfParts: boolean) => (mode === "yes" ? true : mode === "no" ? false : !mainOfParts);

/** Τίτλος προϊόντος-σετ: το όνομα του SoftOne, χωρίς διπλά κενά, με τη μάρκα μία φορά. */
export function setTitle(name: string, brand: string): string {
  const t = name.replace(/\s+/g, " ").trim();
  const plain = (s: string) => s.toLocaleLowerCase("el-GR").normalize("NFD").replace(/[̀-ͯ]/g, "");
  return plain(t).includes(plain(brand)) ? t : `${brand} ${t}`;
}

export type SetPart = { mtrl: number; qty: number; name: string; main: boolean };
/** Τα μέλη ενός σετ όπως αποθηκεύονται στη γραμμή παραγγελίας (για το παραστατικό): κύριο πρώτο, χωρίς διπλές γραμμές του κύριου. */
export function setPartsSnapshot(set: { mtrl: number; lines: { mtrl: number; qty: number; name: string }[] }): SetPart[] {
  const main = set.lines.find((l) => l.mtrl === set.mtrl);
  return [
    ...(main ? [{ mtrl: main.mtrl, qty: main.qty || 1, name: main.name, main: true }] : []),
    ...set.lines.filter((l) => l.mtrl !== set.mtrl).map((l) => ({ mtrl: l.mtrl, qty: l.qty || 1, name: l.name, main: false })),
  ];
}

/** «Δώρο» στο όνομα του σετ (π.χ. «+ ΔΩΡΟ σιδερώστρα»). */
export const isGiftName = (name: string) => /δ[ωώ]ρ/i.test(name);
/**
 * Είδος σετ: με δώρο αν το λέει το όνομα ή αν ΟΛΑ τα άλλα μέλη πουλιούνται στο site· αλλιώς εξαρτήματα. Αρκεί ένα μέλος
 * που δεν πουλιέται μόνο του (εξωτερική μονάδα) για «εξαρτήματα»: κλιματιστικό «Summer» με ανεμιστήρα LIFE OSTRO δεν
 * γίνεται «με δώρο» — αλλιώς η εσωτερική μονάδα έβγαινε και μόνη της στη βιτρίνα.
 */
export const setKind = (name: string, lines: { mtrl: number }[], main: number, sold: (mtrl: number) => boolean): "parts" | "gift" => {
  const others = lines.filter((l) => l.mtrl !== main);
  return isGiftName(name) || (others.length > 0 && others.every((l) => sold(l.mtrl))) ? "gift" : "parts";
};

/** Τι θα κάνει η μαζική αλλαγή «Πωλείται και μόνο του»: πόσα αλλάζουν ρύθμιση, πόσα κρύβονται από / εμφανίζονται στις λίστες. */
export function soldAloneChange(rows: { mode: string; soldAlone: boolean; mainOfParts: boolean }[], mode: string): { changed: number; hide: number; show: number } {
  let changed = 0, hide = 0, show = 0;
  for (const r of rows) {
    if (r.mode !== mode) changed++;
    const next = soldAloneFor(mode, r.mainOfParts);
    if (r.soldAlone && !next) hide++;
    if (!r.soldAlone && next) show++;
  }
  return { changed, hide, show };
}

/**
 * Εμποδίζει το κύριο είδος το σετ;
 *
 * Όταν δεν υπάρχει, χάθηκε από το ERP, είναι ανενεργό εκεί **ή έχει «Εξαίρεση Web»** (MTREXTRA.BOOL04). Ο κανόνας της
 * 3/11/2026 («η εξαίρεση δεν ρίχνει το σετ») ήταν λάθος: είχε «επαληθευτεί» στο TRN/TRG-871ZR, του οποίου το κύριο είδος
 * ΔΕΝ είναι εξαιρεμένο. Αντιπαραβολή 21/11/2026 με τις 2.180 σελίδες του ζωντανού euronics.gr: από 523 σετ με εξαιρεμένο
 * κύριο είδος το παλιό site δείχνει 1. Η εξαίρεση κλείνει το σετ (π.χ. LG GMX945MC9F + δώρο φριτέζα, SPCS 291).
 */
export const mainBlocksSet = (main: { active: boolean; missing: boolean; webExcluded?: boolean } | null | undefined): boolean =>
  !main || main.missing || !main.active || !!main.webExcluded;

/** Ζωντανό σετ: ενεργό στο SoftOne, έχει ξεκινήσει (FROMDATE) και δεν έχει λήξει — η FINALDATE ισχύει όλη την ημέρα. */
export function setLive(s: { active: boolean; fromDate: Date | null; finalDate: Date | null }, now: Date): boolean {
  if (!s.active) return false;
  if (s.fromDate && s.fromDate.getTime() > now.getTime()) return false;
  return !s.finalDate || s.finalDate.getTime() + 86_400_000 > now.getTime();
}

/**
 * Τρέχοντα σετ: ζωντανά, έγκυρα και, ανά κύριο είδος, μόνο το νεότερο (FROMDATE, μετά SPCS). Στο SoftOne όταν αλλάζει η
 * προσφορά ενός είδους φτιάχνεται νέο «Set ειδών» και το παλιό μένει ενεργό χωρίς λήξη (π.χ. LG WS5D7230S: 620 με εστία →
 * 685 με ταψί + multi, 30/11/2026)· το νεότερο το αντικαθιστά.
 */
export function currentSets<S extends { spcs: number; mtrl: number; active: boolean; fromDate: Date | null; finalDate: Date | null; lines: { mtrl: number }[] }>(sets: S[], now: Date): Set<number> {
  const best = new Map<number, S>();
  for (const s of sets) {
    if (!setLive(s, now) || !validSet(s.lines, s.mtrl)) continue;
    const b = best.get(s.mtrl), t = s.fromDate?.getTime() ?? 0, bt = b?.fromDate?.getTime() ?? 0;
    if (!b || t > bt || (t === bt && s.spcs > b.spcs)) best.set(s.mtrl, s);
  }
  return new Set([...best.values()].map((s) => s.spcs));
}

/**
 * Στοιχεία αποστολής ενός σετ από τα μέλη του: βάρος = Σ βάρος × ποσότητα (άγνωστο αν λείπει κάποιο — όχι υποεκτίμηση),
 * διαστάσεις = του μεγαλύτερου (σε όγκο) μέλους, γιατί κάθε μέλος ταξιδεύει σε δικό του δέμα.
 */
export function setShipFacts(members: { weightKg: number | null; dims: [number, number, number] | null; qty: number }[]): { weightKg: number | null; dimsCm: [number, number, number] | null } {
  const known = members.every((m) => m.weightKg != null && m.weightKg > 0);
  const weightKg = known && members.length ? Math.round(members.reduce((a, m) => a + m.weightKg! * (m.qty || 1), 0) * 1000) / 1000 : null;
  const vol = (d: [number, number, number]) => d[0] * d[1] * d[2];
  const dimsCm = members.reduce<[number, number, number] | null>((a, m) => (m.dims && (!a || vol(m.dims) > vol(a)) ? m.dims : a), null);
  return { weightKg, dimsCm };
}
