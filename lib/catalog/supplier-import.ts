import "server-only";
import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import type { S1Item } from "@prisma/client";
import { slugify } from "@/lib/slug";
import { yesNoValue } from "@/lib/data-import/value-canon";
import { parseDescription } from "@/lib/softone/describe";
import { syncItem, type mapItem } from "@/lib/softone/catalog";
import { projectItem, projectFacetValues } from "@/lib/softone/project";
import { recordWrites, itemWrites, normWrite, type RunRef } from "@/lib/catalog/import-hub/history";
import { writeItem, createItem, readFields, writeSpecTable, writeWebPrice, webPriceWriteEnabled, writeWebExcluded, webFlagWriteEnabled, ITEM_FIELDS, type ItemChanges, type ItemField, type ItemErpRefs } from "@/lib/softone/item-write";
import { getTable } from "@/lib/softone/lookups";
import { applyMedia } from "@/lib/catalog/supplier-media";
import { matchProductEprel } from "@/lib/catalog/eprel-match";
import { FIELDS, plain, itemValues, loadGroups, composeMemo, memoIsHtml, type FieldKey, type ParsedFile, type ParsedRow } from "@/lib/catalog/supplier-sheet";
import { webNameOf, withWebName, leadSentence, newItemActivation, activateFailNote } from "@/lib/catalog/foreign-import/pending-core";
import { draftShortDesc } from "@/lib/catalog/marketing-copy";
import { blankOnly, newSpecs, fillBlankMemo, sameEan, buildMatchIndex, resolveMatches, type ForeignRow } from "@/lib/catalog/foreign-import/core";
import { tryLock, unlock, type LockMap, BATCH_CREATE_DEADLINE_MS, BATCH_DEADLINE_MESSAGE } from "@/lib/softone/item-create-core";
import { resolveItems } from "@/lib/catalog/import-hub/resolve";
import { readEshopPresence, readGapCurrent } from "@/lib/catalog/import-hub/eshop-presence";
import { wantedWebExcluded, type WebExcludedOpts } from "@/lib/catalog/foreign-import/plan-core";
import { eshopGaps, eshopTableGaps, eshopTags, writable, EXCLUDED_NOTE, type EshopFill, type EshopTag } from "@/lib/catalog/import-hub/eshop-gaps-core";
import { uncheckedWarning, probeFailedWarning, mapLimit, type FoundItem } from "@/lib/catalog/import-hub/resolve-core";
import { classifyRow, dupOfRows, lostEanWarning, withoutLostEan, retryDecision, rowFieldErrors, type RowKind } from "@/lib/catalog/supplier-import-core";
import { stdFollowCcc } from "@/lib/catalog/dims-missing-core";
import { enrichRows, fillFrom, applyBudget, pastDeadline, shortfalls, ENRICH_DEFAULT, SKIPPED_NOTE, LATE_NOTE, type EnrichOpts, type EnrichRow, type Enriched } from "@/lib/catalog/import-hub/enrich-sources";
import { loadValueMemory, type ValueMemory } from "@/lib/catalog/import-hub/value-memory";
import { seenChanged, SEEN_CHANGED, type PreviewRow, type Source } from "@/lib/data-import";
import { planRowPreview, PRICE_LABEL, FLAG_LABEL, PHOTO_LABEL, TABLE_LABEL } from "@/lib/catalog/supplier-import-preview";

/**
 * Μαζική εισαγωγή από template προμηθευτή. Δύο βήματα, και τα δύο υπολογίζονται από το ίδιο το αρχείο (τίποτα δεν
 * αποθηκεύεται ενδιάμεσα): `planImport` — τι θα γίνει σε κάθε γραμμή, χωρίς καμία εγγραφή· `applyImport` — εκτελεί τις
 * γραμμές που ζητήθηκαν, σε μικρές παρτίδες ώστε η οθόνη να δείχνει πρόοδο.
 *
 * Με «και στο SoftOne» οι αλλαγές γράφονται στο ERP (με έλεγχο σύγκρουσης και επαλήθευση) και το κατάστημα ενημερώνεται
 * από εκεί. Χωρίς αυτό γράφεται μόνο το κατάστημα — σε προϊόν του SoftOne η αλλαγή χάνεται όταν αλλάξει το είδος στο ERP.
 */
export interface ImportOptions {
  brandId?: string; toSoftone: boolean; activate: boolean;
  /** «Μόνο κενά» (υπάρχοντα είδη): συμπληρώνονται μόνο κενά πεδία και χαρακτηριστικά που λείπουν — τίποτα υπάρχον δεν αλλάζει */
  onlyBlank?: boolean;
  /** Είδη του SoftOne εκτός καθρέφτη (χωρίς web κατηγορία), όπως τα βρήκε ο έλεγχος — αλλιώς «Δεν βρέθηκε είδος με MTRL» */
  extraItems?: ExtraItem[];
  /** Έγκριση νέου είδους: ό,τι υπάρχει ήδη στο SoftOne είναι σφάλμα, ποτέ «συμπλήρωση» */
  createOnly?: boolean;
  /** «Μόνο συμπλήρωση» (Κέντρο εισαγωγής): όσα δεν υπάρχουν στο SoftOne μένουν «καμία αλλαγή» με σημείωση, δεν δημιουργούνται */
  noCreate?: boolean;
  /** Έναρξη του αιτήματος (Date.now()) ώστε το parse του αρχείου να μετρά στο όριο χρόνου της παρτίδας */
  startedAt?: number;
  /** Τιμή web του αρχείου ανά κλειδί γραμμής (`φύλλο#γραμμή`): συμπληρώνεται στο MTREXTRA.NUM04 μόνο όταν το SoftOne δεν έχει τιμή */
  webPrices?: Record<string, number>;
  /** `false`: δεν γίνεται έλεγχος κενών eshop (π.χ. στο πέρασμα «αντικατάσταση» του foreign, που τον έκανε ήδη το πέρασμα «μόνο κενά») */
  eshopGaps?: boolean;
  /** «Συμπλήρωση από Icecat και EPREL» (μόνο κενά· το αρχείο έχει προτεραιότητα). Απουσία = και τα δύο ανοιχτά· οι μηχανές που καλούν αυτήν με δικό τους εμπλουτισμό δίνουν ENRICH_OFF */
  enrich?: EnrichOpts;
  /** «Εξαίρεση Web» ειδών που υπάρχουν ήδη (keep/hide/show)· απουσία = καμία αλλαγή. Τα νέα είδη μπαίνουν πάντα κρυφά (το κάνει η έγκριση). */
  webExcluded?: WebExcludedOpts;
  /** Η γραμμή όπως την είδε ο χρήστης στην προεπισκόπηση (`seenSig`, ανά κλειδί): όποια διαφέρει τώρα δεν εκτελείται */
  seen?: Record<string, string>;
  /** Εσωτερικό: η συμπλήρωση έγινε ήδη (επανάληψη «υπάρχει ήδη» μέσα στην ίδια εκτέλεση) — δεν ξαναψάχνει */
  preEnriched?: Map<string, Enriched>;
  /** Η εκτέλεση για το ιστορικό/αναίρεση: ό,τι γράφεται στο SoftOne καταγράφεται σε αυτήν (απουσία = χωρίς καταγραφή) */
  run?: RunRef;
}
export type ExtraItem = NonNullable<ReturnType<typeof mapItem>>;
type Item = Pick<S1Item, "mtrl" | "code" | "name" | "webName" | "availText" | "extWarranty" | "barcode" | "factoryCode" | "missing" | "specGroupS1Id" | "webCat1" | "webCat2" | "shortDesc" | "longDesc" | "guaranteeMonths" | "widthCm" | "heightCm" | "lengthCm" | "weightKg" | "grossWeightKg">;
/** `source`: από πού ήρθε η τιμή όταν δεν είναι από το αρχείο («από Icecat» / «από EPREL») */
export interface Change { label: string; from: string; to: string; source?: Source }
export interface PlanRow {
  key: string; sheet: string; rowNo: number; groupS1Id: number; group: string;
  action: "create" | "update" | "fill" | "unchanged" | "error";
  /** με ποιο κλειδί βρέθηκε το είδος στο SoftOne */
  matchedBy?: "mtrl" | "code" | "ean";
  /** το είδος υπάρχει στο SoftOne αλλά δεν φαίνεται ακόμη στο eshop */
  entersEshop?: boolean;
  /** Τι συμπληρώνεται ανά επίπεδο eshop (πεδία MTRL, τιμή web, πίνακας χαρακτηριστικών) — μόνο για υπάρχοντα είδη με «και στο SoftOne» */
  eshopFill?: EshopTag[];
  title: string; mtrl?: number; code?: string; productId?: string;
  changes: Change[]; errors: string[]; warnings: string[];
  /** σημειώσεις Icecat / EPREL («Icecat: 14 χαρακτηριστικά, 6 φωτογραφίες», «EPREL: βρέθηκε (μοντέλο X)») */
  notes?: string[];
}
export interface Plan { brand: { id: string; name: string; s1Id: string | null } | null; kind: "existing" | "new" | "media" | null; rows: PlanRow[]; warnings: string[]; counts: Record<PlanRow["action"], number> }

