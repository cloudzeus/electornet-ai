// Κάθετος κατάλογος: κάθε προϊόν είναι ΜΠΛΟΚ γραμμών «ετικέτα | τιμή» (πρώτη γραμμή το όνομα), με κενή γραμμή ανάμεσα.
// Εδώ γίνεται οριζόντιος πίνακας (μία γραμμή ανά προϊόν) ΠΡΙΝ από οτιδήποτε άλλο, όπως και οι μετατροπές μονάδων του
// XML: έτσι η υπάρχουσα μηχανή εισαγωγής (επικεφαλίδα, στήλες, προεπισκόπηση, εκτέλεση) δεν μαθαίνει ποτέ τη διαφορά.
// Καθαρή TS.

/** `products` = μπλοκ, `labels` = διαφορετικές ετικέτες που έγιναν στήλες. */
export interface VerticalFold { matrix: string[][]; products: number; labels: number }

/** Η επικεφαλίδα της στήλης με το όνομα του προϊόντος — το «ονομα» είναι ήδη συνώνυμο του πεδίου «Όνομα». */
export const VERTICAL_NAME = "Όνομα";

const txt = (v: unknown) => String(v ?? "").trim();
/** Στήλες με περιεχόμενο σε μια γραμμή (η τελευταία γεμάτη + 1). */
const widthOf = (r: string[]) => { let w = 0; (r ?? []).forEach((c, i) => { if (txt(c)) w = i + 1; }); return w; };

/**
 * Σπάει τον πίνακα σε μπλοκ στις κενές γραμμές. Προϊόν = μπλοκ με όνομα και ≥ 2 ζεύγη· τα κοντύτερα (τίτλος αρχείου,
 * σημείωση στο τέλος) πετιούνται, αλλά μόνο αν είναι λίγα — αλλιώς το φύλλο δεν είναι κάθετος κατάλογος.
 * shortcut: μόνο δύο στήλες (ετικέτα | τιμή) και κενή γραμμή ως χωρίστρα — κατάλογος με τρίτη στήλη (π.χ. μονάδα) ή
 * χωρίς κενές γραμμές θέλει δική του απόφαση για το πού πάει η τρίτη στήλη / πού κόβει το μπλοκ.
 */
function blocksOf(matrix: string[][], least: number): { name: string; pairs: [string, string][] }[] | null {
  if (Math.max(0, ...matrix.map(widthOf)) !== 2) return null;
  const full: string[][][] = [];
  let cur: string[][] = [];
  for (const raw of [...matrix, []]) {
    const row = (raw ?? []).map(txt);
    if (row.some(Boolean)) { cur.push(row); continue; }
    if (cur.length) full.push(cur);
    cur = [];
  }
  const products = full.filter((g) => g.length >= 3);
  // ως δύο κοντά μπλοκ περνάνε πάντα (τίτλος πάνω, σημείωση κάτω)· σε μεγάλο φύλλο, ως το 20 %
  if (products.length < least || full.length - products.length > Math.max(2, 0.2 * full.length)) return null;
  return products.map((g) => ({ name: txt(g[0][0]), pairs: g.slice(1).map((r) => [txt(r[0]), txt(r[1])] as [string, string]) }));
}

/**
 * Οριζόντιος πίνακας από κάθετο κατάλογο, ή `null` αν το φύλλο δεν είναι κάθετο.
 *
 * Υπογραφή του κάθετου: δύο στήλες, μπλοκ χωρισμένα με κενή γραμμή, κάθε μπλοκ με όνομα και ≥ 2 ζεύγη, τα ονόματα των
 * μπλοκ σχεδόν όλα διαφορετικά (≥ 80 %) και οι ετικέτες να επαναλαμβάνονται στα μπλοκ (≥ 50 % σε δύο ή περισσότερα).
 * Μια κανονική λίστα δύο στηλών (κωδικός | τιμή) δεν περνά: οι «ετικέτες» της δεν επαναλαμβάνονται.
 *
 * `known`: ετικέτες από φύλλα του ΙΔΙΟΥ αρχείου που αναγνωρίστηκαν ήδη ως κάθετα. Τότε μετράει και η γνωστή ετικέτα,
 * οπότε περνά και φύλλο με ένα μόνο προϊόν ή με ανόμοια χαρακτηριστικά — ο τιμοκατάλογος δύο στηλών όμως μένει έξω,
 * γιατί οι κωδικοί του δεν είναι ετικέτες κανενός άλλου φύλλου.
 *
 * Έξοδος: πρώτη γραμμή οι επικεφαλίδες («Όνομα» + οι ετικέτες με τη σειρά που πρωτοεμφανίζονται), μετά μία γραμμή ανά
 * προϊόν. Ετικέτα δύο φορές στο ίδιο μπλοκ: κρατιέται η πρώτη τιμή.
 */
export function foldVertical(matrix: string[][], opts?: { known?: ReadonlySet<string> }): VerticalFold | null {
  const known = opts?.known?.size ? opts.known : null;
  const blocks = blocksOf(matrix, known ? 1 : 2);
  if (!blocks) return null;
  const names = blocks.map((b) => b.name).filter(Boolean);
  if (names.length < blocks.length || new Set(names).size < 0.8 * blocks.length) return null;
  const inBlocks = new Map<string, number>();
  for (const b of blocks) for (const l of new Set(b.pairs.map((p) => p[0]).filter(Boolean))) inBlocks.set(l, (inBlocks.get(l) ?? 0) + 1);
  if (!inBlocks.size) return null;
  const shared = [...inBlocks].filter(([l, n]) => n >= 2 || known?.has(l)).length;
  if (shared < 0.5 * inBlocks.size) return null;
  const labels = [...inBlocks.keys()];
  const at = new Map(labels.map((l, i) => [l, i + 1]));
  const rows = blocks.map((b) => {
    const row = [b.name, ...labels.map(() => "")];
    for (const [l, v] of b.pairs) { const i = at.get(l); if (i != null && !row[i]) row[i] = v; }
    return row;
  });
  return { matrix: [[VERTICAL_NAME, ...labels], ...rows], products: blocks.length, labels: labels.length };
}
