import "server-only";
import { setShipFacts } from "@/lib/catalog/set-core";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { categoryPaths } from "@/lib/warranty/pricing";
import { decideShipping, courierKg, normalizeBulkyRules, shippingWeight, type BulkyRules, type ShipVerdict } from "./bulky";

/**
 * Οι κανόνες «μεγάλων συσκευών» της διαχείρισης (Εμπόριο → Αποστολές & μεγάλες συσκευές): επιλογή ανά κατηγορία και όρια
 * βάρους / μεγέθους. Setting «shipping.bulky», χωρίς αλλαγή σχήματος· 60″ στη μνήμη.
 */
const SECTION = "shipping.bulky";
let mem: { at: number; v: BulkyRules } | null = null;

export async function getBulkyRules(): Promise<BulkyRules> {
  if (mem && Date.now() - mem.at < 60_000) return mem.v;
  const row = await db.setting.findUnique({ where: { section: SECTION } }).catch(() => null);
  const v = normalizeBulkyRules(row?.data);
  mem = { at: Date.now(), v };
  return v;
}

export async function saveBulkyRules(raw: unknown, userId: string) {
  const before = await getBulkyRules();
  const after = normalizeBulkyRules(raw);
  const data = after as unknown as Prisma.InputJsonValue;
  await db.setting.upsert({ where: { section: SECTION }, update: { data, updatedById: userId }, create: { section: SECTION, data, updatedById: userId } });
  mem = null;
  return { before, after };
}

export type ShipLimit = ShipVerdict & { weightKg: number | null; dimsCm: [number, number, number] | null; categoryPath: string[] };
/** Τα στοιχεία ενός προϊόντος που κρίνουν την αποστολή (χωρίς τους κανόνες): κατηγορία με τις γονικές, βάρος, διαστάσεις. */
export type ShipFactsRow = { id: string; categoryId: string; path: string[]; weightKg: number | null; dimsCm: [number, number, number] | null };

/** Βάρος (το δέμα που παραλαμβάνει ο courier): ERP μικτό (GWEIGHT) → ERP CCCWEIGHT → βάρος του eshop (Product.weightKg) → χαρακτηριστικά (πρώτα της συσκευασίας)· διαστάσεις: ERP (CCCLENGTH/WIDTH/HEIGHT) → χειροκίνητες του eshop. */
export async function shippingFacts(productIds: string[]): Promise<ShipFactsRow[]> {
  const ids = [...new Set(productIds.filter(Boolean))];
  if (!ids.length) return [];
  const [prods, specs, manual] = await Promise.all([
    db.product.findMany({ where: { id: { in: ids } }, select: { id: true, categoryId: true, erpCode: true, setSpcs: true, weightKg: true } }),
    db.spec.findMany({ where: { productId: { in: ids }, key: { contains: "άρος", mode: "insensitive" } }, select: { productId: true, key: true, value: true } }),
    // διαστάσεις που επιβεβαίωσε ο διαχειριστής στο eshop: ισχύουν όταν το ERP δεν έχει (όπως το Product.weightKg για το βάρος)
    db.productDimension.findMany({ where: { productId: { in: ids }, source: "manual" }, select: { productId: true, w: true, h: true, d: true } }),
  ]);
  const md = new Map(manual.map((m) => [m.productId, [m.d, m.w, m.h] as [number, number, number]]));
  // σετ: τα μέλη του (κάθε μέλος σε δικό του δέμα) — βάρος = άθροισμα, διαστάσεις = του μεγαλύτερου
  const spcs = prods.flatMap((p) => (p.setSpcs != null ? [p.setSpcs] : []));
  const setLines = spcs.length ? await db.s1SetLine.findMany({ where: { spcs: { in: spcs } }, select: { spcs: true, mtrl: true, qty: true } }) : [];
  const mtrls = [...new Set([...prods.map((p) => Number(p.erpCode)), ...setLines.map((l) => l.mtrl)])].filter((n) => Number.isInteger(n) && n > 0);
  const [items, paths] = await Promise.all([
    mtrls.length ? db.s1Item.findMany({ where: { mtrl: { in: mtrls } }, select: { mtrl: true, lengthCm: true, widthCm: true, heightCm: true, weightKg: true, grossWeightKg: true } }) : Promise.resolve([]),
    categoryPaths(prods.map((p) => p.categoryId)),
  ]);
  const im = new Map(items.map((i) => [String(i.mtrl), i]));
  const sm = new Map<string, { key: string; value: string }[]>();
  for (const s of specs) sm.set(s.productId, [...(sm.get(s.productId) ?? []), s]);
  return prods.map((p) => {
    if (p.setSpcs != null) {
      const seen = new Set<number>();
      const members = setLines.filter((l) => l.spcs === p.setSpcs && (seen.has(l.mtrl) ? false : (seen.add(l.mtrl), true))).map((l) => {
        const it = im.get(String(l.mtrl));
        return { weightKg: courierKg(it), dims: it?.lengthCm && it.widthCm && it.heightCm ? ([it.lengthCm, it.widthCm, it.heightCm] as [number, number, number]) : null, qty: l.qty };
      });
      const f = setShipFacts(members);
      return { id: p.id, categoryId: p.categoryId, path: paths.get(p.categoryId) ?? [], weightKg: f.weightKg ?? p.weightKg ?? shippingWeight(sm.get(p.id) ?? []), dimsCm: f.dimsCm };
    }
    const it = p.erpCode ? im.get(p.erpCode) : undefined;
    const dimsCm = it?.lengthCm && it.widthCm && it.heightCm ? ([it.lengthCm, it.widthCm, it.heightCm] as [number, number, number]) : md.get(p.id) ?? null;
    const weightKg = courierKg(it) ?? p.weightKg ?? shippingWeight(sm.get(p.id) ?? []);
    return { id: p.id, categoryId: p.categoryId, path: paths.get(p.categoryId) ?? [], weightKg, dimsCm };
  });
}