// το μικτό βάρος δεν έχει στήλη στο template προμηθευτή (FIELDS)· έρχεται μόνο από τον οδηγό εισαγωγής
const LABEL = { ...Object.fromEntries(FIELDS.map((f) => [f.key, f.header])), grossWeightKg: ITEM_FIELDS.grossWeightKg.label, webName: ITEM_FIELDS.webName.label, availText: ITEM_FIELDS.availText.label, extWarranty: ITEM_FIELDS.extWarranty.label } as Record<FieldKey, string>;
const KIND = { ...Object.fromEntries(FIELDS.map((f) => [f.key, f.kind])), grossWeightKg: "num", webName: "text", availText: "text", extWarranty: "bool" } as Record<FieldKey, "text" | "int" | "num" | "bool">;
const EDITABLE: FieldKey[] = ["name", "webName", "availText", "extWarranty", "barcode", "factoryCode", "shortDesc", "descText", "guaranteeMonths", "widthCm", "heightCm", "lengthCm", "weightKg", "grossWeightKg"];
const toNum = (s: string) => { const n = Number(s.replace(/\s/g, "").replace(",", ".")); return Number.isFinite(n) ? n : NaN; };
const normField = (k: FieldKey, s: string | undefined | null) => {
  const v = (s ?? "").replace(/\r\n?/g, "\n").trim();
  if (!v) return "";
  // «ΝΑΙ»/«Yes»/«✓»/«1» → Ναι· ό,τι δεν λέει ρητά ναι ή όχι = καμία αλλαγή (ποτέ «Όχι» από άγνωστο κείμενο)
  if (KIND[k] === "bool") return yesNoValue(v) ?? (/^(1|y)$/i.test(v) ? "Ναι" : /^(0|n)$/i.test(v) ? "Όχι" : "");
  if (KIND[k] === "text") return v.replace(/[ \t]+$/gm, "");
  const n = toNum(v); return Number.isFinite(n) && n !== 0 ? String(Math.round(n * 1000) / 1000) : v;
};
export const WEB_GROUP_LABEL = "Web κατηγορία";
const photoChange = (n: number): Change => ({ label: PHOTO_LABEL, from: "—", to: String(n), source: "icecat" });
const short = (s: string) => (s.length > 70 ? `${s.slice(0, 67)}…` : s);

