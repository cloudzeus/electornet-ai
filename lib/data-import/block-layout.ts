// Κατάλογος «σε μπλοκ» (π.χ. Midea): κάθε προϊόν είναι ένας τίτλος (συχνά συγχωνευμένος σε 2 στήλες) και από κάτω γραμμές
// «χαρακτηριστικό | τιμή», με κενή γραμμή ανάμεσα· συχνά ένα φύλλο ανά κατηγορία. Μετατρέπεται σε κανονικό πίνακα (ένα
// προϊόν ανά γραμμή) ώστε να περάσει από τον ίδιο οδηγό εισαγωγής. Καθαρή TS — χωρίς βάση και δίκτυο.
import { norm } from "./values";

export interface BlockSheetIn { name: string; matrix: string[][] }
export interface BlockSummary {
  /** φύλλα που μετατράπηκαν, με πόσα προϊόντα το καθένα (πριν από την ένωση των διπλών) */
  sheets: { name: string; products: number }[];
  products: number;
  labels: number;
  withEan: number;
  withModel: number;
  /** χωρίς EAN και χωρίς μοντέλο στον τίτλο: ταιριάζουν μόνο με το όνομα */
  noCode: number;
  /** ίδιο προϊόν (ίδιο EAN, μοντέλο ή τίτλος) σε περισσότερα φύλλα: κρατιέται μία γραμμή, κατηγορία το πρώτο φύλλο */
  duplicates: { title: string; sheets: string[] }[];
  /** το φύλλο με τα περισσότερα «χωρίς κωδικό» (π.χ. τα split κλιματιστικά), για να ξέρει ο χρήστης πού να κοιτάξει */
  noCodeTop: { sheet: string; count: number } | null;
  /** ένα προϊόν «πριν → μετά»: κατά προτίμηση με EAN και μοντέλο, ώστε να φαίνεται πού πάει κάθε κομμάτι */
  example: { title: string; category: string; model: string; ean: string; specs: number; pairs: [string, string][] } | null;
}

/** Οι στήλες του πίνακα που φτιάχνεται — ονόματα που ο οδηγός αναγνωρίζει μόνος του (όνομα, κατηγορία, μοντέλο, barcode, κελί χαρακτηριστικών). */
export const BLOCK_HEADERS = ["Όνομα", "Κατηγορία", "Μοντέλο", "EAN", "Χαρακτηριστικά"] as const;
export const BLOCK_SHEET = "Όλα τα φύλλα (μετατροπή)";

type Block = { sheet: string; title: string; pairs: [string, string][] };

const t = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim();
const EAN_LABEL = /^(ean|barcode|gtin)\b/i;

/** Μπλοκ ενός φύλλου, ή null αν το φύλλο δεν έχει αυτή τη μορφή (πίνακας με περισσότερες στήλες, χωρίς τίτλους, λίγα ζεύγη). */
export function sheetBlocks(sheet: BlockSheetIn): Block[] | null {
  const blocks: Block[] = [];
  let cur: Block | null = null, prevBlank = true, rows = 0, wide = 0, pairRows = 0;
  for (const r of sheet.matrix) {
    const a = t(r?.[0]), b = t(r?.[1]);
    const extra = (r ?? []).slice(2).some((c) => t(c));
    if (!a && !b && !extra) { prevBlank = true; continue; }
    rows++;
    if (extra) wide++;
    // τίτλος: συγχωνευμένο κελί (ίδιο κείμενο και στις δύο στήλες) ή μόνο η πρώτη στήλη μετά από κενή γραμμή
    if (a && (a === b || (!b && (prevBlank || !cur)))) { cur = { sheet: sheet.name, title: a, pairs: [] }; blocks.push(cur); }
    else if (cur && a && b) { cur.pairs.push([a, b]); pairRows++; }
    else if (cur && !a && b && cur.pairs.length) cur.pairs[cur.pairs.length - 1][1] += `, ${b}`; // τιμή σε δεύτερη γραμμή
    prevBlank = false;
  }
  const real = blocks.filter((x) => x.pairs.length);
  if (!real.length || wide > rows * 0.05 || pairRows < rows * 0.6 || pairRows < real.length * 3) return null;
  return real;
}

/** Μοντέλο από τον τίτλο: η τελευταία λέξη με κεφαλαία + ≥ 2 ψηφία, ≥ 6 χαρακτήρες («MDRB593FGE45», «MF110W70B/W-GR»· όχι «24kBTU», «MFA2U»). */
export function modelFromTitle(title: string): string | null {
  const ok = (w: string) => /^[\p{Lu}0-9][\p{Lu}0-9\-/().]{5,}$/u.test(w) && (w.match(/\d/g)?.length ?? 0) >= 2 && /\p{Lu}/u.test(w) && !/btu/i.test(w);
  return t(title).split(" ").filter(ok).pop() ?? null;
}