/** Courier / θυρίδα ανά προϊόν με τους τρέχοντες (ή δοκιμαστικούς) κανόνες. */
export async function shippingLimits(productIds: string[], rulesOverride?: BulkyRules): Promise<Map<string, ShipLimit>> {
  const [rules, facts] = await Promise.all([rulesOverride ?? getBulkyRules(), shippingFacts(productIds)]);
  return new Map(facts.map((f) => [f.id, { ...decideShipping({ categoryPath: f.path, weightKg: f.weightKg, dimsCm: f.dimsCm }, rules), weightKg: f.weightKg, dimsCm: f.dimsCm, categoryPath: f.path }]));
}

/** Τα στοιχεία όλων των ενεργών προϊόντων (5′ στη μνήμη) — για την επίπτωση των κανόνων σε πραγματικό χρόνο. */
let factsMem: { at: number; rows: ShipFactsRow[] } | null = null;
export async function allShippingFacts(): Promise<ShipFactsRow[]> {
  if (factsMem && Date.now() - factsMem.at < 300_000) return factsMem.rows;
  const ids = (await db.product.findMany({ where: { active: true }, select: { id: true } })).map((p) => p.id);
  const rows = await shippingFacts(ids);
  factsMem = { at: Date.now(), rows };
  return rows;
}

/** Πόσα πάνε με courier, με μεταφορική, μόνο από κατάστημα, σε θυρίδα, χωρίς στοιχεία — και ανά κατηγορία. */
export function tallyShipping(rows: ShipFactsRow[], rules: BulkyRules) {
  const t = { courier: 0, freight: 0, store: 0, locker: 0, unknown: 0, storeByCat: {} as Record<string, number>, freightByCat: {} as Record<string, number> };
  for (const f of rows) {
    const v = decideShipping({ categoryPath: f.path, weightKg: f.weightKg, dimsCm: f.dimsCm }, rules);
    if (v.courier) t.courier++;
    else if (v.freight) { t.freight++; t.freightByCat[f.categoryId] = (t.freightByCat[f.categoryId] ?? 0) + 1; }
    else { t.store++; t.storeByCat[f.categoryId] = (t.storeByCat[f.categoryId] ?? 0) + 1; }
    if (v.locker) t.locker++;
    if (f.weightKg == null && !f.dimsCm) t.unknown++;
  }
  return t;
}