/** Ό,τι χρειάζεται και ο έλεγχος και η εκτέλεση: γραμμές με όλες τις αποφάσεις τους. */
/** `want`: κλειδιά γραμμών της εκτέλεσης — μόνο γι' αυτές διαβάζονται οι πίνακες eshop (η προεπισκόπηση τις διαβάζει όλες) */
async function decide(file: ParsedFile, opts: ImportOptions, want?: Set<string>) {
  const brandId = file.meta?.brandId ?? opts.brandId;
  const brand = brandId ? await db.brand.findUnique({ where: { id: brandId }, select: { id: true, name: true, s1Id: true } }) : null;
  const warnings = [...file.warnings];
  if (!brand) warnings.push("Δεν ξέρουμε σε ποια μάρκα ανήκει το αρχείο — διάλεξε μάρκα.");
  const lostOf = file.rows.map((r) => lostEanWarning(r.fields.barcode));
  // EAN που χάλασε από το Excel: μένει μόνο η προειδοποίηση — δεν γίνεται κλειδί αντιστοίχισης ούτε γράφεται
  const prows = file.rows.map((r) => ({ ...r, fields: withWebName(withoutLostEan(r.fields), brand?.name ?? null) }));
  const groups = await loadGroups([...new Set(prows.map((r) => r.groupS1Id))]);
  const t = (x?: string) => (x ?? "").trim();
  const kindOf = (r: ParsedRow): RowKind => file.meta?.kind === "new" ? "new" : file.meta?.kind === "existing" ? "existing" : r.fields.mtrl ? "existing" : "new";
  // Στα νέα, ο κωδικός που θα πάρει το είδος (κωδικός ή κωδικός κατασκευαστή) είναι και το κλειδί αναζήτησης
  const codeOf = (r: ParsedRow) => t(r.fields.code) || (kindOf(r) === "new" ? t(r.fields.factoryCode) : "");
  // Είδη που ο καλών έδωσε ήδη (π.χ. foreign/XML): μπαίνουν στον εντοπισμό και δεν ξαναψάχνονται
  const brandRows = await db.brand.findMany({ where: { s1Id: { not: null } }, select: { id: true, s1Id: true } });
  const brandOfS1 = new Map(brandRows.map((b) => [b.s1Id!, b.id]));
  const given: FoundItem[] = (opts.extraItems ?? []).map((o) => ({
    mtrl: o.mtrl, code: o.code, name: o.name, barcode: o.barcode, factoryCode: o.factoryCode, brandId: o.manufacturerS1Id != null ? brandOfS1.get(String(o.manufacturerS1Id)) ?? null : null,
    active: o.active, onWeb: false, webExcluded: false, specGroupS1Id: o.specGroupS1Id, webCat1: o.webCat1, webCat2: o.webCat2, source: o.active ? "live" : "inactive",
    stock: 0, price: null, manufacturerS1Id: o.manufacturerS1Id, vatS1Id: o.vatS1Id, shortDesc: null, longDesc: null,
  }));
  const gMtrl = new Set(given.map((g) => g.mtrl)), gCode = new Set(given.flatMap((g) => [g.code, g.factoryCode ?? ""]).filter(Boolean).map((c) => c.toLowerCase()));
  const keyMtrls = prows.map((r) => Number(r.fields.mtrl)).filter((n) => Number.isInteger(n) && n > 0 && !gMtrl.has(n));
  // Κοινός εντοπισμός (καθρέφτης, ενεργά εκτός web, ανενεργά): ένα είδος που υπάρχει ήδη δεν είναι ποτέ «νέο»
  const { items: fromResolve, extra: resolved, unchecked, probeFailed } = await resolveItems({
    mtrls: keyMtrls, codes: [...new Set(prows.map(codeOf).filter(Boolean))].filter((c) => !gCode.has(c.toLowerCase())),
    factoryCodes: [...new Set(prows.map((r) => t(r.fields.factoryCode)).filter(Boolean))].filter((c) => !gCode.has(c.toLowerCase())),
    barcodes: [...new Set(prows.map((r) => t(r.fields.barcode)).filter(Boolean))].filter((b) => !given.some((g) => sameEan(g.barcode, b))),
  }, { inactiveLimit: 40 });
  const found = [...fromResolve, ...given.filter((g) => !fromResolve.some((f) => f.mtrl === g.mtrl))];
  const foundOf = new Map(found.map((i) => [i.mtrl, i]));
  const index = buildMatchIndex(found);
  // Μία γραμμή τη φορά: το resolveMatches διαβάζει μόνο rowNo, fields και brandId
  const matches = prows.map((r) => resolveMatches([{ rowNo: r.rowNo, fields: { ...r.fields, code: codeOf(r) }, brandId: brand?.id ?? null } as unknown as ForeignRow], index)[0]);
  const multiSheet = new Set(prows.map((r) => r.sheet)).size > 1;
  const dups = dupOfRows(prows.map((r, i) => ({ rowNo: r.rowNo, sheet: r.sheet, mtrl: matches[i].mtrl, code: codeOf(r), barcode: r.fields.barcode, skip: matches[i].mtrl == null && !!matches[i].problem })));
  const matchedMtrls = [...new Set(matches.map((m) => m.mtrl).filter((x): x is number => x != null))];
  const [mirror, products] = await Promise.all([
    db.s1Item.findMany({ where: { mtrl: { in: matchedMtrls } } }),
    db.product.findMany({ where: { erpCode: { in: matchedMtrls.map(String) } }, select: { id: true, erpCode: true, brandId: true, title: true } }),
  ]);
  // Ζωντανό είδος εκτός καθρέφτη (ή «χαμένο» από αυτόν, γιατί βγήκε από το web) υπερισχύει της γραμμής του καθρέφτη
  const extra = new Map([...resolved.values(), ...(opts.extraItems ?? [])].map((x) => [x.mtrl, { ...x, missing: false }]));
  const items: Item[] = [...mirror.filter((m) => !(m.missing && extra.has(m.mtrl))), ...[...extra.values()].filter((x) => !mirror.some((m) => m.mtrl === x.mtrl && !m.missing))];
  const itemOf = new Map(items.map((i) => [i.mtrl, i]));
  const productOf = new Map(products.map((p) => [p.erpCode, p]));
  const seenBarcode = new Map<string, string>();

  // ---- Icecat / EPREL: αναζήτηση στον έλεγχο (με όριο χρόνου)· στην εκτέλεση ξανά, μόνο για τις γραμμές της παρτίδας ----
  const eo = opts.enrich ?? ENRICH_DEFAULT;
  let enriched = new Map<string, Enriched>(), valueMem: ValueMemory = {};
  if ((eo.icecat || eo.eprel) && opts.preEnriched) [enriched, valueMem] = [opts.preEnriched, await loadValueMemory([...groups.keys()])];
  else if (eo.icecat || eo.eprel) {
    const input: EnrichRow[] = [];
    prows.forEach((r, i) => {
      const key = `${r.sheet}#${r.rowNo}`, m = matches[i];
      if ((want && !want.has(key)) || (m.mtrl == null && (m.problem || opts.noCreate))) return; // «Μόνο συμπλήρωση»: τα νέα δεν ψάχνονται
      const it = m.mtrl != null ? itemOf.get(m.mtrl) : undefined;
      input.push({ key, ean: t(r.fields.barcode) || it?.barcode || null, code: codeOf(r) || it?.code || "", model: t(r.fields.factoryCode) || it?.factoryCode || null, brand: brand?.name ?? "", title: t(r.fields.name) || it?.name || "", groupS1Id: r.groupS1Id, productId: m.mtrl != null ? productOf.get(String(m.mtrl))?.id ?? null : null });
    });
    // φωτογραφίες μόνο σε είδος που δεν έχει καμία
    const pids = [...new Set(input.map((x) => x.productId).filter((x): x is string => !!x))];
    const withImage = new Set(pids.length ? (await db.media.findMany({ where: { productId: { in: pids }, kind: "image", hidden: false }, select: { productId: true }, distinct: ["productId"] })).map((m) => m.productId) : []);
    for (const x of input) x.hasImages = !!x.productId && withImage.has(x.productId);
    [enriched, valueMem] = await Promise.all([enrichRows(input, eo, undefined, want ? { budgetMs: applyBudget(opts.startedAt ?? Date.now()), cap: Infinity, laterNote: SKIPPED_NOTE } : {}), loadValueMemory([...groups.keys()])]);
  }

  const rows = prows.map((r, i) => {
    const g = groups.get(r.groupS1Id)!;
    const out: PlanRow & { raw: ParsedRow; item?: Item; memo?: string; webGroup?: boolean; fieldTo: Partial<Record<FieldKey, string>>; specTo: { label: string; value: string }[]; decision?: "update" | "fill"; gaps: ItemChanges; tableFills: EshopFill[]; webPrice: number | null; webFlagTo?: boolean; images?: string[]; eprelModel?: string } =
      { key: `${r.sheet}#${r.rowNo}`, sheet: r.sheet, rowNo: r.rowNo, groupS1Id: r.groupS1Id, group: g.name, action: "unchanged", title: r.fields.name ?? "", changes: [], errors: [], warnings: [], raw: r, fieldTo: {}, specTo: [], gaps: {}, tableFills: [], webPrice: null };
    const en = enriched.get(out.key);
    if (en) { out.notes = en.notes; if (en.images.length) out.images = en.images; if (en.eprelModel) out.eprelModel = en.eprelModel; }
    // Χαρακτηριστικά του αρχείου + όσα κενά συμπληρώνουν Icecat / EPREL (με τις τρέχουσες τιμές του είδους, όταν υπάρχει)
    const filled = (current: Record<string, string>) => { const f = fillFrom(current, r.specs, en, g.specs, valueMem[g.s1Id]); out.warnings.push(...f.warnings); return { specs: { ...r.specs, ...f.add }, from: f.from }; };
    const src = (from: Record<string, Source>, k: string) => (from[k] ? { source: from[k] } : {});
    const fieldErrs: string[] = [];
    for (const k of ["guaranteeMonths", "widthCm", "heightCm", "lengthCm", "weightKg", "grossWeightKg"] as FieldKey[]) {
      const v = r.fields[k]; if (v && (!Number.isFinite(toNum(v)) || toNum(v) < 0)) fieldErrs.push(`«${LABEL[k]}»: «${v}» δεν είναι αριθμός.`);
    }
    if ((r.fields.name ?? "").length > 128) fieldErrs.push(`Το όνομα έχει ${r.fields.name!.length} χαρακτήρες (έως 128).`);
    const m = matches[i], match = m.mtrl != null ? foundOf.get(m.mtrl) ?? null : null;
    if (match && m.matchedBy && m.matchedBy !== "factory") out.matchedBy = m.matchedBy;
    if (lostOf[i]) out.warnings.push(lostOf[i]!);
    if (match && m.problem) out.warnings.push(m.problem);
    if (!match) {
      // Δεν ελέγχθηκαν όλα τα κλειδιά για ανενεργά: το είδος μπορεί να υπάρχει ήδη
      if (unchecked > 0) out.warnings.push(uncheckedWarning(unchecked));
      if (probeFailed > 0) out.warnings.push(probeFailedWarning(probeFailed));
    }
    const d = match == null && m.problem ? { action: "error" as const, policy: "changed" as const, entersEshop: false, error: m.problem } : classifyRow(kindOf(r), r.fields.mtrl, match, dups[i] && { ...dups[i]!, sheet: multiSheet ? dups[i]!.sheet : undefined }, { createOnly: opts.createOnly, noCreate: opts.noCreate, brandS1Id: brand?.s1Id ? Number(brand.s1Id) : null });
    out.entersEshop = d.entersEshop;
    out.errors.push(...rowFieldErrors(d, fieldErrs));
    if (d.action === "unchanged") { out.action = "unchanged"; out.notes = [...(out.notes ?? []), d.note!]; return out; }
    if (d.note) out.warnings.push(d.note);
    if (d.action === "error") { out.action = "error"; out.errors.push(d.error!); return out; }
    const mtrl = d.mtrl ?? null;
    const blank = d.policy === "blanks" || !!opts.onlyBlank;
    // Το barcode ελέγχεται μόνο όταν είναι καινούργιο ή αλλάζει — διπλά που ήδη υπάρχουν στο ERP δεν μπλοκάρουν άλλες αλλαγές
    // («μόνο κενά»: αλλάζει μόνο αν το είδος δεν έχει barcode)
    const curBarcode = mtrl == null ? undefined : itemOf.get(mtrl)?.barcode?.trim();
    const barcodeNew = !!r.fields.barcode && (mtrl == null || (blank ? !curBarcode : curBarcode !== r.fields.barcode));
    if (barcodeNew) {
      const b = r.fields.barcode!, prev = seenBarcode.get(b);
      if (prev) out.errors.push(`Το barcode ${b} υπάρχει και στη γραμμή ${prev}.`); else seenBarcode.set(b, `${r.sheet} ${r.rowNo}`);
      if (!/^\d{8,14}$/.test(b)) out.warnings.push(`Το barcode «${b}» δεν μοιάζει με EAN (8–14 ψηφία).`);
    }

    if (mtrl != null) {
      // ---- υπάρχον είδος ----
      out.mtrl = mtrl;
      const it = itemOf.get(mtrl), p = productOf.get(String(mtrl));
      if (!Number.isInteger(mtrl) || !it || it.missing) { out.action = "error"; out.errors.push(`Δεν βρέθηκε είδος με MTRL ${mtrl} στο SoftOne.`); return out; }
      out.item = it; out.productId = p?.id; out.code = it.code; out.title = it.name;
      if (brand && p && p.brandId !== brand.id) out.warnings.push("Το προϊόν ανήκει σε άλλη μάρκα από το αρχείο.");
      if (it.specGroupS1Id == null && r.assignWebGroup) {
        // είδος χωρίς web ομάδα: παίρνει την ομάδα της γραμμής (από την κατηγορία του feed) — έτσι περνά και στο web
        out.webGroup = true; out.changes.push({ label: WEB_GROUP_LABEL, from: "—", to: g.name });
      } else if (it.specGroupS1Id !== g.s1Id) out.warnings.push("Το είδος είναι σε άλλη κατηγορία στο SoftOne — η κατηγορία δεν αλλάζει από εδώ.");
      if (r.fields.code && r.fields.code !== it.code) out.warnings.push(`Ο κωδικός δεν αλλάζει από εδώ (μένει ${it.code}).`);
      const other = barcodeNew ? found.find((b) => sameEan(b.barcode, r.fields.barcode) && b.mtrl !== mtrl) : undefined;
      if (other) out.errors.push(`Το barcode ${r.fields.barcode} ανήκει σε άλλο είδος (MTRL ${other.mtrl}).`);
      const cur = itemValues(it, g);
      const sp = filled(cur.specs);
      // «Μόνο κενά»: πεδία μόνο αν είναι κενά στο είδος· χαρακτηριστικά μόνο αν η ετικέτα λείπει από την αναλυτική περιγραφή
      // (ίδια ανάγνωση γραμμών με το composeMemo, άρα αυτό μόνο προσθέτει γραμμές) και δεν έχουν ήδη τιμή
      const blankFields = blank ? blankOnly(cur.fields, Object.fromEntries(EDITABLE.map((k) => [k, normField(k, r.fields[k])]))) : null;
      const missingSpecs = blank ? newSpecs(it.longDesc ?? "", Object.fromEntries(g.specs.map((d) => [d.name, (sp.specs[d.name] ?? "").trim()]))) : null;
      for (const k of EDITABLE) {
        if (blankFields && !Object.hasOwn(blankFields, k)) continue;
        const to = normField(k, r.fields[k]); if (!to) continue; // κενό = καμία αλλαγή
        const from = normField(k, cur.fields[k]);
        if (KIND[k] === "bool" && to === "Όχι" && !from) continue; // ήδη όχι (κενό = όχι): καμία αλλαγή
        if (to !== from) { out.fieldTo[k] = to; out.changes.push({ label: LABEL[k], from: short(from || "—"), to: short(to) }); }
      }
      for (const d of g.specs) {
        if (missingSpecs && (!Object.hasOwn(missingSpecs, d.name) || (cur.specs[d.name] ?? "").trim())) continue;
        const to = (sp.specs[d.name] ?? "").trim(); if (!to) continue;
        const from = (cur.specs[d.name] ?? "").trim();
        if (to !== from) { out.specTo.push({ label: d.name, value: to }); out.changes.push({ label: d.name, from: from || "—", to, ...src(sp.from, d.name) }); }
      }
      if ((out.specTo.length || out.fieldTo.descText != null) && memoIsHtml(it.longDesc)) {
        out.warnings.push("Η αναλυτική περιγραφή του είδους είναι HTML — περιγραφή και χαρακτηριστικά δεν αλλάζουν από το αρχείο.");
        out.changes = out.changes.filter((c) => c.label !== LABEL.descText && !out.specTo.some((s) => s.label === c.label));
        out.specTo = []; delete out.fieldTo.descText;
      } else if (out.specTo.length || out.fieldTo.descText != null) {
        // «μόνο κενά»: ο memo μένει αυτούσιος (το composeMemo με νέο κείμενο ξαναγράφει όλες τις γραμμές χαρακτηριστικών)
        out.memo = blank ? fillBlankMemo(it.longDesc ?? "", out.specTo, out.fieldTo.descText) : composeMemo(it.longDesc ?? "", out.specTo, out.fieldTo.descText);
      }
      // φωτογραφίες Icecat (μόνο σε είδος χωρίς καμία): φαίνονται ως αλλαγή· μόνες τους κάνουν τη γραμμή «συμπλήρωση»
      if (out.images) out.changes.push(photoChange(out.images.length));
      out.decision = d.action === "fill" ? "fill" : "update";
      const photosOnly = out.changes.length === 1 && out.changes[0].label === PHOTO_LABEL;
      out.action = out.errors.length ? "error" : photosOnly ? "fill" : out.changes.length ? out.decision : "unchanged";
      return out;
    }

    // ---- νέο είδος ----
    const code = (r.fields.code || r.fields.factoryCode || "").trim();
    out.code = code || undefined;
    if (!r.fields.name) out.errors.push("Λείπει το όνομα.");
    if (opts.toSoftone && !code) out.errors.push("Για το SoftOne χρειάζεται κωδικός είδους ή κωδικός κατασκευαστή.");
    if (opts.toSoftone && !brand?.s1Id) out.errors.push("Η μάρκα δεν είναι συνδεδεμένη με κατασκευαστή του SoftOne — το είδος δεν μπορεί να δημιουργηθεί εκεί.");
    for (const k of EDITABLE) { const v = normField(k, r.fields[k]); if (v) { out.fieldTo[k] = v; out.changes.push({ label: LABEL[k], from: "—", to: short(v) }); } }
    const sp = filled({});
    for (const d of g.specs) { const v = (sp.specs[d.name] ?? "").trim(); if (v) { out.specTo.push({ label: d.name, value: v }); out.changes.push({ label: d.name, from: "—", to: v, ...src(sp.from, d.name) }); } }
    out.memo = composeMemo("", out.specTo, out.fieldTo.descText);
    if (out.images) out.changes.push(photoChange(out.images.length));
    out.action = out.errors.length ? "error" : "create";
    return out;
  });

  // ---- συμπλήρωση όσων λείπουν για το eshop (πεδία MTRL, τιμή web, πίνακας χαρακτηριστικών) ----
  // Μόνο υπάρχοντα είδη (ταξινομήθηκαν update/fill, ακόμη κι αν το αρχείο δεν αλλάζει τίποτα) και μόνο με εγγραφή στο SoftOne.
  // Κόστος: λίγες κλήσεις SoftOne ανά είδος, γι' αυτό 4 παράλληλες.
  if (opts.toSoftone && opts.eshopGaps !== false) {
    const priceOn = webPriceWriteEnabled();
    await mapLimit(rows.filter((r) => (!want || want.has(r.key)) && r.decision && r.item && r.mtrl != null && r.action !== "error"), 4, async (r) => {
      try {
        const it = r.item!, g = groups.get(r.groupS1Id)!;
        let cur: Awaited<ReturnType<typeof readGapCurrent>> | null = null;
        try { cur = await readGapCurrent(it.mtrl); } catch (e) { console.error("[eshop-gaps] πεδία", it.mtrl, e); }
        if (!cur) { r.warnings.push("Δεν διαβάστηκαν τα πεδία eshop του είδους από το SoftOne — δεν συμπληρώθηκαν."); return; }
        const presence = await readEshopPresence(it.mtrl, cur.webGroup ?? null, { fresh: !!want }).catch((e) => { console.error("[eshop-gaps] πίνακες", it.mtrl, e); return null; });
        if (!presence) r.warnings.push("Δεν διαβάστηκαν οι πίνακες eshop του SoftOne — συμπληρώνονται μόνο τα πεδία MTRL");
        // βάρος/διαστάσεις όπως θα είναι μετά τις αλλαγές του αρχείου
        const dim = (k: "weightKg" | "lengthCm" | "widthCm" | "heightCm") => (r.fieldTo[k] ? toNum(r.fieldTo[k]!) : Number(it[k])) || undefined;
        const gaps = eshopGaps({ current: cur, name: r.fieldTo.name ?? it.name, sheetGroupS1Id: g.s1Id, webCat1: g.cat1, webCat2: g.cat2, dims: { weightKg: dim("weightKg"), lengthCm: dim("lengthCm"), widthCm: dim("widthCm"), heightCm: dim("heightCm") } });
        if (!presence && (gaps.webGroup || gaps.webCat1 || gaps.webCat2)) {
          // η writeItem γράφει τον πίνακα χαρακτηριστικών όταν αλλάζει η ομάδα: χωρίς να ξέρουμε τι υπάρχει, δεν τη βάζουμε
          delete gaps.webGroup; delete gaps.webCat1; delete gaps.webCat2;
          r.warnings.push("Δεν διαβάστηκαν οι πίνακες eshop — η ομάδα χαρακτηριστικών δεν συμπληρώνεται");
        }
        if (gaps.webGroup) r.warnings = r.warnings.filter((w) => !w.startsWith("Το είδος είναι σε άλλη κατηγορία"));
        if (r.webGroup) { delete gaps.webGroup; delete gaps.webCat1; delete gaps.webCat2; } // τα βάζει ήδη το «Web κατηγορία» του σχεδίου
        if (r.fieldTo.webName) delete gaps.webName; // το αρχείο δίνει ήδη «Περιγραφή για Web» — μία γραμμή στην προεπισκόπηση
        r.gaps = gaps;
        for (const [k, c] of Object.entries(gaps) as [ItemField, { to: unknown }][]) r.changes.push({ label: ITEM_FIELDS[k].label, from: "—", to: k === "webGroup" ? g.name : short(String(c.to)) });
        let fills: EshopFill[] = [];
        if (presence) {
          const hasSpecs = Object.values(r.raw.specs).some((v) => v.trim()) || r.specTo.length > 0 || parseDescription(it.longDesc ?? "").specs.length > 0;
          r.webPrice = opts.webPrices?.[r.key] ?? null;
          // ομάδα όπως θα είναι μετά τη συμπλήρωση (η νέα web ομάδα γράφει και τον πίνακα χαρακτηριστικών)
          fills = eshopTableGaps({ ...presence, webGroup: presence.webGroup ?? (gaps.webGroup ? Number(gaps.webGroup.to) : r.webGroup ? g.s1Id : null) }, { price: r.webPrice, hasSpecs });
          r.tableFills = fills;
          for (const f of fills.filter(writable)) {
            if (f.field === "webPrice" && !priceOn) continue; // διακόπτης κλειστός: μόνο ετικέτα
            r.changes.push(f.field === "webPrice" ? { label: PRICE_LABEL, from: "—", to: `${r.webPrice} €` } : { label: TABLE_LABEL, from: "—", to: "συμπλήρωση" });
          }
          for (const f of fills.filter((x) => x.skip)) r.warnings.push(`Χαρακτηριστικά eshop: ${f.reason}`);
          if (presence.webExcluded) r.warnings.push(EXCLUDED_NOTE);
          // κλειστή εγγραφή «Εξαίρεσης Web»: καμία αλλαγή της δεν σχεδιάζεται (όχι «σε αναμονή»)
          const wantFlag = webFlagWriteEnabled() ? wantedWebExcluded(presence.webExcluded ?? null, opts.webExcluded?.file ?? "keep") : null;
          if (wantFlag != null) { r.webFlagTo = wantFlag; r.changes.push({ label: FLAG_LABEL, from: presence.webExcluded ? "Ναι" : "Όχι", to: wantFlag ? "Ναι" : "Όχι" }); }
        }
        const fields = Object.keys(gaps).length > 0 || !!r.webGroup;
        r.eshopFill = eshopTags({ fields, fills, priceOn });
        // «Μπαίνει στο eshop» μόνο όταν όντως συμπληρώνει κάτι και το είδος δεν έχει Εξαίρεση Web
        r.entersEshop = r.eshopFill.some((t) => !t.pending) && !!presence && !presence.webExcluded;
        if (r.action === "unchanged" && r.changes.length && !r.errors.length) r.action = r.decision!;
      } catch (e) { console.error("[eshop-gaps]", r.mtrl, e); r.warnings.push("Δεν ελέγχθηκε τι λείπει για το eshop — δοκίμασε ξανά."); }
    });
  }
  return { brand, warnings, rows, probeFailed, enriched };
}

