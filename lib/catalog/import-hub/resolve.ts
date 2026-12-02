import "server-only";
import { db } from "@/lib/db";
import { eanVariants, sameEan } from "@/lib/data-import";
import { findOffWebItems, ITEM_FIELDS, mapItem } from "@/lib/softone/catalog";
import { selectorRows } from "@/lib/softone/lookups";
import type { ExtraItem } from "@/lib/catalog/supplier-import";
import { mergeFound, missingKeys, type FoundItem, type ResolveKeys } from "./resolve-core";

/**
 * **Κοινός εντοπισμός ειδών** για κάθε εισαγωγή/απενεργοποίηση: ό,τι δίνει ο χρήστης (MTRL, κωδικός, barcode) ψάχνεται
 * πρώτα στον καθρέφτη μας (μόνο είδη του web), μετά ζωντανά στο SoftOne για τα ενεργά εκτός web, και τέλος — για όσα
 * ακόμη λείπουν — για τα ανενεργά, που ούτε ο καθρέφτης ούτε το GetTable τα βλέπουν. Μόνο ανάγνωση.
 * Το `extra` έχει το πλήρες `ExtraItem` των ζωντανών ειδών, για το `planImport` / `applyImport`.
 */
export async function resolveItems(keys: ResolveKeys): Promise<{ items: FoundItem[]; extra: Map<number, ExtraItem> }> {
  const t = (s?: string | null) => (s ?? "").trim();
  const mtrls = [...new Set(keys.mtrls.filter((n) => Number.isInteger(n) && n > 0))];
  const codes = [...new Set(keys.codes.map(t).filter(Boolean))];
  const barcodes = [...new Set(keys.barcodes.map(t).filter(Boolean))];
  // Barcode που δεν είναι έγκυρο EAN ψάχνεται όπως είναι γραμμένο
  const forms = (bs: string[]) => [...new Set(bs.flatMap((b) => { const v = eanVariants(b); return v.length ? v : [b]; }))];

  // 1. καθρέφτης
  const select = { mtrl: true, code: true, name: true, barcode: true, factoryCode: true, active: true, webExcluded: true, specGroupS1Id: true, webCat1: true, webCat2: true, manufacturerS1Id: true, vatS1Id: true, shortDesc: true, longDesc: true, stockCentral: true, eshopPrice: true } as const;
  const find = (where: object) => db.s1Item.findMany({ where: { missing: false, ...where }, select, orderBy: { mtrl: "asc" } });
  // Λίστες `in` σε κομμάτια: το όριο παραμέτρων ανά ερώτημα είναι 32.767
  const part = async <T>(vals: T[], fn: (p: T[]) => Promise<Awaited<ReturnType<typeof find>>>) => { const o: Awaited<ReturnType<typeof find>> = []; for (let i = 0; i < vals.length; i += 5000) o.push(...(await fn(vals.slice(i, i + 5000)))); return o; };
  const rows = (await Promise.all([
    part(mtrls, (p) => find({ mtrl: { in: p } })),
    part(codes, (p) => find({ code: { in: p, mode: "insensitive" } })),
    part(forms(barcodes), (p) => find({ barcode: { in: p } })),
    part(codes, (p) => find({ factoryCode: { in: p, mode: "insensitive" } })),
  ])).flat();
  const brands = await db.brand.findMany({ where: { s1Id: { not: null } }, select: { id: true, s1Id: true } });
  const brandOfS1 = new Map(brands.map((b) => [b.s1Id!, b.id]));
  const brandOf = (m: number | null | undefined) => (m != null ? brandOfS1.get(String(m)) ?? null : null);
  const mirror: FoundItem[] = rows.map((i) => ({
    mtrl: i.mtrl, code: i.code, name: i.name, barcode: i.barcode, factoryCode: i.factoryCode, brandId: brandOf(i.manufacturerS1Id),
    active: i.active, onWeb: true, webExcluded: i.webExcluded, specGroupS1Id: i.specGroupS1Id, webCat1: i.webCat1, webCat2: i.webCat2, source: "mirror",
    stock: Number(i.stockCentral ?? 0), price: i.eshopPrice, manufacturerS1Id: i.manufacturerS1Id, vatS1Id: i.vatS1Id, shortDesc: i.shortDesc, longDesc: i.longDesc,
  }));

  // 2. ενεργά είδη του ERP εκτός καθρέφτη (χωρίς web κατηγορία): υπάρχουν, αλλά στο eshop δεν φαίνονται
  const miss1 = missingKeys({ mtrls, codes, barcodes }, mirror);
  const off = await findOffWebItems({ mtrls: miss1.mtrls, codes: miss1.codes, barcodes: forms(miss1.barcodes) });
  const extra = new Map<number, ExtraItem>(off.map((o) => [o.mtrl, o]));
  const live: FoundItem[] = off.map((o) => ({
    mtrl: o.mtrl, code: o.code, name: o.name, barcode: o.barcode, factoryCode: o.factoryCode, brandId: brandOf(o.manufacturerS1Id),
    active: true, onWeb: false, webExcluded: false, specGroupS1Id: o.specGroupS1Id, webCat1: o.webCat1, webCat2: o.webCat2, source: "live",
    stock: 0, price: null, manufacturerS1Id: o.manufacturerS1Id, vatS1Id: o.vatS1Id, shortDesc: null, longDesc: null,
  }));

  // 3. ανενεργά: το selectorFields τα βλέπει, αλλά ένα κλειδί ανά κλήση
  // shortcut: έως 40 κλήσεις ανά resolveItems (πρώτα κωδικοί, μετά barcode), σειριακά· αν χρειαστούν μεγάλες λίστες ανενεργών, να γίνει δέσμη/παραλληλία με ρυθμό
  const miss2 = missingKeys(miss1, [...mirror, ...live]);
  const inactive: FoundItem[] = [];
  const probes = [...miss2.codes.map((v) => ({ key: "CODE", v })), ...miss2.barcodes.map((v) => ({ key: "CODE1", v }))].slice(0, 40);
  for (const { key, v } of probes) {
    const hit = (await selectorRows("MTRL", key, v, [...ITEM_FIELDS, "SODTYPE"]).catch(() => [])).find((x) => (!x.SODTYPE || Number(x.SODTYPE) === 51) && (key === "CODE" ? t(x.CODE).toLowerCase() === v.toLowerCase() : sameEan(x.CODE1, v)));
    const m = hit ? mapItem(ITEM_FIELDS.map((f) => hit[f] ?? "")) : null;
    if (!m) continue;
    inactive.push({
      mtrl: m.mtrl, code: m.code, name: m.name, barcode: m.barcode, factoryCode: m.factoryCode, brandId: brandOf(m.manufacturerS1Id),
      active: m.active, onWeb: false, webExcluded: false, specGroupS1Id: m.specGroupS1Id, webCat1: m.webCat1, webCat2: m.webCat2, source: "inactive",
      stock: 0, price: null, manufacturerS1Id: m.manufacturerS1Id, vatS1Id: m.vatS1Id, shortDesc: null, longDesc: null,
    });
  }
  return { items: mergeFound(mirror, live, inactive), extra };
}