// Διαχωριστές του κελιού χαρακτηριστικών (νέα γραμμή, tab, «|», «•», «·», «;») δεν πρέπει να υπάρχουν μέσα σε ετικέτα ή τιμή.
// Γραμμή «ετικέτα<TAB>τιμή»: το parseSpecCell δέχεται την ετικέτα χωρίς τον κανόνα «μοιάζει με ετικέτα» (εδώ ήταν δική της στήλη).
const safe = (s: string) => s.replace(/\|/g, "/").replace(/[•·;]/g, ",").replace(/\s+/g, " ").trim();

/**
 * Όλα τα φύλλα «σε μπλοκ» → ένας πίνακας (επικεφαλίδα `BLOCK_HEADERS`, ένα προϊόν ανά γραμμή). Επαναλαμβανόμενη ετικέτα στο ίδιο
 * μπλοκ ενώνεται («Επιπλέον χαρακτηριστικά» ×5 → μία τιμή). null αν κανένα φύλλο δεν έχει αυτή τη μορφή.
 */
export function blockLayout(sheets: BlockSheetIn[]): { matrix: string[][]; converted: Set<string>; summary: BlockSummary } | null {
  const per = sheets.map((s) => ({ s, b: sheetBlocks(s) })).filter((x): x is { s: BlockSheetIn; b: Block[] } => !!x.b);
  if (!per.length) return null;
  type Row = { title: string; sheets: string[]; model: string | null; ean: string | null; specs: Map<string, { label: string; values: string[] }>; eanLabel?: string };
  const rows: Row[] = [], byKey = new Map<string, Row>(), labels = new Set<string>();
  for (const { b } of per) for (const blk of b) {
    const specs = new Map<string, { label: string; values: string[] }>();
    let ean: string | null = null, eanLabel: string | undefined;
    for (const [l, v] of blk.pairs) {
      if (EAN_LABEL.test(l)) { if (!ean) { ean = v.replace(/\D/g, "") || null; eanLabel = l; } continue; }
      const k = norm(l), s = specs.get(k);
      if (s) { if (!s.values.includes(v)) s.values.push(v); } else specs.set(k, { label: l, values: [v] });
    }
    const model = modelFromTitle(blk.title);
    const keys = [ean && `e:${ean}`, model && `m:${norm(model)}`, `t:${norm(blk.title)}`].filter((x): x is string => !!x);
    const same = keys.map((k) => byKey.get(k)).find(Boolean);
    if (same) {
      if (!same.sheets.includes(blk.sheet)) same.sheets.push(blk.sheet);
      for (const [k, s] of specs) if (!same.specs.has(k)) same.specs.set(k, s);
      if (!same.ean && ean) { same.ean = ean; same.eanLabel = eanLabel; }
    } else {
      const row: Row = { title: blk.title, sheets: [blk.sheet], model, ean, specs, eanLabel };
      rows.push(row);
      for (const k of keys) byKey.set(k, row);
      continue;
    }
    for (const k of keys) byKey.set(k, same);
  }
  const matrix: string[][] = [[...BLOCK_HEADERS]];
  for (const r of rows) {
    for (const k of r.specs.keys()) labels.add(k);
    const cell = [...r.specs.values()].map((s) => `${safe(s.label)}\t${safe(s.values.join(", "))}`).join("\n");
    matrix.push([r.title, r.sheets[0], r.model ?? "", r.ean ?? "", cell]);
  }
  const noCode = rows.filter((r) => !r.ean && !r.model);
  const bySheet = new Map<string, number>();
  for (const r of noCode) bySheet.set(r.sheets[0], (bySheet.get(r.sheets[0]) ?? 0) + 1);
  const top = [...bySheet].sort((a, b) => b[1] - a[1])[0];
  const ex = rows.find((r) => r.ean && r.model) ?? rows.find((r) => r.ean || r.model) ?? rows[0];
  return {
    matrix,
    converted: new Set(per.map((x) => x.s.name)),
    summary: {
      sheets: per.map((x) => ({ name: x.s.name, products: x.b.length })),
      products: rows.length,
      labels: labels.size,
      withEan: rows.filter((r) => r.ean).length,
      withModel: rows.filter((r) => r.model).length,
      noCode: noCode.length,
      duplicates: rows.filter((r) => r.sheets.length > 1).map((r) => ({ title: r.title, sheets: r.sheets })),
      noCodeTop: top ? { sheet: top[0], count: top[1] } : null,
      example: ex ? {
        title: ex.title, category: ex.sheets[0], model: ex.model ?? "", ean: ex.ean ?? "", specs: ex.specs.size,
        pairs: [...[...ex.specs.values()].slice(0, 3).map((s): [string, string] => [s.label, s.values.join(", ")]), ...(ex.ean ? [[ex.eanLabel ?? "EAN", ex.ean] as [string, string]] : [])],
      } : null,
    },
  };
}