export async function planImport(file: ParsedFile, opts: ImportOptions): Promise<Plan> {
  const d = await decide(file, opts);
  const rows: PlanRow[] = d.rows.map(({ raw, item, memo, webGroup, fieldTo, specTo, decision, gaps, tableFills, webPrice, webFlagTo, images, eprelModel, ...r }) => (void raw, void webFlagTo, void item, void memo, void webGroup, void fieldTo, void specTo, void decision, void gaps, void tableFills, void webPrice, void images, void eprelModel, r));
  const counts = { create: 0, update: 0, fill: 0, unchanged: 0, error: 0 };
  for (const r of rows) counts[r.action]++;
  return { brand: d.brand, kind: file.meta?.kind ?? null, rows, warnings: d.warnings, counts };
}

/** Ετικέτες πεδίων του είδους (στήλες του template + πεδία SoftOne + web κατηγορία): στην προεπισκόπηση ό,τι άλλο είναι χαρακτηριστικό. */
export const FIELD_LABELS = new Set([...FIELDS.map((f) => f.header), ...Object.values(ITEM_FIELDS).map((f) => f.label), WEB_GROUP_LABEL]);
/** Το σχέδιο → γενικές γραμμές «πριν → μετά» της κοινής προεπισκόπησης. */
export const toPreview = (plan: Plan, toSoftone: boolean): PreviewRow[] => plan.rows.map((r) => {
  const p = planRowPreview(r, FIELD_LABELS, toSoftone, webFlagWriteEnabled());
  // αρχείο φωτογραφιών: όλες οι αλλαγές είναι πολυμέσα του eshop
  return plan.kind === "media" ? { ...p, groups: p.groups.length ? [{ key: "photos", title: "Φωτογραφίες και βίντεο", diffs: p.groups.flatMap((g) => g.diffs.map((d) => ({ ...d, targets: ["eshop"] }))) }] : [] } : p;
});

// ---------- Εκτέλεση ----------

export interface ApplyResult { key: string; ok: boolean; message: string; /** δεν εκτελέστηκε: άλλαξε από την προεπισκόπηση */ stale?: boolean; mtrl?: number; /** το είδος υπήρχε ήδη πριν τη δημιουργία (δεν το φτιάξαμε εμείς) */ existing?: boolean; /** η δημιουργία δεν επιχειρήθηκε (κλείδωμα, όριο χρόνου, επανάληψη): τίποτα δεν γράφτηκε, ξαναδοκιμάζεται */ notAttempted?: boolean; productId?: string; warnings?: string[] }

const FIELD_TO_ITEM: Partial<Record<FieldKey, ItemField>> = { name: "name", webName: "webName", availText: "availText", extWarranty: "extWarranty", barcode: "barcode", factoryCode: "factoryCode", shortDesc: "shortDesc", guaranteeMonths: "guaranteeMonths", widthCm: "widthCm", heightCm: "heightCm", lengthCm: "lengthCm", weightKg: "weightKg", grossWeightKg: "grossWeightKg" };
const DIM_KEYS = ["weightKg", "lengthCm", "widthCm", "heightCm"] as const;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// shortcut: one process (Coolify single instance) — move to a DB lock if we scale out
// στο globalThis: το route και τα server actions είναι ξεχωριστά bundles με δικό τους αντίγραφο του module
const createLocks: LockMap = ((globalThis as { __s1CreateLocks?: LockMap }).__s1CreateLocks ??= new Map());
const LOCK_TTL_MS = 5 * 60_000;

export async function applyImport(file: ParsedFile, opts: ImportOptions, keys: string[], retried = false): Promise<ApplyResult[]> {
  const want = new Set(keys);
  const t0 = opts.startedAt ?? Date.now();
  const d = await decide(file, opts, want);
  const out: ApplyResult[] = [];
  const groups = await loadGroups([...new Set(d.rows.map((r) => r.groupS1Id))]);
  const flagOn = webFlagWriteEnabled();
  for (const r of d.rows.filter((x) => want.has(x.key))) {
    // Ο χρήστης ενέκρινε ό,τι είδε: αν η γραμμή βγαίνει τώρα άλλη (ενέργεια ή είδος), δεν εκτελείται ποτέ κάτι διαφορετικό
    if (seenChanged(opts.seen, r.key, planRowPreview(r, FIELD_LABELS, opts.toSoftone, flagOn))) { out.push({ key: r.key, ok: false, stale: true, message: SEEN_CHANGED }); continue; }
    if (r.action === "error") { out.push({ key: r.key, ok: false, message: r.errors.join(" ") }); continue; }
    if (r.action === "unchanged") { out.push({ key: r.key, ok: true, message: "Καμία αλλαγή." }); continue; }
    // Αν ο έλεγχος ανενεργών απέτυχε τώρα, ένα είδος που υπάρχει μπορεί να φαίνεται «νέο» — δεν δημιουργούμε διπλό
    if (r.action === "create" && d.probeFailed > 0) { out.push({ key: r.key, ok: false, message: "Ο έλεγχος στο SoftOne απέτυχε — δεν δημιουργήθηκε, ξαναδοκίμασε.", notAttempted: true }); continue; }
    // Παρτίδα: δεν ξεκινά δημιουργία αφού περάσει το όριο (maxDuration − 120 s)· η γραμμή ξαναστέλνεται, δεν είναι σφάλμα
    if (r.action === "create" && opts.toSoftone && Date.now() - t0 > BATCH_CREATE_DEADLINE_MS) { out.push({ key: r.key, ok: false, message: BATCH_DEADLINE_MESSAGE, notAttempted: true }); continue; }
    // Δημιουργία μέσα σε επανάληψη (retried) δεν επιτρέπεται: το είδος έπρεπε να έχει βρεθεί
    if (r.action === "create" && opts.toSoftone && retried) { out.push({ key: r.key, ok: false, message: "Δεν δημιουργήθηκε: ο έλεγχος προηγούμενης προσπάθειας δεν βρήκε το είδος — ξαναδοκίμασε.", notAttempted: true }); continue; }
    const locked = r.action === "create" && opts.toSoftone;
    const token = locked ? tryLock(createLocks, r.code!, Date.now(), LOCK_TTL_MS) : null;
    if (locked && !token) { out.push({ key: r.key, ok: false, notAttempted: true, message: "Δημιουργείται ήδη από άλλη εκτέλεση — δοκίμασε ξανά σε λίγο" }); continue; }
    try {
      // Ασφαλής επανάληψη: ακριβώς πριν τη δημιουργία, αν ο κωδικός/EAN υπάρχει ήδη (π.χ. προηγούμενη προσπάθεια που έληξε)
      // δεν δημιουργούμε δεύτερο είδος
      if (r.action === "create" && opts.toSoftone) {
        const pre = await resolveItems({ codes: [r.code!], barcodes: r.raw.fields.barcode ? [r.raw.fields.barcode] : [], mtrls: [] }, { inactiveLimit: 2 });
        if (pre.probeFailed > 0) { out.push({ key: r.key, ok: false, message: "Ο έλεγχος στο SoftOne απέτυχε — δεν δημιουργήθηκε, ξαναδοκίμασε.", notAttempted: true }); continue; }
        const dec = retryDecision(pre.items[0] ?? null);
        if (dec !== "create") {
          // Έγκριση νέου είδους (createOnly): ποτέ συμπλήρωση — θα έπαιρνε ζωντανό προϊόν (review C1)
          if (opts.createOnly) { out.push({ key: r.key, ok: false, existing: true, mtrl: dec.fill, message: `Υπάρχει ήδη στο SoftOne (MTRL ${dec.fill})` }); continue; }
          // Κωδικός και EAN δείχνουν διαφορετικά είδη: δεν συμπληρώνουμε κανένα
          if (pre.items.length > 1) { out.push({ key: r.key, ok: false, existing: true, message: `Ο κωδικός και το barcode δείχνουν διαφορετικά είδη στο SoftOne (MTRL ${pre.items.map((i) => i.mtrl).join(", ")}) — έλεγξέ τα στο ERP.` }); continue; }
          // Αλλιώς: ίδια γραμμή ως «μόνο κενά» στο ίδιο είδος, από τη συνηθισμένη διαδρομή update/fill
          const [f] = await applyImport({ ...file, rows: [r.raw] }, { ...opts, createOnly: false, onlyBlank: true, preEnriched: d.enriched, seen: undefined }, [r.key], true);
          out.push(f ? { ...f, message: `Υπάρχει ήδη στο SoftOne (MTRL ${dec.fill}) — πιθανόν από προηγούμενη προσπάθεια. ${f.message}` } : { key: r.key, ok: false, mtrl: dec.fill, message: `Υπάρχει ήδη στο SoftOne (MTRL ${dec.fill}) — δεν συμπληρώθηκε.` });
          continue;
        }
      }
      const res: ApplyResult = { key: r.key, ...(r.action === "update" || r.action === "fill"
        ? (opts.toSoftone ? await updateInSoftone(r, groups.get(r.groupS1Id)!, opts.run) : await updateEshopOnly(r))
        : (opts.toSoftone ? await createInSoftone(r, d.brand!, groups.get(r.groupS1Id)!, opts) : await createEshopOnly(r, d.brand!))) };
      // τα στοιχεία γράφτηκαν ήδη: αποτυχία εδώ δεν κάνει τη γραμμή σφάλμα· μετά το όριο της παρτίδας δεν ξεκινά (λήψεις + EPREL)
      if (res.ok && (r.images?.length || r.eprelModel) && pastDeadline(t0)) res.warnings = [...(res.warnings ?? []), LATE_NOTE];
      else if (res.ok) await afterEnrich(r, res, opts.run).catch((e: Error) => { res.warnings = [...(res.warnings ?? []), `Icecat/EPREL: ${e.message}`]; });
      // ό,τι δεν συμπληρώθηκε (όριο χρόνου, σφάλμα πηγής, δεν βρέθηκε) φαίνεται στο αποτέλεσμα της γραμμής
      const sf = shortfalls(r.notes);
      if (sf.length) res.warnings = [...(res.warnings ?? []), ...sf];
      out.push(res);
    } catch (e) { out.push({ key: r.key, ok: false, message: (e as Error).message }); }
    finally { if (token) unlock(createLocks, r.code!, token); }
    if (opts.toSoftone) await sleep(150);
  }
  // Μόνο στο eshop: τα φίλτρα της κατηγορίας ξαναϋπολογίζονται εδώ (για το SoftOne το κάνει η προβολή του είδους)
  if (!opts.toSoftone) {
    const done = new Set(out.filter((r) => r.ok && r.productId).map((r) => r.productId!));
    const cats = await db.product.findMany({ where: { id: { in: [...done] } }, select: { categoryId: true }, distinct: ["categoryId"] });
    for (const c of cats) await projectFacetValues(c.categoryId);
  }
  return out;
}

type Decided = Awaited<ReturnType<typeof decide>>["rows"][number];

/**
 * Μετά από επιτυχημένη εγγραφή: οι φωτογραφίες του Icecat (μόνο σε είδος χωρίς καμία, από τη ροή media της βιβλιοθήκης) και
 * η ετικέτα / το δελτίο του EPREL στο προϊόν. Αποτυχία εδώ = σημείωση στη γραμμή, ποτέ σφάλμα (τα στοιχεία γράφτηκαν ήδη).
 */
async function afterEnrich(r: Decided, res: ApplyResult, run?: RunRef) {
  const notes: string[] = [];
  if (!r.images?.length && !r.eprelModel) return;
  // με βάση το προϊόν (και τα νέα «μόνο στο κατάστημα», που δεν έχουν MTRL)
  const productId = res.productId ?? (res.mtrl != null ? (await db.product.findFirst({ where: { erpCode: String(res.mtrl) }, select: { id: true } }))?.id : undefined);
  if (r.images?.length) {
    if (!productId) notes.push("Φωτογραφίες Icecat: το είδος δεν είναι ακόμη προϊόν του καταστήματος — δεν προστέθηκαν.");
    else {
      const [m] = await applyMedia([{ sheet: r.sheet, rowNo: r.rowNo, groupS1Id: r.groupS1Id, ids: res.mtrl != null ? { mtrl: String(res.mtrl) } : {}, productId, image: r.images, banner: [], video: [] }], [r.key], false, null).catch((e: Error) => [{ ok: false, message: e.message }]);
      if (m) notes.push(m.ok ? `Φωτογραφίες Icecat: ${m.message}` : `Φωτογραφίες Icecat: ${m.message || "δεν πέρασαν."}`);
      if (m?.ok && res.mtrl != null) await recordWrites(run, [{ mtrl: res.mtrl, field: "media", before: null, after: String(r.images.length) }]);
    }
  }
  if (r.eprelModel) {
    if (!productId) notes.push(`EPREL: μοντέλο ${r.eprelModel} — η ετικέτα θα δεθεί όταν το είδος γίνει προϊόν του καταστήματος.`);
    else {
      const e = await matchProductEprel(productId).catch((x: Error) => ({ ok: false as const, error: x.message }));
      if (!e.ok) notes.push(`EPREL: η ετικέτα δεν δέθηκε — ${e.error}`);
    }
  }
  if (notes.length) res.warnings = [...(res.warnings ?? []), ...notes];
}

async function updateInSoftone(r: Decided, g: { s1Id: number; cat1: number | null; cat2: number | null }, run?: RunRef) {
  const it = r.item!;
  const changes: ItemChanges = {};
  if (r.webGroup) {
    changes.webGroup = { from: null, to: g.s1Id };
    // web κατηγορίες της ομάδας μόνο όπου το είδος δεν έχει ήδη
    if (g.cat1 != null && it.webCat1 == null) changes.webCat1 = { from: null, to: g.cat1 };
    if (g.cat2 != null && it.webCat2 == null) changes.webCat2 = { from: null, to: g.cat2 };
  }
  for (const [k, f] of Object.entries(FIELD_TO_ITEM) as [FieldKey, ItemField][]) if (r.fieldTo[k] != null) changes[f] = { from: (it as unknown as Record<string, string | number | null>)[f] ?? null, to: KIND[k] === "bool" ? r.fieldTo[k] === "Ναι" : KIND[k] === "text" ? r.fieldTo[k]! : toNum(r.fieldTo[k]!) };
  if (r.memo != null) changes.longDesc = { from: it.longDesc, to: r.memo };
  // τυπικά Μάζα / Διάσταση 1-3 ακολουθούν τα CCC (σύμβαση 17/11/2026) — ο καθρέφτης δεν τα κρατά, άρα ζωντανή ανάγνωση
  const ccc = DIM_KEYS.filter((k) => changes[k]);
  const live = ccc.length ? await readFields(it.mtrl, ["mass", "dim1", "dim2", "dim3"]) : null;
  const std = live ? stdFollowCcc(live, it, Object.fromEntries(ccc.map((k) => [k, changes[k]!.to]))) : {};
  Object.assign(changes, std);
  // κενά eshop (πεδία MTRL): ό,τι δεν υπάρχει ήδη στις αλλαγές του αρχείου
  for (const [k, c] of Object.entries(r.gaps) as [ItemField, NonNullable<ItemChanges[ItemField]>][]) if (!changes[k]) changes[k] = c;
  const priceFill = r.tableFills.find((f) => f.field === "webPrice" && writable(f));
  // μόνο φωτογραφίες Icecat: τίποτα για το SoftOne — καμία κλήση (ούτε εγγραφή ούτε συγχρονισμός)
  if (!Object.keys(changes).length && !(priceFill && r.webPrice != null) && r.webFlagTo == null && !r.tableFills.some((f) => f.field === "specTable" && writable(f)))
    return { ok: true, mtrl: it.mtrl, productId: r.productId, message: "Τίποτα για το SoftOne." };
  // 1. πεδία MTRL
  const w = await writeItem(it.mtrl, changes);
  // ιστορικό: μόνο ό,τι γράφτηκε και επαληθεύτηκε (και όταν άλλα πεδία της ίδιας εγγραφής βγήκαν διαφορετικά)
  await recordWrites(run, () => itemWrites(it.mtrl, changes, w));
  if (!w.ok) return { ok: false, mtrl: it.mtrl, message: w.error ?? "Δεν γράφτηκε." };
  // 2-3. πίνακες eshop: κάθε αποτυχία γίνεται προειδοποίηση της γραμμής, ποτέ εξαίρεση
  const warnings: string[] = [];
  const written = new Set<string>(); // επίπεδα που όντως γράφτηκαν
  if (priceFill && r.webPrice != null) {
    if (!webPriceWriteEnabled()) warnings.push("Τιμή web: η εγγραφή τιμής είναι κλειστή — δεν συμπληρώθηκε.");
    else {
      const wp = await writeWebPrice(it.mtrl, r.webPrice, { onlyIfBlank: true }).catch((e: Error) => ({ ok: false, error: e.message }));
      if (wp.ok) written.add(PRICE_LABEL); else warnings.push(`Τιμή web: ${wp.error ?? "δεν γράφτηκε."}`);
      if ("stored" in wp && wp.stored) await recordWrites(run, [{ mtrl: it.mtrl, field: "webPrice", before: normWrite("webPrice", wp.before), after: normWrite("webPrice", r.webPrice) }]);
    }
  }
  if (r.webFlagTo != null) {
    if (!webFlagWriteEnabled()) warnings.push("Εξαίρεση Web: η εγγραφή είναι κλειστή — δεν άλλαξε.");
    else {
      const wf = await writeWebExcluded(it.mtrl, r.webFlagTo).catch((e: Error) => ({ ok: false, error: e.message }));
      if (wf.ok) written.add(FLAG_LABEL); else warnings.push(`Εξαίρεση Web: ${wf.error ?? "δεν γράφτηκε."}`);
      if ("stored" in wf && wf.stored) await recordWrites(run, [{ mtrl: it.mtrl, field: "webExcluded", before: normWrite("webExcluded", wf.before), after: normWrite("webExcluded", r.webFlagTo) }]);
    }
  }
  // η νέα web ομάδα ή περιγραφή έχει ήδη γράψει τον πίνακα χαρακτηριστικών μέσα στη writeItem
  if (r.tableFills.some((f) => f.field === "specTable" && writable(f)) && !w.written.includes("webGroup") && !w.written.includes("longDesc")) {
    const sp = await writeSpecTable(it.mtrl, r.memo ?? null);
    // ok με κενή σημείωση = τίποτα δεν ταίριαξε στην ομάδα
    if (sp.ok && (sp.written ?? 0) > 0) written.add(TABLE_LABEL); else warnings.push(sp.note || "Χαρακτηριστικά: δεν γράφτηκε κανένα χαρακτηριστικό.");
    // γραμμές πίνακα δεν σβήνονται με την επαναφορά: καταγράφονται για να φαίνονται («δεν αναιρείται»)
    if (sp.written) await recordWrites(run, [{ mtrl: it.mtrl, field: "specTable", before: null, after: String(sp.written) }]);
  }
  // με νέα web ομάδα το είδος μπαίνει τώρα στο WEB_FILTER: το syncItem το προσθέτει στον καθρέφτη και η προβολή φτιάχνει προϊόν
  await syncItem(it.mtrl, "manual");
  const p = await projectItem(it.mtrl);
  return { ok: true, mtrl: it.mtrl, productId: p.productId, ...(warnings.length ? { warnings } : {}), message: `Γράφτηκαν στο SoftOne και στο κατάστημα: ${[...r.changes.map((c) => c.label).filter((l) => l !== PRICE_LABEL && l !== FLAG_LABEL && l !== TABLE_LABEL && l !== PHOTO_LABEL), ...written].join(", ")}${Object.keys(std).length ? " (και στα τυπικά πεδία Μάζα / Διάσταση 1-3)" : ""}.${w.specTable ? ` ${w.specTable}` : ""}${warnings.length ? ` Προσοχή: ${warnings.join(" ")}` : ""}` };
}

async function updateEshopOnly(r: Decided) {
  if (!r.productId) return { ok: false, mtrl: r.mtrl, message: "Το είδος δεν έχει ακόμη προϊόν στο κατάστημα." };
  const p = await db.product.findUnique({ where: { id: r.productId }, select: { id: true, brand: { select: { name: true } }, dimensions: true, specs: { select: { id: true, key: true } } } });
  if (!p) return { ok: false, message: "Το προϊόν δεν βρέθηκε." };
  const skipped: string[] = [];
  const data: Record<string, unknown> = {};
  if (r.fieldTo.name) data.title = plain(r.fieldTo.name).includes(plain(p.brand.name)) ? r.fieldTo.name : `${p.brand.name} ${r.fieldTo.name}`;
  // ο τίτλος του site είναι η «Περιγραφή για Web» (όπως στην projectItem): όταν το αρχείο τη δίνει, υπερισχύει του ονόματος
  if (r.fieldTo.webName) data.title = r.fieldTo.webName;
  if (r.fieldTo.barcode) data.ean = r.fieldTo.barcode;
  if (r.fieldTo.shortDesc) data.summary = r.fieldTo.shortDesc;
  if (r.memo != null) data.description = parseDescription(r.memo).text || null;
  if (r.fieldTo.factoryCode) skipped.push("κωδικός κατασκευαστή");
  if (r.fieldTo.guaranteeMonths) skipped.push("εγγύηση");
  if (r.fieldTo.availText) skipped.push("κείμενο διαθεσιμότητας");
  if (r.fieldTo.extWarranty) skipped.push("επέκταση εγγύησης");
  if (r.fieldTo.weightKg) skipped.push("βάρος");
  await db.$transaction(async (tx) => {
    if (Object.keys(data).length) await tx.product.update({ where: { id: p.id }, data });
    for (const s of r.specTo) {
      const ex = p.specs.filter((x) => plain(x.key) === plain(s.label));
      if (ex.length) await tx.spec.updateMany({ where: { id: { in: ex.map((x) => x.id) } }, data: { value: s.value } });
      else await tx.spec.create({ data: { productId: p.id, groupName: "Τεχνικά χαρακτηριστικά", key: s.label, value: s.value, sortNo: 900, source: "import" } });
    }
    if (r.fieldTo.widthCm || r.fieldTo.heightCm || r.fieldTo.lengthCm) {
      const base = p.dimensions.find((x) => x.source === "manual") ?? p.dimensions.find((x) => x.source === "s1-desc");
      const w = r.fieldTo.widthCm ? toNum(r.fieldTo.widthCm) : base?.w, h = r.fieldTo.heightCm ? toNum(r.fieldTo.heightCm) : base?.h, dd = r.fieldTo.lengthCm ? toNum(r.fieldTo.lengthCm) : base?.d;
      if (w && h && dd) await tx.productDimension.upsert({ where: { productId_source: { productId: p.id, source: "manual" } }, create: { productId: p.id, source: "manual", w, h, d: dd, rawKey: "Εισαγωγή excel" }, update: { w, h, d: dd, rawKey: "Εισαγωγή excel" } });
      else skipped.push("διαστάσεις (χρειάζονται και οι τρεις)");
    }
  });
  return { ok: true, mtrl: r.mtrl, productId: p.id, message: `Μόνο στο κατάστημα${skipped.length ? ` · δεν γράφτηκαν (υπάρχουν μόνο στο SoftOne): ${skipped.join(", ")}` : ""}. Θα αντικατασταθούν αν αλλάξει το είδος στο SoftOne.` };
}

async function createInSoftone(r: Decided, brand: { id: string; s1Id: string | null }, g: { s1Id: number; cat1: number | null; cat2: number | null }, opts: ImportOptions) {
  // ΦΠΑ, μονάδα, ομάδα, εμπορική κατηγορία από το πιο πρόσφατο είδος της ίδιας ομάδας (κατά προτίμηση της ίδιας μάρκας).
  // Μονάδα και εμπορική σήμανση τις ΟΡΙΖΕΙ ο χρήστης όταν τις αντιστοίχισε (r.raw.refs) — το αδελφό είδος είναι η εφεδρεία.
  const manufacturer = Number(brand.s1Id);
  const sib = await db.s1Item.findFirst({ where: { specGroupS1Id: g.s1Id, manufacturerS1Id: manufacturer, missing: false }, orderBy: { mtrl: "desc" } })
    ?? await db.s1Item.findFirst({ where: { specGroupS1Id: g.s1Id, missing: false }, orderBy: { mtrl: "desc" } });
  if (!sib) return { ok: false, message: "Η κατηγορία δεν έχει κανένα είδος στο SoftOne για να πάρουμε ΦΠΑ / μονάδα / ομάδα — δημιούργησε το πρώτο στο ERP." };
  // Νέο είδος: ΠΑΝΤΑ ανενεργό στη δημιουργία· ενεργοποιείται μόνο μετά από επιβεβαιωμένη «Εξαίρεση Web» (όπως η έγκριση του ξένου Excel)
  const fields: Partial<Record<ItemField, string | number | boolean | null>> = { active: false };
  for (const [k, f] of Object.entries(FIELD_TO_ITEM) as [FieldKey, ItemField][]) if (r.fieldTo[k] != null) fields[f] = KIND[k] === "bool" ? r.fieldTo[k] === "Ναι" : KIND[k] === "text" ? r.fieldTo[k]! : toNum(r.fieldTo[k]!);
  if (r.memo) fields.longDesc = r.memo;
  for (const [k, v] of Object.entries(stdFollowCcc({}, {}, fields))) fields[k as ItemField] = v!.to;
  // Πεδία που η πηγή δεν δίνει αλλά το ERP τα θέλει σε κάθε είδος web: «Περιγραφή για Web» και σύντομη περιγραφή
  if (!fields.webName && typeof fields.name === "string") fields.webName = webNameOf(fields.name, 64, { brand: (await db.brand.findUnique({ where: { id: brand.id }, select: { name: true } }))?.name, model: r.code });
  if (!fields.shortDesc && r.fieldTo.descText) { const short = (await draftShortDesc(String(fields.name ?? ""), r.fieldTo.descText)) ?? leadSentence(r.fieldTo.descText); if (short) fields.shortDesc = short; }
  const own = r.raw.refs ?? {};
  const sibKey = `${g.s1Id}:${manufacturer || ""}`;
  const sibErp: ItemErpRefs & { mtrl?: number } = { ...(await siblingErpMany([sibKey])).get(sibKey) };
  delete sibErp.mtrl;
  const erp: ItemErpRefs = { ...sibErp, ...definedOnly(own.erp ?? {}) };
  // Άλλη λογιστική κατηγορία από του αδελφού: οι λογαριασμοί του δεν ισχύουν — τους βάζει το ERP
  if (own.erp?.acn != null) { delete erp.acnMsk; delete erp.acnMsk1; }
  // ποσό χωρίς είδος εξόδου (αδελφό χωρίς φόρο): «Φόρος ανακύκλωσης» (EXPN 1), όπως στα 100% των ειδών web
  if (erp.expval1 != null && erp.expn1 == null) erp.expn1 = 1;
  const c = await createItem({ code: r.code!, fields, refs: { manufacturer, specGroup: g.s1Id, webCat1: g.cat1, webCat2: g.cat2, vat: sib.vatS1Id, unit: own.unit ?? sib.unitS1Id, itemGroup: sib.itemGroup, commCategory: sib.commCategory, mark: own.mark ?? (sib.manufacturerS1Id === manufacturer ? sib.markS1Id : null), erp } });
  if (!c.ok) return { ok: false, mtrl: c.mtrl, message: c.error ?? "Δεν δημιουργήθηκε." };
  // ιστορικό: η αναίρεση ενός νέου είδους είναι απενεργοποίηση (ποτέ διαγραφή) — καλύπτει και την «Εξαίρεση Web»/ενεργοποίηση παρακάτω
  await recordWrites(opts.run, [{ mtrl: c.mtrl!, field: "created", before: null, after: r.code! }]);
  // «Εξαίρεση Web» πριν από συγχρονισμό/προβολή, ώστε ο καθρέφτης να τη διαβάσει στο ίδιο πέρασμα
  const flagOn = webFlagWriteEnabled();
  const act = newItemActivation({ flagOn, flag: flagOn ? await writeWebExcluded(c.mtrl!, true).catch((e: Error) => ({ ok: false, error: e.message })) : null, activate: opts.activate, askedFlag: false });
  const warnings = [...(c.warnings ?? []), ...(act.note ? [act.note] : [])];
  let active = false;
  if (act.activate) { const a = await writeItem(c.mtrl!, { active: { from: false, to: true } }).catch((e: Error) => ({ ok: false, error: e.message })); if (a.ok) active = true; else warnings.push(activateFailNote(a.error)); }
  await syncItem(c.mtrl!, "manual");
  const p = await projectItem(c.mtrl!);
  return { ok: true, mtrl: c.mtrl, productId: p.productId, warnings, message: `Νέο είδος στο SoftOne (MTRL ${c.mtrl}, κωδικός ${r.code})${p.productId ? " και στο κατάστημα" : " — το κατάστημα θα το πάρει στον επόμενο συγχρονισμό"}${active ? " · με «Εξαίρεση Web» (κρυφό στο eshop)" : " · ανενεργό μέχρι να το ενεργοποιήσεις"}.${warnings.length ? ` ${warnings.join(" ")}` : ""}` };
}

const definedOnly = <T extends object>(o: T): Partial<T> => Object.fromEntries(Object.entries(o).filter(([, v]) => v != null)) as Partial<T>;

/**
 * Συνήθης προμηθευτής, business unit, λογιστική κατηγορία (+ λογαριασμοί), φόρος ανακύκλωσης, SN (MTRSNUSE) και μοναδικότητα
 * εναλλακτικού κωδικού (UNIQSUB) από αδελφό είδος της ομάδας.
 * Ο καθρέφτης δεν τα κρατά: ΜΙΑ ανάγνωση (GetTable) για όλα τα κλειδιά. Υποψήφια τα 6 πιο πρόσφατα της ίδιας μάρκας και τα 6 της
 * ομάδας· κερδίζει το πρώτο που ΕΧΕΙ business unit ή λογιστική κατηγορία — όχι ένα δικό μας νέο είδος με κενά (όπως τα πρώτα
 * 158980/158995–7). Το GetTable δεν βλέπει ανενεργά, άρα ούτε τα ανενεργά νέα μας. Ο προμηθευτής μόνο από είδος της ίδιας μάρκας.
 * Κλειδί: `${ομάδα}:${κατασκευαστής ή ""}`.
 */
export async function siblingErpMany(keys: string[]): Promise<Map<string, ItemErpRefs & { mtrl: number }>> {
  const out = new Map<string, ItemErpRefs & { mtrl: number }>();
  const cands = new Map(await Promise.all([...new Set(keys)].map(async (k) => {
    const [g, man] = k.split(":"), base = { specGroupS1Id: Number(g), missing: false };
    const sel = { mtrl: true, manufacturerS1Id: true } as const;
    const [same, any] = await Promise.all([
      man ? db.s1Item.findMany({ where: { ...base, manufacturerS1Id: Number(man) }, orderBy: { mtrl: "desc" }, take: 6, select: sel }) : [],
      db.s1Item.findMany({ where: base, orderBy: { mtrl: "desc" }, take: 6, select: sel }),
    ]);
    return [k, [...same, ...any.filter((x) => !same.some((y) => y.mtrl === x.mtrl))].map((x) => ({ mtrl: x.mtrl, sameBrand: !!man && x.manufacturerS1Id === Number(man) }))] as const;
  })));
  const ids = [...new Set([...cands.values()].flat().map((c) => c.mtrl))];
  if (!ids.length) return out;
  const rows = await getTable("MTRL", ["MTRL", "MTRSUP", "BUSUNITS", "MTRACN", "ACNMSK", "ACNMSK1", "EXPN1", "EXPVAL1", "MTRSNUSE", "UNIQSUB"], `MTRL IN (${ids.join(",")})`).catch(() => [] as string[][]);
  const n = (v: string) => { const x = Number(v); return Number.isFinite(x) && x > 0 ? x : null; };
  const t = (v: string) => (v ?? "").trim() || null;
  const byId = new Map(rows.map((r) => [Number(r[0]), { supplier: n(r[1]), busUnit: n(r[2]), acn: n(r[3]), acnMsk: t(r[4]), acnMsk1: t(r[5]), expn1: n(r[6]), expval1: r[7] === "" ? null : Number(r[7]) || 0, snUse: n(r[8]), uniqSub: n(r[9]) }]));
  for (const [k, list] of cands) {
    const full = list.map((c) => ({ c, e: byId.get(c.mtrl) })).filter((x) => x.e && (x.e.busUnit || x.e.acn));
    const pick = full[0];
    if (!pick) continue;
    const sup = full.find((x) => x.c.sameBrand && x.e!.supplier)?.e!.supplier ?? null;
    out.set(k, { ...pick.e!, supplier: sup, mtrl: pick.c.mtrl });
  }
  return out;
}

/** Νέο προϊόν μόνο στο κατάστημα: πάντα ανενεργό (ανεξάρτητα από το «ενεργοποίηση»), ώστε να ελεγχθεί πριν φανεί. */
const ESHOP_ONLY_INACTIVE = "Ανενεργό μέχρι να το ελέγξεις";
async function createEshopOnly(r: Decided, brand: { id: string; name: string }) {
  const cat = await db.category.findUnique({ where: { erpCode: `s1:g:${r.groupS1Id}` }, select: { id: true } });
  if (!cat) return { ok: false, message: "Η κατηγορία δεν υπάρχει ακόμη στο κατάστημα." };
  const name = r.fieldTo.name!;
  const title = plain(name).includes(plain(brand.name)) ? name : `${brand.name} ${name}`;
  const base = slugify(title).slice(0, 90).replace(/-+$/, "") || "proion";
  let slug = base; for (let i = 2; await db.product.findUnique({ where: { slug }, select: { id: true } }); i++) slug = `${base}-${i}`;
  let sku = r.code || r.fieldTo.barcode || `IMP-${randomUUID().slice(0, 8)}`; for (let i = 2; await db.product.findUnique({ where: { sku }, select: { id: true } }); i++) sku = `${r.code || "IMP"}-${i}`;
  const parsed = parseDescription(r.memo ?? "");
  const w = r.fieldTo.widthCm ? toNum(r.fieldTo.widthCm) : 0, h = r.fieldTo.heightCm ? toNum(r.fieldTo.heightCm) : 0, dd = r.fieldTo.lengthCm ? toNum(r.fieldTo.lengthCm) : 0;
  const p = await db.product.create({ data: {
    erpCode: `imp-${randomUUID()}`, slug, sku, title, ean: r.fieldTo.barcode ?? null, brandId: brand.id, categoryId: cat.id, summary: r.fieldTo.shortDesc ?? null, description: parsed.text || null, active: false, source: "import",
    specs: { create: r.specTo.map((s, i) => ({ groupName: "Τεχνικά χαρακτηριστικά", key: s.label, value: s.value, sortNo: i, source: "import" })) },
    ...(w && h && dd ? { dimensions: { create: { source: "manual", w, h, d: dd, rawKey: "Εισαγωγή excel" } } } : {}),
  }, select: { id: true } });
  return { ok: true, productId: p.id, message: `Νέο προϊόν μόνο στο κατάστημα — ${ESHOP_ONLY_INACTIVE}· δεν έχει τιμή ούτε απόθεμα μέχρι να δημιουργηθεί και στο SoftOne.` };
}
