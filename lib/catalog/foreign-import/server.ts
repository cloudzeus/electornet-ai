import "server-only";
import { profileFilePaths, type PathAiResult } from "./path-ai";
import { applyPathAi, type FileProfile } from "./path-ai-core";
import { DEFAULT_POLICY, improves, policyPrice, splitByPolicy, type UpdatePolicy } from "@/lib/catalog/xml-import/policy-core";
import { parseDescription, toPlainText } from "@/lib/softone/describe";
import { db } from "@/lib/db";
import { planImport, applyImport, WEB_GROUP_LABEL, FIELD_LABELS, type ExtraItem } from "@/lib/catalog/supplier-import";
import { planMedia, applyMedia, type MediaRow } from "@/lib/catalog/supplier-media";
import { pagesToImages } from "./page-photos";
import { loadGroups, groupOfCategory, plain, FIELDS, type FieldKey, type ParsedRow } from "@/lib/catalog/supplier-sheet";
import { itemWriteEnabled, writeWebPrice, writeInitialWebPrice, webPriceWriteEnabled, writeItem, writeWebExcluded, webFlagWriteEnabled, WEB_FLAG_OFF } from "@/lib/softone/item-write";
import { initialPrices, saveInitialPrices } from "@/lib/promo/initial-prices";
import { syncItem } from "@/lib/softone/catalog";
import { resolveItems } from "@/lib/catalog/import-hub/resolve";
import { uncheckedWarning, probeFailedWarning } from "@/lib/catalog/import-hub/resolve-core";
import { projectItem } from "@/lib/softone/project";
import { OPEN, pendingFields, pendingFieldsJson, mergePendingSite, pendingMedia, newItemCode } from "@/lib/catalog/foreign-import/pending-core";
import { applySiteSpecWrites } from "@/lib/catalog/foreign-import/site-specs";
import { recordWrites, itemWrites, normWrite, type RunRef } from "@/lib/catalog/import-hub/history";
import { parseMoney, pickRule, type Rounding } from "@/lib/catalog/pricing/markup";
import { labelKey, toRows, enrichIdsOf, resolveMatches, buildMatchIndex, normEan, barcodeKey, mergeMedia, picksToRemember, editRowKeys, rowKeys, type FixKey, fieldLabelDefs, moreSuggestions, meaningSuggestions, nameWordSuggestions, isNameLabel, NAME_WORD, autoSpecSource, columnFedFields, icecatFieldsInto, applyCellsLater, autoCellMap, cellLabels, pickRowCategories, type ForeignRow, type MappingConfig, type SpecValueMap } from "@/lib/catalog/foreign-import/core";
import { foreignRowPreview, priceApplies, wantedWebExcluded, mergeRowFlags, type WebExcludedOpts, type WebExcludedChoice, rowStatus, skipNewNote, newDuplicates, rekeySpecs, ruleLabel, planPrice, mostCommon, matchChanged, sameItemRows, chunks, sectionTitle, namesDiffer, openDuplicates, SECTION_TITLE, PRICE_OFF_NOTE, NO_WEB_CATEGORY, OBSOLETE_EXISTING, SITE_SPECS_LATER, SITE_SPECS_NEW, siteSkipNote, siteSpecWrites, pickLostBarcodes, LOST_BARCODE, type SiteSpecWrites, type ForeignPlanRow, type ForeignPrice, type RowStatus } from "@/lib/catalog/foreign-import/plan-core";
import { UserError } from "@/lib/catalog/foreign-import/core";
import { configIds, type RecentJob } from "@/lib/catalog/foreign-import/ui-core";
import { suggestProductCategories } from "@/lib/catalog/category-ai";
import { categoryOptions } from "@/lib/catalog/foreign-import/options";
import { loadCategoryContext, rememberCategories, eprelGroupOfModels, categoryMemoryOn } from "@/lib/catalog/import-hub/category-memory";
import { similarDecisions, similarLabels } from "@/lib/catalog/import-hub/decision-memory";
import type { DecisionHint, LabelHint } from "@/lib/catalog/import-hub/decision-memory-core";
import { scoreCategories, topCandidates, agreedCategories, learnablePaths, tallyVotes, categoryMemoryKey, labelNorm, scorePaths, folderFallback, type CatHow, type CatPick, type CatCandidate, type CatContext, type PathScore, type Votes } from "@/lib/data-import";
import { collectLabels, matchLabels, decideMatches, uniformValue, specWrite, valueNorm, SPEC_VALUE_IGNORE, type LabelStat, type LabelMatch, type TargetDef, type Decided } from "@/lib/data-import";
import { specValuesByKey, siteSpecValues, type SpecValues } from "@/lib/catalog/import-hub/spec-values";
import { engineSteps, cacheByName } from "@/lib/catalog/foreign-import/unattended-core";
import { loadLabelMemory, rememberLabels, labelMemoryOn, acceptedByPrefix } from "@/lib/catalog/import-hub/spec-memory";
import { loadValueMemory, rememberValues, valueMemoryOn } from "@/lib/catalog/import-hub/value-memory";
import { seenChanged, SEEN_CHANGED, primaryEnergyKey, sciMatches, gtin14, eanVariants, type Source, type PreviewRow } from "@/lib/data-import";
import { eprelGroupsFor } from "@/lib/catalog/energy-types";
import { hasEprelKey } from "@/lib/eprel/client";
import { enrichRows, fillFrom, sampleByGroup, icecatLabels, applyBudget, pastDeadline, shortfalls, prefetchIcecatRows, icecatCachedIds, ENRICH_DEFAULT, ENRICH_OFF, ENRICH_PREVIEW_BUDGET_MS, ENRICH_ROW_CAP, SKIPPED_NOTE, LATE_NOTE, LATER_NOTE, type EnrichOpts, type EnrichRow, type Enriched, type IcecatHit } from "@/lib/catalog/import-hub/enrich-sources";
import { matchProductEprel } from "@/lib/catalog/eprel-match";

export type { ForeignPlanRow, RowStatus } from "@/lib/catalog/foreign-import/plan-core";

/**
 * Εισαγωγή από ξένο Excel — σχέδιο και εκτέλεση. Το `planForeign` βγάζει από τον αντιστοιχισμένο πίνακα μια κατάσταση ανά
 * γραμμή και την κρατά ως ImportJob (πρόχειρο). Το `applyForeign` ξαναϋπολογίζει το σχέδιο των γραμμών με φρέσκα δεδομένα
 * (δεν εμπιστεύεται το αποθηκευμένο) και εκτελεί: υπάρχοντα είδη μέσω της μηχανής του template σε «μόνο κενά», φωτογραφίες
 * μέσω της βιβλιοθήκης, τιμή web μόνο αν λείπει· νέα είδη → PendingItem για έγκριση. Με κλειστή εγγραφή στο SoftOne τα
 * στοιχεία του ERP μένουν «σε αναμονή» και δεν γράφεται τίποτα (ούτε στο κατάστημα)· οι φωτογραφίες περνούν κανονικά.
 */
/** writeOn / priceOn = ο διακόπτης του SoftOne και η εγγραφή τιμής web (S1_WEB_PRICE_WRITE) τη στιγμή της προεπισκόπησης (ο χρήστης ενέκρινε αυτό που είδε) */
/** Τι επιτρέπεται να αλλάξει σε υπάρχοντα είδη και πώς βγαίνει η τιμή (XML προμηθευτές)· χωρίς αυτό = «μόνο κενά» και κόστος × markup, όπως στο Excel. */
/** `enrich`: «Συμπλήρωση από Icecat και EPREL» — απουσία = και τα δύο ανοιχτά */
export type EngineOpts = { policy: UpdatePolicy; priceMode: "cost" | "retail"; enrich?: EnrichOpts; /** «Εξαίρεση Web» ειδών που υπάρχουν ήδη· απουσία = καμία αλλαγή */ webExcluded?: WebExcludedOpts; /** «Μόνο συμπλήρωση»: τα νέα μένουν «καμία αλλαγή» */ noCreate?: boolean;
  /** XML του scheduler (κανείς δεν βλέπει την οθόνη): χωρίς καταρράκτη/μνήμη κατηγοριών, τιμές από κρυφή μνήμη (`engineSteps`) */ unattended?: boolean };
const DEFAULT_OPTS: EngineOpts = { policy: DEFAULT_POLICY, priceMode: "cost" };
// XML του scheduler: οι δικές μας τιμές (ενιαία μορφή στην εγγραφή) ανά όνομα, 10 λεπτά — όχι groupBy σε κάθε παρτίδα των 10
const VALUES_TTL = 10 * 60_000;
const specValuesCached = cacheByName(specValuesByKey, labelNorm, VALUES_TTL), siteValuesCached = cacheByName(siteSpecValues, (k) => k, VALUES_TTL);
type Stored = { foreign: ForeignRow[]; plan: ForeignPlanRow[]; headerRow: number; config: MappingConfig; writeOn?: boolean; priceOn?: boolean; results?: Record<number, string>; opts?: EngineOpts;
  /** γραμμές που ο χρήστης άφησε έξω από την προεπισκόπηση (lib/suppliers/file-detail `ignoreRows`): μένουν εδώ για επαναφορά */
  ignored?: ForeignRow[];
  /** ό,τι βρήκαν Icecat / EPREL στην προεπισκόπηση, ανά γραμμή: η εκτέλεση γράφει αυτό (δεν ξαναψάχνει)· `later` = ψάχνεται στην εκτέλεση */
  enriched?: Record<number, Enriched> };
/** `parsed` = πεδία «μόνο κενά», `parsedOver` = πεδία προς αντικατάσταση (ίδια γραμμή, δύο περάσματα της μηχανής) */
/** `extra` = το είδος όταν βρέθηκε στο SoftOne αλλά όχι στον καθρέφτη· `mediaLater` = φωτογραφίες που περιμένουν να γίνει πρώτα προϊόν (μετά τη web κατηγορία) */
type Ctx = { row: ForeignRow; plan: ForeignPlanRow; mtrl: number | null; groupS1Id: number | null; specs: Record<string, string>; parsed?: ParsedRow; parsedOver?: ParsedRow; media?: MediaRow; extra?: ExtraItem; mediaLater?: MediaRow; supplierAvail?: string | null;
  /** «Μόνο στο site»: εγγραφές Spec στη βάση μας (ποτέ SoftOne) για το προϊόν `productId` */
  siteSpecs?: SiteSpecWrites & { productId: string };
  /** Icecat / EPREL: το αποτέλεσμα, τα χαρακτηριστικά που συμπληρώνει (ονόματα ομάδας) με την πηγή τους, φωτογραφίες νέου είδους */
  enriched?: Enriched; added?: Record<string, string>; from?: Record<string, Source>; images?: string[];
  /** νέα γραμμή καταργημένη από τον προμηθευτή: δεν γίνεται τίποτα (καμία αλλαγή, κανένα Icecat/EPREL) */
  obsolete?: boolean };
const INACTIVE_NOTE = "Το είδος είναι ανενεργό στο SoftOne — μένει ανενεργό· ενεργοποίησέ το πρώτα αν θέλεις να φανεί στο eshop";
const AVAIL_LABEL: Record<string, string> = { "in-stock": "Διαθέσιμο", low: "Μικρό απόθεμα", order: "Κατόπιν παραγγελίας", unavailable: "Μη διαθέσιμο" };
const extraOf = (ctx: Ctx[]) => ctx.filter((c) => c.extra).map((c) => c.extra!);

/**
 * Τα id που αναφέρει η αντιστοίχιση πρέπει να υπάρχουν ακόμη — αλλιώς θα κατέληγαν σε PendingItem με άκυρο id και η
 * έγκριση θα έσκαγε αργότερα, χωρίς να φταίει η γραμμή. Ελέγχεται πριν από οτιδήποτε άλλο, σε κάθε αποθήκευση.
 */
export async function assertConfigIds(config: MappingConfig): Promise<void> {
  const ids = configIds(config);
  const [nb, nc, nu, nm] = await Promise.all([
    ids.brands.length ? db.brand.count({ where: { id: { in: ids.brands } } }) : 0,
    ids.categories.length ? db.category.count({ where: { id: { in: ids.categories } } }) : 0,
    ids.units.length ? db.unit.count({ where: { id: { in: ids.units } } }) : 0,
    ids.marks.length ? db.itemMark.count({ where: { id: { in: ids.marks } } }) : 0,
  ]);
  if (nb !== ids.brands.length || nc !== ids.categories.length) throw new UserError("Κάποια μάρκα ή κατηγορία της αντιστοίχισης δεν υπάρχει πια — ξαναδιάλεξέ τη.");
  if (nu !== ids.units.length) throw new UserError("Κάποια μονάδα μέτρησης της αντιστοίχισης δεν υπάρχει πια — ξαναδιάλεξέ τη.");
  if (nm !== ids.marks.length) throw new UserError("Κάποια εμπορική σήμανση της αντιστοίχισης δεν υπάρχει πια — ξαναδιάλεξέ τη.");
}

/**
 * Κατηγορία από τεκμήρια για γραμμές χωρίς κατηγορία: rowNo → πρόταση. `known` = διαδρομή του αρχείου → κατηγορία των ειδών του
 * ίδιου αρχείου που υπάρχουν ήδη. EPREL μόνο από τον καθρέφτη της βάσης· Icecat όπως το έφερε το `compute` (με «Συμπλήρωση από Icecat»). Μόνο ανάγνωση.
 */
/** `fileVotes`/`fileRows`: από τα γνωστά του αρχείου· `icecatVotes`: κατηγορία Icecat → δική μας από τα γνωστά της ίδιας εκτέλεσης· `icecatOf`: κατηγορία Icecat της γραμμής */
type CatEvidence = { fileVotes?: Votes; fileRows?: Record<string, number>; icecatVotes?: Votes; icecatOf?: (rowNo: number) => string | undefined };
/** `scored`: οι 5 καλύτερες υποψήφιες με βάρος και τεκμήρια — για την κατηγορία ανά διαδρομή (`scorePaths`) */
type Cascaded = CatPick & { candidates: ReturnType<typeof topCandidates>; scored: CatCandidate[] };
async function cascadeCategories(rows: ForeignRow[], brandName: (id: string) => string | undefined, ev: CatEvidence, /** παίρνει το context (κόμβοι, ετικέτες ομάδων) για την κάλυψη ανά διαδρομή */ out?: { ctx?: CatContext }): Promise<Map<number, Cascaded>> {
  const brandOf = (r: ForeignRow) => (r.brandId && brandName(r.brandId)) || undefined;
  const modelOf = (r: ForeignRow) => (r.fields.factoryCode || r.fields.code || "").trim() || undefined;
  const [ctx, eprelOf] = await Promise.all([
    loadCategoryContext(rows.map((r) => r.brandId).filter((x): x is string => !!x)),
    eprelGroupOfModels(rows.flatMap((r) => { const brand = brandOf(r), model = modelOf(r); return brand && model ? [{ brand, model }] : []; })),
  ]);
  const full = { ...ctx, ...ev };
  if (out) out.ctx = full;
  const picks = new Map<number, Cascaded>();
  for (const r of rows) {
    const f = r.fields, brand = brandOf(r), model = modelOf(r);
    const { pick, candidates } = scoreCategories({
      value: r.categoryRaw, name: (f.name || f.shortDesc || f.code || f.factoryCode || "").trim(), brand, model,
      labels: cellLabels(r), eprel: brand && model ? eprelOf(brand, model) : undefined, icecat: ev.icecatOf?.(r.rowNo),
    }, full);
    if (pick) picks.set(r.rowNo, { ...pick, candidates: topCandidates(candidates, full.nodes), scored: candidates.slice(0, 5) });
  }
  return picks;
}

const SHEET = "Εισαγωγή";
const keyOf = (rowNo: number) => `${SHEET}#${rowNo}`;
const LABEL = { ...Object.fromEntries(FIELDS.map((f) => [f.key, f.header])), grossWeightKg: "Βάρος συσκευασίας (μικτό, kg)", webName: "Περιγραφή για Web", availText: "Κείμενο διαθεσιμότητας", extWarranty: "Επέκταση εγγύησης" } as Record<FieldKey, string>;
export const WEB_EXCLUDED_NOTE = "Έχει «Εξαίρεση Web» στο SoftOne: δεν ανεβαίνει στο site, γι' αυτό μένει εκτός εισαγωγής εκτός αν το διαλέξεις.";
const NUMERIC: FieldKey[] = ["guaranteeMonths", "widthCm", "heightCm", "lengthCm", "weightKg", "grossWeightKg"];
const ROUNDING = new Set<Rounding>(["none", "int", "90", "99"]);
const short = (s: string) => (s.length > 70 ? `${s.slice(0, 67)}…` : s);
const mediaCount = (r: ForeignRow) => r.media.image.length + r.media.banner.length + r.media.video.length;
// Λίστες `in` σε κομμάτια: ένα αρχείο έχει έως 10.000 γραμμές (×2 κωδικοί), το όριο παραμέτρων ανά ερώτημα είναι 32.767
const CHUNK = 5000;
async function inChunks<T, R>(values: T[], fn: (part: T[]) => Promise<R[]>): Promise<R[]> {
  const out: R[] = [];
  for (const part of chunks(values, CHUNK)) out.push(...(await fn(part)));
  return out;
}

/**
 * Το σχέδιο με φρέσκα δεδομένα (καμία εγγραφή). Με `only` υπολογίζονται μόνο αυτές οι γραμμές (η βάση δουλεύει ανάλογα
 * με αυτές, όχι με όλο το αρχείο)· οι έλεγχοι ανάμεσα σε γραμμές (ίδιο είδος, διπλά νέα) γίνονται σε ΟΛΟ το αρχείο, με το
 * αποθηκευμένο σχέδιο για τις γραμμές που δεν ξαναϋπολογίζονται.
 */
/** `enrich.done`: αποτελέσματα Icecat/EPREL της προεπισκόπησης (επαναχρησιμοποιούνται)· `enrich.applyBudgetMs`: εκτέλεση — όριο χρόνου για όσες δεν ψάχτηκαν */
/** `cells`: η αντιστοίχιση (και αποκωδικοποίηση) ετικετών του βήματος 2 — για τα κελιά χαρακτηριστικών των γραμμών που παίρνουν κατηγορία εδώ */
/** `info` (έξοδος): οι ψήφοι αρχείου που χρησιμοποιήθηκαν — για τη μνήμη διαδρομών μετά την εκτέλεση */
async function compute(all: ForeignRow[], writeOn: boolean, priceOn: boolean, only?: { rowNos: Set<number>; stored: ForeignPlanRow[] }, opts: EngineOpts = DEFAULT_OPTS, enrich?: { done?: Record<number, Enriched>; applyBudgetMs?: number }, cells?: Pick<MappingConfig, "specCellMap" | "specCellDecode" | "specValueMap" | "icecatMap" | "specNameWords">, info?: CatEvidence): Promise<Ctx[]> {
  const { policy } = opts;
  let foreign = only ? all.filter((r) => only.rowNos.has(r.rowNo)) : all;
  // ---- αντιστοίχιση με το SoftOne ----
  const t = (s?: string) => (s ?? "").trim();
  const mtrls = foreign.map((r) => Number(t(r.fields.mtrl))).filter((n) => Number.isInteger(n) && n > 0);
  const codes = [...new Set(foreign.map((r) => t(r.fields.code)).filter(Boolean))];
  const factoryCodes = [...new Set(foreign.map((r) => t(r.fields.factoryCode)).filter(Boolean))];
  const barcodes = [...new Set(foreign.map((r) => t(r.fields.barcode)).filter(Boolean))];
  const [brands, rules, vats] = await Promise.all([
    db.brand.findMany({ select: { id: true, name: true, s1Id: true } }),
    db.markupRule.findMany({ where: { active: true }, orderBy: { createdAt: "asc" } }),
    db.vatRate.findMany({ where: { s1Id: { not: null } }, select: { s1Id: true, percent: true } }),
  ]);
  const brandOfS1 = new Map(brands.filter((b) => b.s1Id).map((b) => [b.s1Id!, b.id]));
  const brandName = new Map(brands.map((b) => [b.id, b.name]));
  const vatOf = new Map(vats.map((v) => [v.s1Id!, Number(v.percent)]));
  // Κοινός εντοπισμός: καθρέφτης (μόνο είδη του web), ενεργά είδη χωρίς web κατηγορία (να μη δημιουργηθούν ξανά ως «νέα») και ανενεργά
  const { items: found, extra: offWebOf, unchecked, probeFailed } = await resolveItems({ mtrls, codes, barcodes, factoryCodes }, { inactiveLimit: 40 });
  const items = found.map((i) => ({ ...i, eshopPrice: i.price ?? null, manufacturerS1Id: i.manufacturerS1Id ?? null, vatS1Id: i.vatS1Id ?? null, shortDesc: i.shortDesc ?? null, longDesc: i.longDesc ?? null }));
  // Κλειδί (κωδικός / EAN / κωδικός κατασκευαστή) σε 2+ είδη → διφορούμενο: η γραμμή που το χτυπά βγαίνει πρόβλημα
  const index = buildMatchIndex(items.map((i) => ({ ...i, brandId: i.manufacturerS1Id != null ? brandOfS1.get(String(i.manufacturerS1Id)) ?? null : null })));
  const matches = resolveMatches(foreign, index);
  const mtrlOf = new Map(matches.map((m) => [m.rowNo, m.mtrl]));
  // Έλεγχοι ανάμεσα σε γραμμές σε όλο το αρχείο: φρέσκια αντιστοίχιση για όσες ξαναϋπολογίζονται, αποθηκευμένη για τις άλλες
  const allMtrl = new Map<number, number | null>(all.map((r) => [r.rowNo, null]));
  for (const p of only?.stored ?? []) if (allMtrl.has(p.rowNo)) allMtrl.set(p.rowNo, p.mtrl ?? null);
  for (const [n, m] of mtrlOf) allMtrl.set(n, m);
  // Νέα είδη χωρίς κατηγορία από στήλη/φύλλο: κατηγορία από τεκμήρια (σε αντίγραφα — το αποθηκευμένο αρχείο δεν αλλάζει)
  const catHow = new Map<number, CatHow>(), catHint = new Map<number, NonNullable<ForeignPlanRow["categoryHint"]>>();
  const eo = opts.enrich ?? ENRICH_DEFAULT;
  const itemOfEarly = new Map(items.map((i) => [i.mtrl, i]));
  // Icecat που φέραμε πριν την κατηγορία (rowNo → απάντηση), όσες δεν πρόλαβαν, και ο χρόνος που πήρε (αφαιρείται από τη συμπλήρωση)
  const icecatPre = new Map<number, IcecatHit>(), icecatLate = new Set<number>();
  let icecatSpent = 0;
  const steps = engineSteps(opts.unattended);
  // XML χωρίς άνθρωπο: καμία κατηγορία από τεκμήρια — μένει η αντιστοίχιση του feed, τα νέα χωρίς κατηγορία πάνε σε αναμονή
  const noCat = steps.cascade ? foreign.filter((r) => !r.categoryId && mtrlOf.get(r.rowNo) == null) : [];
  if (noCat.length) {
    // Τα είδη ΟΛΟΥ του αρχείου που υπάρχουν ήδη έχουν κατηγορία: «η διαδρομή Χ του προμηθευτή = η δική μας Υ»
    const knownAll = all.filter((r) => allMtrl.get(r.rowNo) != null);
    const prodOf = new Map((await inChunks([...new Set(knownAll.map((r) => String(allMtrl.get(r.rowNo))))], (p) => db.product.findMany({ where: { erpCode: { in: p } }, select: { id: true, erpCode: true, categoryId: true } }))).map((p) => [p.erpCode, p]));
    const catOfRow = (r: ForeignRow) => prodOf.get(String(allMtrl.get(r.rowNo)))?.categoryId;
    const known = knownAll.flatMap((r) => { const c = catOfRow(r); return c && r.categoryRaw ? [{ key: r.categoryRaw, categoryId: c }] : []; });
    const fileRows: Record<string, number> = {};
    for (const r of all) if (r.categoryRaw) { const k = categoryMemoryKey(r.categoryRaw); fileRows[k] = (fileRows[k] ?? 0) + 1; }
    const ev: CatEvidence = { fileVotes: tallyVotes(known, categoryMemoryKey), fileRows };
    if (info) Object.assign(info, ev);
    // Icecat ΠΡΙΝ την κατηγορία (μόνο με «Συμπλήρωση από Icecat»), μέσα στο ίδιο όριο χρόνου: η κατηγορία του Icecat είναι τεκμήριο και
    // η ίδια απάντηση περνά στη συμπλήρωση (μία κλήση ανά γραμμή). Γνωστά είδη πρώτα (από αυτά μαθαίνουμε «κατηγορία Icecat → δική μας»)
    if (eo.icecat) {
      const doneOf = (n: number) => { const e = enrich?.done?.[n]; return e && !e.later ? e : undefined; };
      const cached = await icecatCachedIds(foreign.filter((r) => catOfRow(r)).map((r) => prodOf.get(String(mtrlOf.get(r.rowNo)))!.id));
      const knownTodo = foreign.filter((r) => { const p = prodOf.get(String(mtrlOf.get(r.rowNo))); return p && !cached.has(p.id) && !doneOf(r.rowNo) && itemOfEarly.get(mtrlOf.get(r.rowNo)!)?.specGroupS1Id != null; });
      const newTodo = noCat.filter((r) => !doneOf(r.rowNo));
      const qOf = (r: ForeignRow): EnrichRow => {
        const it = itemOfEarly.get(mtrlOf.get(r.rowNo) ?? -1), bId = r.brandId ?? (it?.manufacturerS1Id != null ? brandOfS1.get(String(it.manufacturerS1Id)) : undefined);
        return { key: keyOf(r.rowNo), ean: normEan(t(r.fields.barcode)) ?? it?.barcode ?? null, code: it?.code ?? enrichIdsOf(r).code, model: t(r.fields.factoryCode) || it?.factoryCode || null, brand: enrichIdsOf(r, bId && brandName.get(bId)).brand, brandRaw: r.brandRaw, title: t(r.fields.name), groupS1Id: null };
      };
      const t0 = Date.now(), base = enrich?.applyBudgetMs ?? ENRICH_PREVIEW_BUDGET_MS;
      const { hits, late } = await prefetchIcecatRows([...knownTodo, ...newTodo].map(qOf), { budgetMs: base, cap: enrich?.applyBudgetMs !== undefined ? Infinity : ENRICH_ROW_CAP });
      icecatSpent = Date.now() - t0;
      for (const r of [...knownTodo, ...newTodo]) { const h = hits.get(keyOf(r.rowNo)); if (h) icecatPre.set(r.rowNo, h); }
      for (const k of late) icecatLate.add(Number(k.slice(SHEET.length + 1)));
      const catIcecat = (n: number) => icecatPre.get(n)?.category ?? doneOf(n)?.icecatHit?.category ?? doneOf(n)?.icecatCategory;
      ev.icecatVotes = tallyVotes(knownAll.flatMap((r) => { const c = catOfRow(r); return c ? [{ key: catIcecat(r.rowNo), categoryId: c }] : []; }), labelNorm);
      ev.icecatOf = catIcecat;
    }
    const picks = await cascadeCategories(noCat, (id) => brandName.get(id), ev);
    // Εφαρμόζονται ΜΟΝΟ οι σίγουρες· οι αβέβαιες μένουν υπόδειξη στη γραμμή (καθορίζουν ομάδα, ΦΠΑ και τιμή — δεν γράφονται από μαντεψιά)
    for (const [n, p] of picks) if (p.sure) catHow.set(n, p.how); else catHint.set(n, { categoryId: p.categoryId, how: p.how, why: p.why, candidates: p.candidates });
    if (catHow.size) foreign = foreign.map((r) => (catHow.has(r.rowNo) ? { ...r, categoryId: picks.get(r.rowNo)!.categoryId } : r));
  }
  const itemOf = new Map(items.map((i) => [i.mtrl, i]));
  const dups = newDuplicates(all, allMtrl), same = sameItemRows(allMtrl);

  // ---- προϊόντα του καταστήματος, κατηγορίες, ομάδες χαρακτηριστικών ----
  const matched = [...new Set(matches.map((m) => m.mtrl).filter((x): x is number => x != null))];
  // Η ομάδα βγαίνει από την κατηγορία του feed για τα νέα ΚΑΙ για όσα υπάρχοντα δεν έχουν web ομάδα στο SoftOne
  const needsGroup = (r: ForeignRow) => { const m = mtrlOf.get(r.rowNo); return m == null || itemOf.get(m)?.specGroupS1Id == null; };
  const newCats = [...new Set(foreign.filter((r) => needsGroup(r) && r.categoryId).map((r) => r.categoryId!))];
  const ruleCats = rules.map((r) => r.categoryId).filter((x): x is string => !!x);
  const [products, cats] = await Promise.all([
    inChunks(matched.map(String), (p) => db.product.findMany({ where: { erpCode: { in: p } }, select: { id: true, erpCode: true, brandId: true, categoryId: true, supplierAvail: true } })),
    db.category.findMany({ where: { id: { in: [...new Set([...newCats, ...ruleCats])] } }, select: { id: true, name: true, erpCode: true } }),
  ]);
  const productOf = new Map(products.map((p) => [p.erpCode, p]));
  // «Μόνο στο site»: τα τρέχοντα Spec των προϊόντων, για ενημέρωση χωρίς διπλά (μόνο αν κάποια γραμμή έχει τέτοια)
  const specsOfProduct = new Map<string, { id: string; key: string; value: string; source: string }[]>();
  if (foreign.some((r) => r.siteSpecs && Object.keys(r.siteSpecs).length))
    for (const sp of await inChunks(products.map((p) => p.id), (p) => db.spec.findMany({ where: { productId: { in: p } }, select: { id: true, productId: true, key: true, value: true, source: true } })))
      specsOfProduct.set(sp.productId, [...(specsOfProduct.get(sp.productId) ?? []), { id: sp.id, key: sp.key, value: sp.value, source: sp.source ?? "" }]);
  // Η κύρια φωτογραφία κάθε υπάρχοντος προϊόντος, για την προεπισκόπηση της κάρτας του (μόνο ανάγνωση)
  const mainImage = new Map<string, string>();
  for (const m of await inChunks(products.map((p) => p.id), (p) => db.media.findMany({ where: { productId: { in: p }, kind: "image", hidden: false }, select: { productId: true, url: true }, orderBy: [{ productId: "asc" }, { sortNo: "asc" }] })))
    if (m.productId && !mainImage.has(m.productId)) mainImage.set(m.productId, m.url);
  const catName = new Map(cats.map((c) => [c.id, c.name]));
  // Ομάδα για νέο είδος: από την κατηγορία του site (s1:g:…), αλλιώς η συχνότερη ομάδα των ειδών που είναι ήδη στην κατηγορία
  const groupOfCat = new Map<string, number | null>();
  const viaItems = cats.filter((c) => newCats.includes(c.id) && groupOfCategory(c.erpCode) == null).map((c) => c.id);
  for (const c of cats) if (newCats.includes(c.id)) groupOfCat.set(c.id, groupOfCategory(c.erpCode));
  if (viaItems.length) {
    const ps = await db.product.findMany({ where: { categoryId: { in: viaItems } }, select: { erpCode: true, categoryId: true } });
    const nums = ps.filter((p) => /^\d+$/.test(p.erpCode));
    const sg = await inChunks(nums.map((p) => Number(p.erpCode)), (p) => db.s1Item.findMany({ where: { mtrl: { in: p }, missing: false }, select: { mtrl: true, specGroupS1Id: true } }));
    const sgOf = new Map(sg.map((s) => [String(s.mtrl), s.specGroupS1Id]));
    for (const c of viaItems) groupOfCat.set(c, mostCommon(nums.filter((p) => p.categoryId === c).map((p) => sgOf.get(p.erpCode))));
  }
  const groupIds = new Set<number>();
  for (const m of matches) { const g = m.mtrl != null ? itemOf.get(m.mtrl)?.specGroupS1Id : null; if (g != null) groupIds.add(g); }
  for (const g of groupOfCat.values()) if (g != null) groupIds.add(g);
  const [groups, valueMem] = await Promise.all([loadGroups([...groupIds]), loadValueMemory([...groupIds])]);
  // Κατηγορία πρώτα, μετά το κελί: όσες γραμμές πήραν κατηγορία εδώ περνούν τώρα τα κελιά χαρακτηριστικών στην ομάδα της
  // (με την αντιστοίχιση του βήματος 3 αν ο χρήστης είδε την ομάδα, αλλιώς μόνο οι βέβαιες αντιστοιχίσεις)
  const later = foreign.flatMap((r, i) => (catHow.has(r.rowNo) && (r.cellsLater || cells?.specNameWords) ? [i] : []));
  if (later.length) {
    const mem = await loadLabelMemory([...new Set(later.map((i) => groupOfCat.get(foreign[i].categoryId!)).filter((g): g is number => g != null))]);
    for (const i of later) {
      const r = foreign[i], g = groupOfCat.get(r.categoryId!), grp = g != null ? groups.get(g) : undefined;
      if (grp) foreign[i] = applyCellsLater(r, g!, { ...autoCellMap(cellLabels(r), grp.specs.map((x) => x.name), mem[g!] ?? {}), ...cells?.specCellMap?.[String(g)] }, cells?.specCellDecode, cells?.specNameWords?.[String(g)]);
    }
  }
  // Ενιαίες τιμές: οι δικές μας τιμές ανά κλειδί σε ΟΛΕΣ τις ομάδες (χαρακτηριστικά του SoftOne και «μόνο στο site») — μόνο ανάγνωση.
  // Μετά το applyCellsLater: τα κελιά που πέρασαν τώρα στην ομάδα τους έχουν κι αυτά κλειδιά «μόνο στο site».
  const siteKeys = [...new Set(foreign.flatMap((r) => Object.keys(r.siteSpecs ?? {})))];
  const [specVals, siteVals] = await Promise.all([(steps.cachedValues ? specValuesCached : specValuesByKey)([...groups.values()].flatMap((g) => g.specs.map((x) => x.name))), (steps.cachedValues ? siteValuesCached : siteSpecValues)(siteKeys)]);
  // ΦΠΑ για νέα είδη: ο συχνότερος συντελεστής των ειδών της ίδιας ομάδας (όπως το createInSoftone παίρνει ΦΠΑ από αδελφό είδος)
  const newGroups = [...new Set([...groupOfCat.values()].filter((g): g is number => g != null))];
  const vatPairs = newGroups.length ? await db.s1Item.groupBy({ by: ["specGroupS1Id", "vatS1Id"], where: { specGroupS1Id: { in: newGroups }, missing: false }, _count: { _all: true } }) : [];
  const vatOfGroup = (g: number | null) => {
    const best = vatPairs.filter((v) => v.specGroupS1Id === g && v.vatS1Id != null).sort((a, b) => b._count._all - a._count._all)[0];
    return (best && vatOf.get(String(best.vatS1Id))) ?? 24;
  };
  // «Αρχική Τιμή Web» (NUM03): ο καθρέφτης της — το ίδιο που διαβάζει η προσφορά «Διαγραμμένες τιμές SoftOne»
  const initialNow = foreign.some((r) => r.initialPrice?.trim()) ? await initialPrices() : new Map<string, number>();
  const priceOf = (r: ForeignRow, brandId: string | null, categoryId: string | null, vat: number) => {
    const rule = pickRule(rules, brandId, categoryId);
    return policyPrice({
      mode: opts.priceMode, vatIncluded: policy.vatIncluded, markupPercent: policy.markupPercent,
      cost: r.cost, rrp: r.rrp, webPrice: r.webPrice ?? null, vat,
      rule: rule ? { percent: rule.percent, rounding: ROUNDING.has(rule.rounding as Rounding) ? (rule.rounding as Rounding) : "none" } : null,
      label: rule ? ruleLabel(rule, { brand: rule.brandId ? brandName.get(rule.brandId) : undefined, category: rule.categoryId ? catName.get(rule.categoryId) : undefined }) : "",
    });
  };

  // ---- ανά γραμμή ----
  const ctx: Ctx[] = foreign.map((row, i) => {
    const m = matches[i];
    const it = m.mtrl != null ? itemOf.get(m.mtrl) : undefined;
    const code = t(row.fields.code) || t(row.fields.factoryCode);
    const plan: ForeignPlanRow = { rowNo: row.rowNo, title: it?.name ?? (t(row.fields.name) || code), status: "unchanged", mtrl: m.mtrl ?? undefined, code: it?.code ?? (code || undefined), ...(catHow.has(row.rowNo) ? { categoryHow: catHow.get(row.rowNo) } : row.categorySrc ? { categoryHow: row.categorySrc } : {}), ...(catHint.has(row.rowNo) ? { categoryHint: catHint.get(row.rowNo) } : {}), changes: [], media: 0, warnings: [...(row.warnings ?? [])] };
    if (it) {
      // Λάθος ταίριασμα πρέπει να φαίνεται: το όνομα του αρχείου δίπλα στο δικό μας και με ποιο κλειδί βρέθηκε
      if (t(row.fields.name)) plan.fileName = t(row.fields.name);
      if (m.matchedBy) plan.matchedBy = m.matchedBy;
      if (plan.fileName && namesDiffer(it.name, plan.fileName)) plan.warnings.push("Τα ονόματα δεν μοιάζουν — έλεγξε ότι είναι το σωστό είδος.");
      if (it.source === "inactive") plan.warnings.push(INACTIVE_NOTE);
      if (it.webExcluded) { plan.webExcluded = true; plan.warnings.unshift(WEB_EXCLUDED_NOTE); }
      const prod = productOf.get(String(it.mtrl));
      const bId = row.brandId ?? prod?.brandId ?? (it.manufacturerS1Id != null ? brandOfS1.get(String(it.manufacturerS1Id)) : undefined) ?? null;
      const have = prod ? mainImage.get(prod.id) : undefined;
      plan.card = { brand: (bId && brandName.get(bId)) || "", images: [...(have ? [have] : []), ...row.media.image.filter((u) => u !== have)].slice(0, 12), category: null, current: it.eshopPrice };
    }
    // Κλειδιά που δεν ελέγχθηκαν για ανενεργά: το είδος μπορεί να υπάρχει ήδη, γι' αυτό η προειδοποίηση μπαίνει στις γραμμές χωρίς αντιστοίχιση
    if (!it && unchecked > 0) plan.warnings.push(uncheckedWarning(unchecked));
    if (!it && probeFailed > 0) plan.warnings.push(probeFailedWarning(probeFailed));
    if (t(row.fields.barcode) && !normEan(row.fields.barcode!)) plan.warnings.push("Το barcode δεν είναι έγκυρο EAN — περνά όπως το έδωσε ο προμηθευτής.");
    // Αριθμητικά πεδία με κείμενο (π.χ. εγγύηση «60-120»): η μηχανή θα απέρριπτε όλη τη γραμμή — φεύγει μόνο το πεδίο, με σημείωση
    for (const k of NUMERIC) { const v = t(row.fields[k]); if (v && !/^\d+([.,]\d+)?$/.test(v)) { delete row.fields[k]; plan.warnings.push(`«${LABEL[k]}»: «${short(v)}» δεν είναι αριθμός — το πεδίο δεν θα περάσει.`); } }
    let problem = m.problem ?? (m.mtrl == null ? dups.get(row.rowNo) : same.get(row.rowNo)) ?? null;
    const extra = it ? offWebOf.get(it.mtrl) : undefined;
    let groupS1Id: number | null, assignWebGroup = false;
    if (it && it.specGroupS1Id == null) {
      // υπάρχει στο SoftOne χωρίς web ομάδα: την παίρνει από την κατηγορία του feed (αλλαγή στο σχέδιο, γράφεται με την εφαρμογή)
      groupS1Id = row.categoryId ? groupOfCat.get(row.categoryId) ?? null : null;
      if (groupS1Id != null && !groups.has(groupS1Id)) groupS1Id = null;
      if (groupS1Id == null) problem ??= row.categoryId
        ? `Το είδος ${NO_WEB_CATEGORY} και η κατηγορία «${catName.get(row.categoryId) ?? "—"}» δεν αντιστοιχεί σε ομάδα χαρακτηριστικών — διάλεξε άλλη στο βήμα «Κατηγορίες».`
        : `Το είδος ${NO_WEB_CATEGORY} — αντιστοίχισε την κατηγορία του feed στο βήμα «Κατηγορίες» για να την πάρει.`;
      else assignWebGroup = true;
    } else if (it) {
      groupS1Id = it.specGroupS1Id;
      if (!groups.has(groupS1Id!)) problem ??= "Η ομάδα χαρακτηριστικών του είδους δεν υπάρχει πια στο SoftOne.";
    } else {
      // Τίτλος ενότητας του τιμοκαταλόγου, όχι είδος: πρόβλημα, ώστε να μη γίνει ποτέ PendingItem (ούτε στην εκτέλεση)
      if (sectionTitle(row)) problem ??= SECTION_TITLE;
      groupS1Id = row.categoryId ? groupOfCat.get(row.categoryId) ?? null : null;
      if (groupS1Id != null && !groups.has(groupS1Id)) groupS1Id = null;
      if (groupS1Id == null) plan.warnings.push(row.categoryId ? "Δεν βρέθηκε ομάδα χαρακτηριστικών για την κατηγορία — θα οριστεί στην έγκριση." : "Χωρίς κατηγορία site — η ομάδα χαρακτηριστικών θα οριστεί στην έγκριση.");
      if (!t(row.fields.name)) plan.warnings.push("Λείπει το όνομα.");
      if (!code) plan.warnings.push("Χωρίς κωδικό είδους ή κωδικό κατασκευαστή.");
    }
    const g = groupS1Id != null ? groups.get(groupS1Id) : undefined;
    const rk = rekeySpecs(row.specs, g ? g.specs.map((s) => s.name) : null);
    plan.warnings.push(...rk.warnings);
    // Ενιαίες τιμές (ίδια συνάρτηση με τον πίνακα «Τιμές» του βήματος 2): απόφαση χρήστη/μνήμη → κανονική μορφή → η συχνότερη δική μας
    // μορφή. Μετά, χαρακτηριστικό με επιλογές: το ακριβές κείμενο της επιλογής· χωρίς ταίριασμα μένει όπως είναι (προειδοποίηση μόνο σε φίλτρο)
    if (row.siteSpecs) row.siteSpecs = Object.fromEntries(Object.entries(row.siteSpecs).map(([k, v]) => [k, uniformValue(k, v, siteVals[k]?.values ?? []).value]).filter(([, v]) => v !== "")); // «-» / N/A = καμία τιμή
    if (g) for (const def of g.specs) {
      const raw = rk.specs[def.name], mem = valueMem[g.s1Id]?.[def.code] ?? {};
      if (raw == null) continue;
      const w = specWrite(def.name, raw, specVals[labelNorm(def.name)]?.values ?? [], { ...mem, ...cells?.specValueMap?.[String(g.s1Id)]?.[def.name] }, def.options.map((o) => o.name));
      if (w.ignored) { delete rk.specs[def.name]; continue; }
      rk.specs[def.name] = w.value;
      if (w.unmatched && def.isFilter) plan.warnings.push(`Η τιμή “${w.value}” δεν είναι στις επιλογές του φίλτρου “${def.name}”`);
    }
    const c: Ctx = { row, plan, mtrl: m.mtrl, groupS1Id, specs: rk.specs, ...(extra ? { extra } : {}) };
    // πρόβλημα αντιστοίχισης (π.χ. άγνωστο MTRL, κλειδιά σε άλλα είδη) μένει ορατό — δεν κρύβεται πίσω από το «καταργημένο»
    // καταργημένη ή «Μόνο συμπλήρωση»: καμία αλλαγή, κανένα Icecat/EPREL (ίδια διαδρομή με το `obsolete`)
    const skip = !it && !m.problem ? skipNewNote(row.supplierStatus, opts.noCreate) : null;
    if (skip) { plan.warnings = []; plan.notes = [skip]; c.obsolete = true; return c; }
    if (it && row.supplierStatus === "obsolete") plan.warnings.push(OBSOLETE_EXISTING);
    if (problem) { plan.problem = problem; plan.keys = rowKeys(row); return c; }
    if (!it && row.siteSpecs && Object.keys(row.siteSpecs).length) plan.notes = [...(plan.notes ?? []), SITE_SPECS_NEW];
    if (it) {
      const fields: Partial<Record<FieldKey, string>> = { ...row.fields, mtrl: String(it.mtrl) };
      const e = fields.barcode ? normEan(fields.barcode) : null;
      if (e) fields.barcode = e;
      if (t(fields.code).toLowerCase() === it.code.trim().toLowerCase()) delete fields.code;
      // «Έξυπνη» λειτουργία: ό,τι έχει ήδη τιμή αντικαθίσταται μόνο όταν το καινούργιο είναι αποδεδειγμένα καλύτερο
      const have: Partial<Record<FieldKey, string>> = { shortDesc: it.shortDesc ? toPlainText(it.shortDesc) : "", descText: parseDescription(it.longDesc).text, barcode: it.barcode ?? "" };
      const part = splitByPolicy(fields, rk.specs, policy, (k, v) => improves(k, have[k] ?? "", v));
      if (part.blank) c.parsed = { sheet: SHEET, rowNo: row.rowNo, groupS1Id: groupS1Id!, fields: part.blank.fields, specs: part.blank.specs };
      if (part.over) c.parsedOver = { sheet: SHEET, rowNo: row.rowNo, groupS1Id: groupS1Id!, fields: part.over.fields, specs: part.over.specs };
      // Η web ομάδα μπαίνει σε ΕΝΑ από τα δύο περάσματα (αλλιώς θα φαινόταν δύο φορές)· χωρίς άλλα πεδία, πέρασμα μόνο γι' αυτήν
      if (assignWebGroup) {
        if (c.parsed) c.parsed.assignWebGroup = true;
        else if (c.parsedOver) c.parsedOver.assignWebGroup = true;
        else c.parsed = { sheet: SHEET, rowNo: row.rowNo, groupS1Id: groupS1Id!, fields: { mtrl: String(it.mtrl) }, specs: {}, assignWebGroup: true };
      }
      // Κάθε υπάρχον είδος περνά από τη μηχανή του template και χωρίς αλλαγές στο αρχείο: εκεί ελέγχεται τι λείπει για το eshop (πεδία MTRL, πίνακες SoftOne)
      if (!c.parsed) c.parsed = { sheet: SHEET, rowNo: row.rowNo, groupS1Id: groupS1Id!, fields: { mtrl: String(it.mtrl) }, specs: {} };
      if (mediaCount(row)) c.media = { sheet: SHEET, rowNo: row.rowNo, groupS1Id, ids: { mtrl: String(it.mtrl) }, image: row.media.image, banner: row.media.banner, video: row.media.video };
      // διαθεσιμότητα του προμηθευτή: μόνο στο κατάστημα (συνθήκη στους κανόνες διαθεσιμότητας), ποτέ στο SoftOne
      if (row.supplierAvail !== undefined) {
        const cur = productOf.get(String(it.mtrl))?.supplierAvail ?? null;
        if ((row.supplierAvail ?? null) !== cur) {
          c.supplierAvail = row.supplierAvail ?? null;
          (plan.shop ??= []).push({ label: "Διαθεσιμότητα προμηθευτή", from: cur ? AVAIL_LABEL[cur] ?? cur : "—", to: c.supplierAvail ? AVAIL_LABEL[c.supplierAvail] ?? c.supplierAvail : "—" });
        }
      }
      // «Μόνο στο site»: Spec στη βάση μας (source "import"), ποτέ στο SoftOne· χωρίς προϊόν ακόμη → σημείωση
      if (row.siteSpecs && Object.keys(row.siteSpecs).length) {
        const pid = productOf.get(String(it.mtrl))?.id;
        if (!pid) plan.notes = [...(plan.notes ?? []), SITE_SPECS_LATER];
        else {
          const w = siteSpecWrites(specsOfProduct.get(pid) ?? [], row.siteSpecs);
          if (w.create.length || w.update.length) c.siteSpecs = { ...w, productId: pid };
          if (w.skipped.length) plan.notes = [...(plan.notes ?? []), ...w.skipped.map(siteSkipNote)];
          for (const x of w.create) (plan.shop ??= []).push({ label: `${x.key} (μόνο στο site)`, from: "—", to: x.value });
          for (const x of w.update) (plan.shop ??= []).push({ label: `${x.key} (μόνο στο site)`, from: x.from, to: x.value });
        }
      }
      // κλειστή εγγραφή «Εξαίρεσης Web»: καμία αλλαγή της δεν σχεδιάζεται (όχι «σε αναμονή»)
      const wantFlag = webFlagWriteEnabled() ? wantedWebExcluded(it.webExcluded ?? null, opts.webExcluded?.file ?? "keep", opts.webExcluded?.rows?.[row.rowNo]) : null;
      if (wantFlag != null) plan.webFlag = { from: !!it.webExcluded, to: wantFlag };
      if (policy.price !== "off") {
        const p = productOf.get(String(it.mtrl));
        const pr = priceOf(row, row.brandId ?? p?.brandId ?? null, row.categoryId ?? p?.categoryId ?? null, (it.vatS1Id != null ? vatOf.get(String(it.vatS1Id)) : undefined) ?? 24);
        // κενή τιμή → μπαίνει· υπάρχουσα → διορθώνεται μόνο προς τα πάνω (ή όποτε διαφέρει, με «Αντικατάσταση»)
        if (pr.price && priceApplies(policy.price, it.eshopPrice, pr.price.price)) {
          plan.price = it.eshopPrice != null && it.eshopPrice > 0 ? { ...pr.price, was: it.eshopPrice } : pr.price;
          if (pr.warning) plan.warnings.push(pr.warning);
        } else if (!pr.price && pr.warning && !(it.eshopPrice != null && it.eshopPrice > 0)) plan.warnings.push(pr.warning);
        // «Αρχική Τιμή Web»: κενή → μπαίνει· υπάρχουσα → μόνο με «Αντικατάσταση» (ποτέ σιωπηλά, είναι η διαγραμμένη τιμή των προσφορών)
        const ip = parseMoney(row.initialPrice ?? "");
        if (row.initialPrice?.trim() && ip == null) plan.warnings.push(`Η αρχική τιμή web «${row.initialPrice.trim()}» δεν είναι ποσό.`);
        if (ip != null && ip > 0) {
          const was = initialNow.get(String(it.mtrl));
          if (!(was != null && was > 0)) plan.initialPrice = { price: ip };
          else if (policy.price === "overwrite" && Math.abs(was - ip) >= 0.005) plan.initialPrice = { price: ip, was };
        }
      }
    } else {
      for (const k of Object.keys(row.fields) as FieldKey[]) { const v = t(row.fields[k]); if (v && k !== "mtrl") plan.changes.push({ label: LABEL[k], from: "—", to: short(v) }); }
      for (const [label, v] of Object.entries(rk.specs)) plan.changes.push({ label, from: "—", to: short(v) });
      plan.media = mediaCount(row);
      plan.card = { brand: (row.brandId && brandName.get(row.brandId)) || "", images: row.media.image.slice(0, 12), category: (row.categoryId && catName.get(row.categoryId)) || null };
      const pr = priceOf(row, row.brandId, row.categoryId, vatOfGroup(groupS1Id));
      if (pr.price) plan.price = pr.price;
      if (pr.warning) plan.warnings.push(pr.warning);
    }
    return c;
  });

  // ---- Icecat / EPREL: μόνο κενά της ομάδας (αρχείο και τρέχουσες τιμές έχουν προτεραιότητα)· ό,τι βρήκε η προεπισκόπηση ξαναχρησιμοποιείται ----
  if (eo.icecat || eo.eprel) {
    const todo = ctx.filter((c) => !c.plan.problem && !c.obsolete && c.groupS1Id != null && groups.has(c.groupS1Id));
    const reuse = (c: Ctx) => { const e = enrich?.done?.[c.row.rowNo]; return e && !e.later && e.groupS1Id === c.groupS1Id ? e : undefined; };
    const input = todo.filter((c) => !reuse(c)).map((c): EnrichRow => {
      const it = c.mtrl != null ? itemOf.get(c.mtrl) : undefined, pid = c.mtrl != null ? productOf.get(String(c.mtrl))?.id ?? null : null;
      return {
        key: keyOf(c.row.rowNo), ean: normEan(t(c.row.fields.barcode)) ?? it?.barcode ?? null, code: it?.code ?? (t(c.row.fields.code) || t(c.row.fields.factoryCode)),
        model: t(c.row.fields.factoryCode) || it?.factoryCode || null, brand: enrichIdsOf(c.row, c.plan.card?.brand).brand, brandRaw: c.row.brandRaw, title: c.plan.title, groupS1Id: c.groupS1Id, productId: pid,
        hasImages: c.row.media.image.length > 0 || (!!pid && mainImage.has(pid)),
        // ό,τι φέραμε για την κατηγορία (σε αυτή ή στην προηγούμενη εκτέλεση) δεν ξαναζητείται
        icecat: icecatPre.get(c.row.rowNo) ?? enrich?.done?.[c.row.rowNo]?.icecatHit,
      };
    });
    const base = (enrich?.applyBudgetMs ?? ENRICH_PREVIEW_BUDGET_MS) - icecatSpent;
    // οι αποφάσεις του βήματος «Χαρακτηριστικά» για τις ετικέτες του Icecat (βέβαιες + όσες δέχτηκε ο χρήστης)
    const icecatMap = cells?.icecatMap as Record<number, Record<string, string>> | undefined;
    const fresh = input.length ? await enrichRows(input, eo, undefined, enrich?.applyBudgetMs !== undefined ? { budgetMs: base, cap: Infinity, laterNote: SKIPPED_NOTE, icecatMap } : { budgetMs: base, icecatMap }) : new Map<string, Enriched>();
    for (const c of todo) {
      const e = reuse(c) ?? fresh.get(keyOf(c.row.rowNo));
      if (!e) continue;
      c.enriched = e; c.plan.notes = e.notes;
      const g = groups.get(c.groupS1Id!)!, it = c.mtrl != null ? itemOf.get(c.mtrl) : undefined;
      // υπάρχον με «Χαρακτηριστικά: όχι» στην πολιτική: ούτε από Icecat/EPREL
      if (!(it && policy.content === "off")) {
        const byKey = new Map(parseDescription(it?.longDesc ?? null).specs.map((s) => [plain(s.key), s.value]));
        // ενιαίες τιμές και για το Icecat/EPREL: ΙΔΙΑ συνάρτηση (specWrite) με τις τιμές του αρχείου
        const write = (name: string, v: string) => { const def = g.specs.find((d) => d.name === name)!; return specWrite(name, v, specVals[labelNorm(name)]?.values ?? [], { ...valueMem[g.s1Id]?.[def.code], ...cells?.specValueMap?.[String(g.s1Id)]?.[name] }, def.options.map((o) => o.name)).value; };
        const f = fillFrom(it ? Object.fromEntries(g.specs.map((d) => [d.name, byKey.get(plain(d.name)) ?? ""])) : {}, c.specs, e, g.specs, valueMem[g.s1Id], write);
        c.plan.warnings.push(...f.warnings);
        if (Object.keys(f.add).length) {
          c.added = f.add; c.from = f.from; c.specs = { ...c.specs, ...f.add };
          // υπάρχον: μόνο στο πέρασμα «μόνο κενά» (ποτέ αντικατάσταση)· νέο: φαίνεται στις αλλαγές και μπαίνει στο PendingItem
          if (it) { if (c.parsed) c.parsed.specs = { ...c.parsed.specs, ...f.add }; }
          else for (const [k, v] of Object.entries(f.add)) c.plan.changes.push({ label: k, from: "—", to: short(v), source: f.from[k] });
        }
      }
      // πεδία από ετικέτες Icecat (βάρος, εγγύηση, άξονες): μόνο όπου το αρχείο δεν έχει τιμή· υπάρχον → πέρασμα «μόνο κενά»
      // ανά πεδίο η πολιτική της ομάδας του (βάρος/διαστάσεις = Τεχνικά, εγγύηση = Περιγραφές), όπως το splitByPolicy
      if (e.fields?.length) for (const [k, v] of icecatFieldsInto(e.fields, c.row, c.parsed, !!it, policy)) c.plan.changes.push({ label: LABEL[k], from: "—", to: short(v), source: "icecat" });
      // φωτογραφίες: η enrichRows τις δίνει μόνο όταν ούτε το αρχείο ούτε το προϊόν έχει καμία
      if (e.images.length && !it) { c.images = e.images; c.plan.media += e.images.length; if (c.plan.card && !c.plan.card.images.length) c.plan.card.images = e.images.slice(0, 12); }
      else if (e.images.length && c.mtrl != null) c.media = c.media ? { ...c.media, image: [...c.media.image, ...e.images] } : { sheet: SHEET, rowNo: c.row.rowNo, groupS1Id: c.groupS1Id, ids: { mtrl: String(c.mtrl) }, image: e.images, banner: [], video: [] };
    }
  }

  // Νέα γραμμή που έμεινε χωρίς ομάδα: κρατάμε την απάντηση Icecat της κατηγορίας (η επόμενη εκτέλεση δεν ξαναρωτά)· όσες δεν
  // πρόλαβε το όριο χρόνου δεν έχουν ψήφο Icecat και το λένε
  for (const c of ctx) {
    if (c.enriched || c.groupS1Id != null || c.mtrl != null) continue;
    const h = icecatPre.get(c.row.rowNo);
    if (h) c.enriched = { layers: [], images: [], notes: [], groupS1Id: null, icecatHit: h, ...(h.category ? { icecatCategory: h.category } : {}) };
    else if (icecatLate.has(c.row.rowNo)) {
      const note = enrich?.applyBudgetMs !== undefined ? SKIPPED_NOTE : LATER_NOTE;
      c.enriched = { layers: [], images: [], notes: [note], groupS1Id: null, later: true };
      c.plan.notes = [...(c.plan.notes ?? []), note];
    }
  }

  // ---- barcode που χάλασε από το Excel, μόνο σε νέα: από το Icecat όταν ΑΚΡΙΒΩΣ ένα EAN του ταιριάζει με τα ψηφία που έμειναν.
  // Τα υπάρχοντα κρατούν το barcode του SoftOne. EAN που υπάρχει ήδη σε είδος ή βγαίνει σε 2+ γραμμές δεν μπαίνει (διπλό barcode).
  const lost = ctx.filter((c) => c.mtrl == null && !c.plan.problem && !c.obsolete && c.row.barcodeHint && !t(c.row.fields.barcode));
  if (lost.length && !eo.icecat) for (const c of lost) c.plan.notes = [...(c.plan.notes ?? []), LOST_BARCODE.off];
  else if (lost.length) {
    const cands = lost.map((c) => sciMatches(c.row.barcodeHint!, c.enriched?.icecatEans ?? c.enriched?.icecatHit?.eans ?? icecatPre.get(c.row.rowNo)?.eans ?? []));
    const ones = cands.filter((m) => m.length === 1).flatMap((m) => eanVariants(m[0]));
    const taken = new Set((ones.length ? await inChunks(ones, (p) => db.s1Item.findMany({ where: { missing: false, barcode: { in: p } }, select: { barcode: true } })) : []).map((i) => gtin14(i.barcode)));
    pickLostBarcodes(cands, taken).forEach(({ ean, note }, i) => {
      const c = lost[i];
      if (ean) { c.row.fields.barcode = ean; c.plan.changes.push({ label: LABEL.barcode, from: "—", to: ean, source: "icecat" }); }
      c.plan.notes = [...(c.plan.notes ?? []), note];
    });
  }

  // ---- υπάρχοντα: η μηχανή του template — «μόνο κενά» και, όπου το επέτρεψε ο χρήστης, «αντικατάσταση» ----
  for (const over of [false, true]) {
    const pick = (c: Ctx) => (over ? c.parsedOver : c.parsed);
    const parsed = ctx.filter((c) => pick(c)).map((c) => pick(c)!);
    if (!parsed.length) continue;
    const plan = await planImport({ meta: null, rows: parsed, warnings: [], sheets: [] }, { toSoftone: true, activate: false, onlyBlank: !over, extraItems: extraOf(ctx), eshopGaps: !over, enrich: ENRICH_OFF });
    const byRow = new Map(plan.rows.map((r) => [r.rowNo, r]));
    for (const c of ctx) {
      const r = pick(c) ? byRow.get(c.row.rowNo) : undefined;
      if (!r) continue;
      c.plan.changes = [...c.plan.changes, ...r.changes.map((x) => (over ? { ...x, label: `${x.label} (αντικατάσταση)` } : c.from?.[x.label] ? { ...x, source: c.from[x.label] } : x))]; c.plan.warnings.push(...r.warnings);
      c.plan.warnings.push(...(r.eshopFill ?? []).filter((t) => t.note).map((t) => `${t.label}: ${t.note}`));
      if (r.action === "error") { c.plan.problem = r.errors.join(" ") || "Σφάλμα στη γραμμή."; c.plan.keys = rowKeys(c.row); c.parsed = undefined; c.parsedOver = undefined; c.media = undefined; c.plan.price = undefined; }
    }
  }
  const media = ctx.filter((c) => c.media).map((c) => c.media!);
  if (media.length) {
    const mp = await planMedia(media, [], null, false);
    const byRow = new Map(mp.rows.map((r) => [r.rowNo, r]));
    for (const c of ctx) {
      const r = c.media ? byRow.get(c.row.rowNo) : undefined;
      if (!r) continue;
      c.plan.warnings.push(...r.warnings);
      if (r.action === "error" && c.plan.changes.some((x) => x.label.startsWith(WEB_GROUP_LABEL))) {
        // γίνεται προϊόν μόλις γραφτεί η web κατηγορία — οι φωτογραφίες περνούν αμέσως μετά, στην ίδια εφαρμογή
        c.mediaLater = c.media; c.media = undefined; c.plan.media = mediaCount(c.row);
        c.plan.warnings.push("Οι φωτογραφίες περνούν μόλις γραφτεί η web κατηγορία (το είδος γίνεται τότε προϊόν του καταστήματος).");
      } else if (r.action === "error") { c.plan.warnings.push("Το είδος δεν έχει ακόμη προϊόν στο κατάστημα — τα πολυμέσα παραλείπονται."); c.media = undefined; }
      else { c.plan.media = r.changes.length; if (!r.changes.length) c.media = undefined; }
    }
  }
  // Τιμή με κλειστή εγγραφή τιμής web: φαίνεται με σημείωση, αλλά δεν μετρά ως αλλαγή (δεν θα γραφτεί)
  for (const c of ctx) if (c.plan.price && !priceOn && !c.plan.problem) c.plan.warnings.unshift(PRICE_OFF_NOTE);
  for (const c of ctx) c.plan.status = rowStatus({ problem: !!c.plan.problem, mtrl: c.mtrl, changes: c.plan.changes.length, price: ((!!c.plan.price || !!c.plan.initialPrice) && priceOn) || (!!c.plan.webFlag && webFlagWriteEnabled()), photos: c.plan.media, writeOn, shop: c.plan.shop?.length ?? 0, obsolete: c.obsolete });
  return ctx;
}

const enrichedOf = (ctx: Ctx[]): Record<number, Enriched> => Object.fromEntries(ctx.filter((c) => c.enriched).map((c) => [c.row.rowNo, c.enriched!]));

const countStatus = (rows: ForeignPlanRow[]) => {
  const counts: Record<RowStatus, number> = { update: 0, unchanged: 0, new: 0, waiting: 0, problem: 0 };
  for (const r of rows) counts[r.status]++;
  return counts;
};

/** Ονόματα των μαρκών της αντιστοίχισης — μόνο όταν κάποιο σύνθετο πεδίο έχει κομμάτι «Μάρκα». */
async function brandNamesFor(config: MappingConfig, force = false): Promise<((id: string) => string | undefined) | undefined> {
  if (!force && !config.compose?.some((f) => f.parts.some((p) => p.kind === "brand"))) return undefined;
  const ids = [...new Set([...Object.values(config.brandMap), config.sheetBrandId].filter((x): x is string => !!x))];
  const names = new Map((await db.brand.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } })).map((b) => [b.id, b.name]));
  return (id) => names.get(id);
}

const hasSpecCell = (c: MappingConfig) => !!c.specsFromDesc || Object.values(c.columns).some((t) => t.kind === "specCell");
/** Κατηγορία → ομάδα χαρακτηριστικών, για τις κατηγορίες που μπορεί να βγουν από την αντιστοίχιση — μόνο όταν υπάρχει στήλη `specCell`. */
async function groupOfFor(config: MappingConfig): Promise<((categoryId: string) => number | null) | undefined> {
  if (!hasSpecCell(config)) return undefined;
  const ids = [...new Set([config.sheetCategoryId, ...Object.values(config.categoryMap), ...Object.values(config.rowCats ?? {}), ...Object.keys(config.catSpecs ?? {})].filter((x): x is string => !!x))];
  const cats = await db.category.findMany({ where: { id: { in: ids } }, select: { id: true, erpCode: true } });
  const m = new Map(await Promise.all(cats.map(async (c) => [c.id, await groupIdOf(c)] as const)));
  return (id) => m.get(id) ?? null;
}

/** Στόχος της ομάδας: + οι δικές μας τιμές (έως 40 + πόσες διαφορετικές) και `auto` όταν τον γεμίζει το σύστημα χωρίς ετικέτα. */
/** `existing`/`distinct`: οι δικές μας τιμές του κλειδιού σε όλες τις ομάδες · `options`: επιλογές του SoftOne · `memory`: μνήμη τιμών (valueNorm → τιμή) */
/** `hints`: valueNorm → η ίδια απόφαση τιμής σε ΑΛΛΗ ομάδα με χαρακτηριστικό ίδιου ονόματος (`group`) ή από τον έλεγχο νοήματος (`why`) — πρόταση, ποτέ αυτόματα */
export type SpecCellDef = TargetDef & { existing?: SpecValues["values"]; distinct?: number; auto?: string; options?: string[]; memory?: Record<string, string>; hints?: Record<string, { to: string; group?: string; why?: string }> };
export type SpecCellGroup = { groupS1Id: number; group: string; /** γραμμές του αρχείου στην ομάδα */ items: number; labels: (LabelStat & Omit<LabelMatch, "how"> & Decided)[]; defs: SpecCellDef[] };
/** «Εταιρία» / «Εύρος τιμής»: στο eshop είναι τα φίλτρα μάρκας και τιμής (lib/softone/project.ts), από τη μάρκα και την τιμή του είδους. */
const autoSource = autoSpecSource;
/**
 * Οι ετικέτες των κελιών χαρακτηριστικών ανά ομάδα (μέσω της κατηγορίας κάθε γραμμής), με αντιστοίχιση σε χαρακτηριστικά της
 * ομάδας: μνήμη → ίδιο όνομα → ομοιότητα, και τεκμήριο από τις τιμές (έως 30 δείγματα ανά ετικέτα ↔ οι δικές μας τιμές). Μόνο ανάγνωση.
 */
export async function specCellLabelsFor(input: { sheet: string[][]; headerRow: number; config: MappingConfig }): Promise<{ groups: SpecCellGroup[]; /** υπάρχει ο πίνακας της μνήμης τιμών */ valueMemoryOn: boolean; /** … και των ετικετών */ labelMemoryOn: boolean }> {
  const cols = Object.entries(input.config.columns).filter(([, t]) => t.kind === "specCell").map(([i]) => Number(i));
  if (!cols.length) return { groups: [], valueMemoryOn: false, labelMemoryOn: false };
  const groupOf = await groupOfFor(input.config);
  const rest = { ...input.config, columns: Object.fromEntries(Object.entries(input.config.columns).filter(([, t]) => t.kind !== "specCell")) };
  const cells = new Map<number, string[]>(), rowsOf = new Map<number, number>(), texts = new Map<number, { name?: string; descText?: string }[]>();
  for (const row of toRows(input.sheet, input.headerRow, rest, undefined, groupOf)) {
    const g = row.categoryId ? groupOf?.(row.categoryId) : null;
    if (g == null) continue;
    const line = input.sheet[row.rowNo - 1] ?? [];
    const list = cells.get(g) ?? [];
    for (const i of cols) if (line[i]) list.push(String(line[i]));
    cells.set(g, list);
    rowsOf.set(g, (rowsOf.get(g) ?? 0) + 1);
    texts.set(g, [...(texts.get(g) ?? []), { name: row.fields.name, descText: row.fields.descText }]);
  }
  const ids = [...cells.keys()];
  const fed = columnFedFields(input.config, (i) => String(input.sheet[input.headerRow]?.[i] ?? "").trim() || `Στήλη ${i + 1}`);
  const [defs, memory, memOn, valueMem, labelOn, accepted] = await Promise.all([loadGroups(ids), loadLabelMemory(ids), valueMemoryOn(), loadValueMemory(ids), labelMemoryOn(), acceptedByPrefix(labelNorm(NAME_WORD))]);
  // «Λέξη του ονόματος: X» που δέχτηκε ο χρήστης σε ΑΛΛΗ ομάδα, ανά όνομα χαρακτηριστικού
  const elsewhereOf = (id: number) => { const m = new Map<string, number>(); for (const a of accepted) if (a.groupS1Id !== id) m.set(labelNorm(a.specName), (m.get(labelNorm(a.specName)) ?? 0) + 1); return m; };
  const values = await specValuesByKey([...defs.values()].flatMap((g) => g.specs.map((x) => x.name)));
  const cross = memOn ? await crossValueMemory([...defs.values()].map((g) => ({ groupS1Id: g.s1Id, specs: g.specs }))) : new Map<string, Map<string, { to: string; group: string; groupS1Id: number }>>();
  const groups = ids.flatMap((id) => {
      const g = defs.get(id);
      if (!g) return [];
      const specs: SpecCellDef[] = g.specs.map((x) => {
        const v = values[labelNorm(x.name)], a = autoSource(x.name), mem = valueMem[id]?.[x.code];
        // ίδια απόφαση τιμής σε άλλη ομάδα: μόνο προς τιμή που υπάρχει εδώ (δική μας ή επιλογή) και δεν την καλύπτει η μνήμη της ομάδας
        const ok = new Set([...(v?.values ?? []).map((e) => e.value), ...x.options.map((o) => o.name)]);
        const hints = Object.fromEntries([...(cross.get(labelNorm(x.name))?.entries() ?? [])].filter(([norm, h]) => h.groupS1Id !== id && ok.has(h.to) && !mem?.[norm]).map(([norm, h]) => [norm, { to: h.to, group: h.group }]));
        return { key: x.name, name: x.name, ...(v ? { existing: v.values, distinct: v.distinct } : {}), ...(a ? { auto: a } : {}), ...(x.options.length ? { options: x.options.map((o) => o.name) } : {}), ...(mem && Object.keys(mem).length ? { memory: mem } : {}), ...(Object.keys(hints).length ? { hints } : {}) };
      });
      // + ετικέτες που γίνονται πεδία (εγγύηση, βάρος, διαστάσεις) ή αγνοούνται (μάρκα) — όσες δεν είναι ήδη χαρακτηριστικό της ομάδας·
      // πεδίο που γεμίζει στήλη: «αυτόματα · από τη στήλη «X»» (η στήλη μετρά πρώτη, η ετικέτα μόνο στα κενά)
      const td: SpecCellDef[] = [...specs, ...fieldLabelDefs(specs).map((d) => (fed[d.key] ? { ...d, auto: `από τη στήλη «${fed[d.key]}»` } : d))];
      const stats = collectLabels(cells.get(id)!, 30);
      const matches = matchLabels(stats, td, memory[id] ?? {});
      const decided = decideMatches(stats.map((st, i) => ({ ...st, key: matches[i].key, how: matches[i].how })), specs.map((d) => ({ key: d.key, name: d.name, existing: d.existing ?? [] })));
      // έλεγχος νοήματος για ό,τι έμεινε χωρίς πρόταση· οι υποδείξεις τιμών του μπαίνουν στα hints του στόχου (μετά τη μνήμη)
      const meant = meaningSuggestions(moreSuggestions(stats.map((st, i) => ({ ...st, ...matches[i], ...decided[i] })), td), td);
      const defsOut = td.map((d) => (meant.hints[d.key] ? { ...d, hints: { ...Object.fromEntries(Object.entries(meant.hints[d.key]).filter(([k]) => !d.memory?.[k])), ...d.hints } } : d));
      // λέξεις του ονόματος / της περιγραφής που είναι δικές μας τιμές, για στόχους που δεν πήρε καμία ετικέτα
      const words = nameWordSuggestions(texts.get(id) ?? [], td, new Set(meant.labels.flatMap((l) => (l.key ? [l.key] : []))), memory[id] ?? {}, elsewhereOf(id));
      return [{ groupS1Id: id, group: g.name, items: rowsOf.get(id) ?? 0, defs: defsOut, labels: [...meant.labels, ...words] }];
  });
  return { groups: await withLabelRag(groups), valueMemoryOn: memOn, labelMemoryOn: labelOn };
}

/** Ετικέτες χωρίς καμία πρόταση → η πιο παρόμοια προηγούμενη απόφαση (RAG), ως πρόταση «rag» που θέλει «Δέξου». Αποτυχία AI = όπως ήταν. */
async function withLabelRag(groups: SpecCellGroup[]): Promise<SpecCellGroup[]> {
  // και όσες πρότεινε ο έλεγχος νοήματος: προηγούμενη απόφαση του χρήστη μετρά περισσότερο από κανόνα
  const items = groups.flatMap((g) => g.labels.filter((l) => ((!l.key && l.how === "none") || l.how === "meaning") && !isNameLabel(labelNorm(l.label))).map((l) => ({
    id: `${g.groupS1Id}|${l.label}`, groupId: g.groupS1Id, label: l.label, samples: l.samples, targets: g.defs.map((d) => ({ key: d.key, name: d.name })),
  })));
  const hints = await similarLabels(items).catch((e) => { console.error("[import-label]", e); return new Map<string, LabelHint & { key: string }>(); });
  if (!hints.size) return groups;
  const when = (iso: string) => (iso ? new Date(iso).toLocaleDateString("el-GR", { timeZone: "Europe/Athens" }) : "");
  return groups.map((g) => ({ ...g, labels: g.labels.map((l) => {
    const h = hints.get(`${g.groupS1Id}|${l.label}`);
    if (!h) return l;
    const from = [h.group && h.groupId !== g.groupS1Id ? `ομάδα «${h.group}»` : "", h.file ? `αρχείο «${h.file}»` : "", when(h.at)].filter(Boolean).join(", ");
    const reason = `Παρόμοια απόφασή σου: «${h.label}» → «${h.key === "ignore" ? "Αγνόηση" : h.targetName}»${from ? ` (${from})` : ""} · ομοιότητα ${Math.round(h.score * 100)}%${h.more ? ` · και ${h.more} ακόμη ίδιες` : ""}`;
    return { ...l, key: h.key, how: "rag" as const, sure: false, evidence: { score: h.score, reason } };
  }) }));
}

/**
 * Μνήμη τιμών ΟΛΩΝ των ομάδων ανά όνομα χαρακτηριστικού (labelNorm) → valueNorm → απόφαση: για πρόταση σε άλλη ομάδα με χαρακτηριστικό
 * ίδιου ονόματος. Ο κωδικός χαρακτηριστικού είναι ανά ομάδα στο SoftOne, γι' αυτό η σύνδεση γίνεται με το όνομα.
 */
async function crossValueMemory(current: { groupS1Id: number; specs: { name: string }[] }[]): Promise<Map<string, Map<string, { to: string; group: string; groupS1Id: number }>>> {
  const out = new Map<string, Map<string, { to: string; group: string; groupS1Id: number }>>();
  const names = [...new Set(current.flatMap((g) => g.specs.map((x) => x.name)))];
  if (!names.length) return out;
  const defs = await db.s1SpecDef.findMany({ where: { name: { in: names }, missing: false }, select: { groupS1Id: true, code: true, name: true } });
  if (!defs.length) return out;
  const nameOf = new Map(defs.map((d) => [`${d.groupS1Id}|${d.code}`, d.name]));
  const rows = await db.specValueAlias.findMany({ where: { groupS1Id: { in: [...new Set(defs.map((d) => d.groupS1Id))] }, specCode: { in: [...new Set(defs.map((d) => d.code))] } }, select: { groupS1Id: true, specCode: true, value: true, option: true }, take: 20000 });
  const groupNames = new Map((await db.s1SpecGroup.findMany({ where: { s1Id: { in: [...new Set(rows.map((r) => r.groupS1Id))] } }, select: { s1Id: true, name: true } })).map((g) => [g.s1Id, g.name]));
  for (const r of rows) {
    const n = nameOf.get(`${r.groupS1Id}|${r.specCode}`);
    if (!n) continue;
    const m = out.get(labelNorm(n)) ?? new Map();
    if (!m.has(r.value)) m.set(r.value, { to: r.option, group: groupNames.get(r.groupS1Id) ?? "", groupS1Id: r.groupS1Id });
    out.set(labelNorm(n), m);
  }
  return out;
}

/** Αναζήτηση Icecat / EPREL στο βήμα «Χαρακτηριστικά»: ανά πηγή πόσα ψάχτηκαν, βρέθηκαν, δεν βρέθηκαν, δεν πρόλαβαν. */
export type EnrichFound = {
  /** είδη των ομάδων (όλο το φύλλο) · όσα ψάχτηκαν (δείγμα έως ENRICH_ROW_CAP) */ total: number; asked: number;
  icecat?: { asked: number; found: number; none: number; failed: number; late: number };
  /** `noKey`: λείπει το EPREL_API_KEY — δεν ψάχτηκε τίποτα */
  eprel?: { asked: number; matched: number; none: number; ambiguous: number; failed: number; late: number; noKey?: true };
  /** ανά ομάδα: οι ετικέτες του Icecat με πρόταση (όπως του κελιού) · η κλάση του EPREL στο κύριο χαρακτηριστικό ενεργειακής κλάσης */
  groups: { groupS1Id: number; searched: number; found: number; labels: SpecCellGroup["labels"]; eprel?: { target: string; searched: number; matched: number; samples: string[] } }[];
};
/**
 * «Ψάξε τώρα» στο βήμα «Χαρακτηριστικά»: Icecat (EAN, αλλιώς μάρκα + κωδικός κατασκευαστή) και EPREL για δείγμα έως ENRICH_ROW_CAP
 * ειδών των ομάδων (εναλλάξ ανά ομάδα), μέσα στο όριο της προεπισκόπησης. Οι ετικέτες του Icecat αντιστοιχίζονται με ΤΟΝ ΙΔΙΟ τρόπο
 * με του κελιού (μνήμη → όνομα → τεκμήριο τιμών). Μόνο ανάγνωση: ούτε SoftOne ούτε βάση (χωρίς cache προϊόντων — δεν ταιριάζουμε εδώ με το SoftOne).
 */
export async function enrichFoundFor(input: { sheet: string[][]; headerRow: number; config: MappingConfig; enrich: EnrichOpts }): Promise<EnrichFound> {
  const groupOf = await groupOfFor(input.config), names = await brandNamesFor(input.config, true);
  const rest = { ...input.config, columns: Object.fromEntries(Object.entries(input.config.columns).filter(([, t]) => t.kind !== "specCell")) };
  const t = (s?: string) => (s ?? "").trim();
  const all: EnrichRow[] = toRows(input.sheet, input.headerRow, rest, names, groupOf).flatMap((r) => {
    const g = r.categoryId ? groupOf?.(r.categoryId) : null;
    return g == null ? [] : [{ key: String(r.rowNo), ean: normEan(t(r.fields.barcode)), ...enrichIdsOf(r, r.brandId && names?.(r.brandId)), brandRaw: r.brandRaw, title: t(r.fields.name), groupS1Id: g }];
  });
  const rows = sampleByGroup(all, ENRICH_ROW_CAP), ids = [...new Set(rows.map((r) => r.groupS1Id!))];
  const groups = await loadGroups(ids);
  const eprelRows = rows.filter((r) => eprelGroupsFor(groups.get(r.groupS1Id!)?.name ?? ""));
  const [ice, epr] = await Promise.all([
    input.enrich.icecat ? prefetchIcecatRows(rows, { budgetMs: ENRICH_PREVIEW_BUDGET_MS, cap: Infinity }) : null,
    input.enrich.eprel && eprelRows.length && hasEprelKey() ? enrichRows(eprelRows, { icecat: false, eprel: true }, undefined, { budgetMs: ENRICH_PREVIEW_BUDGET_MS, cap: Infinity }) : null,
  ]);
  const [memory, values]: [Record<number, Record<string, string>>, Record<string, SpecValues>] = ice ? await Promise.all([loadLabelMemory(ids), specValuesByKey([...groups.values()].flatMap((g) => g.specs.map((x) => x.name)))]) : [{}, {}];
  const hits = [...(ice?.hits.values() ?? [])], eps = [...(epr?.values() ?? [])];
  const eprelNote = (e: Enriched, p: string) => e.notes.some((n) => n.startsWith(`EPREL: ${p}`)), eprelMatched = (e: Enriched) => eprelNote(e, "βρέθηκε");
  return {
    total: all.length, asked: rows.length,
    ...(ice ? { icecat: { asked: rows.length, found: hits.filter((h) => h.status === "found").length, none: hits.filter((h) => h.status === "none").length, failed: hits.filter((h) => h.status === "failed").length, late: ice.late.length } } : {}),
    ...(input.enrich.eprel && eprelRows.length && !hasEprelKey() ? { eprel: { asked: eprelRows.length, matched: 0, none: 0, ambiguous: 0, failed: 0, late: 0, noKey: true as const } }
      : epr ? { eprel: { asked: eprelRows.length, matched: eps.filter(eprelMatched).length, none: eps.filter((e) => eprelNote(e, "δεν βρέθηκε")).length, ambiguous: eps.filter((e) => eprelNote(e, "διφορούμενο")).length, failed: eps.filter((e) => eprelNote(e, "σφάλμα")).length, late: eps.filter((e) => e.later).length } } : {}),
    groups: ids.flatMap((id) => {
      const g = groups.get(id);
      if (!g) return [];
      const mine = rows.filter((r) => r.groupS1Id === id), gh = mine.flatMap((r) => { const h = ice?.hits.get(r.key); return h ? [h] : []; });
      const specs = g.specs.map((x) => ({ key: x.name, name: x.name, existing: values[labelNorm(x.name)]?.values ?? [] }));
      // + τα πεδία του είδους (βάρος, εγγύηση, διαστάσεις): ίδιοι κανόνες με τις ετικέτες του αρχείου
      const defs = [...specs, ...fieldLabelDefs(specs).map((d) => ({ ...d, existing: [] }))];
      const stats = icecatLabels(gh), matches = matchLabels(stats, defs, memory[id] ?? {});
      const decided = decideMatches(stats.map((st, i) => ({ ...st, key: matches[i].key, how: matches[i].how })), defs);
      const ge = mine.flatMap((r) => { const e = epr?.get(r.key); return e ? [e] : []; }), target = primaryEnergyKey(g.specs.map((x) => x.name));
      const classes = ge.flatMap((e) => e.layers.filter((l) => l.source === "eprel").flatMap((l) => Object.values(l.specs)));
      return [{
        groupS1Id: id, searched: mine.length, found: gh.filter((h) => h.status === "found").length, labels: moreSuggestions(stats.map((st, i) => ({ ...st, ...matches[i], ...decided[i] })), defs),
        ...(epr && target && ge.length ? { eprel: { target, searched: ge.length, matched: ge.filter(eprelMatched).length, samples: [...new Set(classes)].slice(0, 5) } } : {}),
      }];
    }),
  };
}

export type PathCategory = Omit<PathScore, "candidates"> & { candidates: (PathScore["candidates"][number] & { label: string })[]; /** παρόμοια προηγούμενη απόφαση (μνήμη RAG) — μόνο πρόταση */ rag?: DecisionHint; /** στήλη → πρώτη μη κενή τιμή ΑΠΟ ΤΑ ΕΙΔΗ ΑΥΤΗΣ ΤΗΣ ΔΙΑΔΡΟΜΗΣ (παράδειγμα ανά κατηγορία, όχι της 1ης γραμμής του φύλλου) */ colEx?: Record<number, string> };
/**
 * Κατηγορία ανά διαδρομή του προμηθευτή (βήμα 2): οι γραμμές του αρχείου ομαδοποιούνται ανά τιμή της στήλης κατηγορίας / της
 * διαδρομής και τα τεκμήρια όλων των γραμμών αθροίζονται (μνήμη, διαδρομή, παρόμοια είδη, αποτύπωμα χαρακτηριστικών, EPREL,
 * λέξεις). Χωρίς αντιστοίχιση με το SoftOne και χωρίς Icecat εδώ (αυτά μετρούν στην προεπισκόπηση). Μόνο ανάγνωση.
 */
export async function pathCategoryCandidates(matrix: string[][], headerRow: number, config: MappingConfig): Promise<{ paths: PathCategory[]; memoryOn: boolean; /** τι αρχείο είναι (ανάλυση AI) — ή γιατί δεν έγινε */ profile?: FileProfile | null; profileOff?: string }> {
  // Η τωρινή αντιστοίχιση τιμών δεν μετρά: θέλουμε τεκμήρια για ΚΑΘΕ διαδρομή, και για όσες έχουν ήδη επιλογή
  const names = await brandNamesFor(config, true);
  const rows = toRows(matrix, headerRow, { ...config, categoryMap: {}, sheetCategoryId: null, rowCats: undefined, excludeCats: undefined }, names).filter((r) => r.categoryRaw);
  if (!rows.length) return { paths: [], memoryOn: await categoryMemoryOn() };
  const got: { ctx?: CatContext } = {};
  const [picks, opts, memoryOn] = await Promise.all([cascadeCategories(rows, (id) => names?.(id), {}, got), categoryOptions(), categoryMemoryOn()]);
  const label = new Map(opts.map((o) => [o.id, o.path]));
  let scored = folderFallback(scorePaths(rows.map((r) => ({ path: r.categoryRaw!, name: (r.fields.name || r.fields.code || r.fields.factoryCode || "").trim(), candidates: picks.get(r.rowNo)?.scored ?? [], labels: cellLabels(r) })), 5, got.ctx), opts);
  // ανάλυση όλου του αρχείου (AI, μία κλήση): τομέας + πρόταση ανά διαδρομή — κόβει τις αδύναμες προτάσεις εκτός τομέα
  const ai = await profileFilePaths(scored.filter((p) => !p.memory).map((p) => ({ key: p.key, path: p.path, rows: p.rows, names: p.names }))).catch((e) => { console.error("[import-file-profile]", e); return { profile: null, picks: [], off: "Η ανάλυση του αρχείου απέτυχε — οι προτάσεις είναι μόνο από τα τεκμήρια." } as PathAiResult; });
  scored = applyPathAi(scored, ai.profile, ai.picks, (id) => label.get(id));
  // παρόμοιες προηγούμενες αποφάσεις (όλων των προμηθευτών) για ό,τι δεν ήρθε από τη μνήμη· αποτυχία AI = απλώς χωρίς προτάσεις
  const rag = await similarDecisions(scored.filter((p) => !p.memory).map((p) => ({ key: p.key, path: p.path, names: p.names }))).catch((e) => { console.error("[import-decision]", e); return new Map<string, DecisionHint>(); });
  // παράδειγμα ανά στήλη από τα είδη κάθε διαδρομής (έως 80 χαρακτήρες)
  const exByRaw = new Map<string, Record<number, string>>();
  for (const r of rows) {
    const ex = exByRaw.get(r.categoryRaw!) ?? {}, line = matrix[r.rowNo - 1] ?? [];
    line.forEach((v, i) => { const t = String(v ?? "").trim(); if (t && ex[i] == null) ex[i] = t.length > 80 ? `${t.slice(0, 79)}…` : t; });
    exByRaw.set(r.categoryRaw!, ex);
  }
  const colExOf = (raws: string[]) => Object.assign({}, ...raws.map((x) => exByRaw.get(x) ?? {}).reverse()) as Record<number, string>;
  return { paths: scored.map((p) => ({ ...p, candidates: p.candidates.filter((c) => label.has(c.categoryId)).map((c) => ({ ...c, label: label.get(c.categoryId)! })), ...(rag.get(p.key) ? { rag: withLabel(rag.get(p.key)!, label) } : {}), colEx: colExOf(p.raws) })), memoryOn, profile: ai.profile, ...(ai.off ? { profileOff: ai.off } : {}) };
}
/** Η κατηγορία της πρότασης με την πλήρη διαδρομή μας· κατηγορία που δεν υπάρχει πια → καμία πρόταση κατηγορίας. */
const withLabel = (h: DecisionHint, label: Map<string, string>): DecisionHint => (h.decision === "category" ? { ...h, label: h.categoryId ? label.get(h.categoryId) ?? null : null } : h);

/** Η επιλογή του χρήστη ανά διαδρομή → μνήμη κατηγοριών (μόνο όσες διάλεξε/επιβεβαίωσε· όχι «χωρίς κατηγορία»). false = η μνήμη δεν είναι ενεργή. */
export async function rememberPathCategories(map: Record<string, string>): Promise<boolean> {
  const ids = [...new Set(Object.values(map))];
  const valid = new Set((await db.category.findMany({ where: { id: { in: ids } }, select: { id: true } })).map((c) => c.id));
  return rememberCategories(Object.fromEntries(Object.entries(map).filter(([k, id]) => k.trim() && valid.has(id))));
}

/** Θυμάται τις επιλογές του χρήστη ανά ομάδα (μνήμη για επόμενα αρχεία). Δεν αγγίζει προϊόντα. */
export async function saveSpecCellMemory(map: Record<string, Record<string, string>>): Promise<boolean> {
  let on = true;
  for (const [g, m] of Object.entries(map)) on = (await rememberLabels(Number(g), Object.fromEntries(Object.entries(m).filter(([, v]) => v !== "desc" && v !== "site")))) && on; // «desc» / «site» ισχύουν μόνο για αυτό το αρχείο
  return on;
}

/** Θυμάται τις αποφάσεις του πίνακα «Τιμές» (ομάδα → χαρακτηριστικό → valueNorm → δική μας τιμή) για όλους τους προμηθευτές. false = η μνήμη δεν είναι ενεργή. */
export async function saveSpecValueMemory(map: SpecValueMap): Promise<boolean> {
  const groups = await loadGroups(Object.keys(map).map(Number));
  let on = true;
  for (const [g, specs] of Object.entries(map)) for (const [name, vals] of Object.entries(specs)) {
    const def = groups.get(Number(g))?.specs.find((d) => d.name === name);
    // «Αγνόηση» ισχύει μόνο γι' αυτό το αρχείο: δεν περνά στη μνήμη των άλλων προμηθευτών
    const keep = Object.fromEntries(Object.entries(vals).filter(([, v]) => v !== SPEC_VALUE_IGNORE));
    if (def && Object.keys(keep).length) on = (await rememberValues(Number(g), def.code, keep)) && on;
  }
  return on;
}

/** Σχέδιο εισαγωγής: κατάσταση ανά γραμμή, χωρίς καμία εγγραφή εκτός από το ImportJob (πρόχειρο). */
export async function planForeign(
  input: { fileName: string; sheet: string[][]; headerRow: number; config: MappingConfig; mappingId?: string | null; opts?: EngineOpts; /** γραμμές δεύτερου αρχείου μόνο με πολυμέσα (`mediaRows`) */ extraMedia?: ForeignRow[] },
  staffId: string | null,
): Promise<{ jobId: string; rows: ForeignPlanRow[]; preview: PreviewRow[]; writeOn: boolean; webExcluded: WebExcludedOpts; mediaMatch?: { matched: number; total: number } }> {
  const foreign = toRows(input.sheet, input.headerRow, input.config, await brandNamesFor(input.config), await groupOfFor(input.config));
  // Πριν από το σχέδιο: έτσι οι φωτογραφίες του δεύτερου αρχείου αποθηκεύονται με τις γραμμές και ακολουθούν ό,τι και οι δικές τους
  const mediaMatch = input.extraMedia ? mergeMedia(foreign, input.extraMedia) : undefined;
  // Σελίδα προϊόντος αντί για φωτογραφία → οι φωτογραφίες της. Εδώ και μόνο εδώ: αποθηκεύονται με τις γραμμές, άρα η εκτέλεση περνά ό,τι είδε ο χρήστης
  await pagesToImages(foreign);
  const writeOn = await itemWriteEnabled(), priceOn = webPriceWriteEnabled();
  const ctx = await compute(foreign, writeOn, priceOn, undefined, input.opts, undefined, input.config);
  const rows = ctx.map((c) => c.plan);
  const stored: Stored = { foreign, plan: rows, headerRow: input.headerRow, config: input.config, writeOn, priceOn, ...(input.opts ? { opts: input.opts } : {}), enriched: enrichedOf(ctx) };
  const job = await db.importJob.create({ data: { fileName: input.fileName, mappingId: input.mappingId ?? null, rows: stored as object, counts: countStatus(rows), status: "draft", createdById: staffId }, select: { id: true } });
  return { jobId: job.id, rows, preview: toPreview(rows, { priceOn, flagOn: webFlagWriteEnabled() }), writeOn, webExcluded: input.opts?.webExcluded ?? { file: "keep" }, ...(mediaMatch ? { mediaMatch } : {}) };
}

/**
 * Ο έλεγχος χωρίς καμία εγγραφή (ούτε ImportJob): τι υπάρχει ήδη στο SoftOne, με ποιο κλειδί βρέθηκε, τι θα άλλαζε.
 * Για τον «Έλεγχο με SoftOne» των XML προμηθευτών, που τρέχει σε κομμάτια πάνω σε όλο το feed.
 */
export async function previewForeign(input: { sheet: string[][]; headerRow: number; config: MappingConfig; opts?: EngineOpts }): Promise<{ rows: ForeignPlanRow[]; writeOn: boolean; priceOn: boolean }> {
  const foreign = toRows(input.sheet, input.headerRow, input.config, await brandNamesFor(input.config), await groupOfFor(input.config));
  const writeOn = await itemWriteEnabled(), priceOn = webPriceWriteEnabled();
  return { rows: (await compute(foreign, writeOn, priceOn, undefined, input.opts, undefined, input.config)).map((c) => c.plan), writeOn, priceOn };
}

/** Οι γραμμές του σχεδίου → γενικές γραμμές «πριν → μετά» της κοινής προεπισκόπησης. */
export const toPreview = (rows: ForeignPlanRow[], sw: { priceOn: boolean; flagOn: boolean }): PreviewRow[] => rows.map((r) => foreignRowPreview(r, FIELD_LABELS, sw));

/** Οι τελευταίες εισαγωγές (για «Πρόσφατες εισαγωγές» → «Νέα προεπισκόπηση»). */
export async function recentForeignJobs(take = 10): Promise<RecentJob[]> {
  const jobs = await db.importJob.findMany({ orderBy: { createdAt: "desc" }, take, select: { id: true, fileName: true, status: true, counts: true, createdAt: true } });
  return jobs.map((j) => {
    const c = (j.counts ?? {}) as Partial<Record<RowStatus, number>> & { applied?: { done?: number; waiting?: number; pending?: number; errors?: number } };
    const n = (k: RowStatus) => (typeof c[k] === "number" ? c[k]! : 0);
    return { id: j.id, fileName: j.fileName, status: j.status, createdAt: j.createdAt.toISOString(), counts: { update: n("update"), unchanged: n("unchanged"), new: n("new"), waiting: n("waiting"), problem: n("problem") }, applied: c.applied ?? null };
  });
}

/**
 * «Νέα προεπισκόπηση» μιας αποθηκευμένης εισαγωγής: ξαναϋπολογίζει ΟΛΕΣ τις γραμμές της με τον ΤΩΡΙΝΟ διακόπτη και τα
 * τωρινά δεδομένα (π.χ. οι «Σε αναμονή» όταν άνοιξε η εγγραφή στο SoftOne) και ενημερώνει το σχέδιο, τον αποθηκευμένο διακόπτη
 * και τους μετρητές. Το ιστορικό εκτέλεσης (results) μένει. Καμία εγγραφή εκτός από το ImportJob.
 */
export async function replanForeign(jobId: string): Promise<{ jobId: string; fileName: string; rows: ForeignPlanRow[]; preview: PreviewRow[]; writeOn: boolean; /** «Μόνο συμπλήρωση» της αρχικής προεπισκόπησης */ noCreate?: boolean; /** «Εξαίρεση Web» αρχείου και παρακάμψεις ανά γραμμή, όπως αποθηκεύτηκαν */ webExcluded: WebExcludedOpts; /** πόσες γραμμές έχει αφήσει έξω ο χρήστης */ ignored?: number }> {
  const job = await db.importJob.findUnique({ where: { id: jobId } });
  if (!job) throw new UserError("Η εισαγωγή δεν βρέθηκε.");
  const stored = job.rows as unknown as Stored;
  if (!stored || !Array.isArray(stored.foreign) || !Array.isArray(stored.plan)) throw new UserError("Η εισαγωγή δεν έχει αποθηκευμένες γραμμές — ανέβασε ξανά το αρχείο.");
  // Μάρκες/κατηγορίες των γραμμών πρέπει να υπάρχουν ακόμη (αλλιώς θα κατέληγαν σε PendingItem με άκυρο id)
  const brands = [...new Set(stored.foreign.map((r) => r.brandId).filter((x): x is string => !!x))];
  const cats = [...new Set(stored.foreign.map((r) => r.categoryId).filter((x): x is string => !!x))];
  const [nb, nc] = await Promise.all([brands.length ? db.brand.count({ where: { id: { in: brands } } }) : 0, cats.length ? db.category.count({ where: { id: { in: cats } } }) : 0]);
  if (nb !== brands.length || nc !== cats.length) throw new UserError("Κάποια μάρκα ή κατηγορία της εισαγωγής δεν υπάρχει πια — ανέβασε ξανά το αρχείο.");
  const writeOn = await itemWriteEnabled(), priceOn = webPriceWriteEnabled();
  const ctx = await compute(stored.foreign, writeOn, priceOn, undefined, stored.opts, { done: stored.enriched }, stored.config);
  const rows = ctx.map((c) => c.plan);
  const prev = (job.counts ?? {}) as { applied?: unknown };
  await db.importJob.update({ where: { id: jobId }, data: { rows: { ...stored, plan: rows, writeOn, priceOn, enriched: enrichedOf(ctx) } as object, counts: { ...countStatus(rows), ...(prev.applied ? { applied: prev.applied } : {}) } as object } });
  return { jobId, fileName: job.fileName, rows, preview: toPreview(rows, { priceOn, flagOn: webFlagWriteEnabled() }), writeOn, webExcluded: stored.opts?.webExcluded ?? { file: "keep" }, ...(stored.opts?.noCreate ? { noCreate: true } : {}), ...(stored.ignored?.length ? { ignored: stored.ignored.length } : {}) };
}

/**
 * Διόρθωση επί τόπου, από την προεπισκόπηση: τα κλειδιά ΜΙΑΣ γραμμής (κωδικός, barcode, κωδικός κατασκευαστή, MTRL· κενό =
 * αγνοείται) μπαίνουν στην αποθηκευμένη γραμμή και το σχέδιο ξαναϋπολογίζεται. Το αρχείο δεν ξανανεβαίνει, τίποτα δεν γράφεται.
 */
export async function setRowKeys(jobId: string, rowNo: number, patch: Partial<Record<FixKey, string>>): ReturnType<typeof replanForeign> {
  const job = await db.importJob.findUnique({ where: { id: jobId } });
  const stored = job?.rows as unknown as Stored | undefined;
  if (!job || !stored || !Array.isArray(stored.foreign)) throw new UserError("Η εισαγωγή δεν βρέθηκε — ξανακάνε προεπισκόπηση.");
  if (!stored.foreign.some((r) => r.rowNo === rowNo)) throw new UserError("Η γραμμή δεν υπάρχει πια σε αυτή την εισαγωγή.");
  await db.importJob.update({ where: { id: jobId }, data: { rows: { ...stored, foreign: editRowKeys(stored.foreign, rowNo, patch) } as object } });
  return replanForeign(jobId);
}

/**
 * Εκτέλεση των επιλεγμένων γραμμών (το UI στέλνει παρτίδες ~50). Ξαναϋπολογίζονται ΜΟΝΟ αυτές με φρέσκα δεδομένα· αν η
 * αντιστοίχιση άλλαξε από τον έλεγχο (άλλο είδος ή νέο ↔ υπάρχον) η γραμμή δεν εκτελείται. done = υπάρχοντα που
 * ενημερώθηκαν χωρίς σφάλμα· waiting = υπάρχοντα με στοιχεία/τιμή για το SoftOne που περιμένουν να ανοίξει η εγγραφή (οι
 * φωτογραφίες τους έχουν ήδη περάσει)· pending = νέα είδη στην αναμονή έγκρισης (ξανά-εκτέλεση δεν φτιάχνει δεύτερο PendingItem).
 */
/** `seen`: rowNo → `seenSig` της γραμμής που είδε ο χρήστης· όποια βγαίνει τώρα άλλη δεν εκτελείται (`stale`). */
export async function applyForeign(jobId: string, rowNos: number[], staffId: string | null, seen?: Record<string, string>): Promise<{ done: number; waiting: number; pending: number; errors: { rowNo: number; error: string }[]; notes: { rowNo: number; note: string }[]; waitingRows: number[]; stale: number[] }> {
  const startedAt = Date.now();
  const job = await db.importJob.findUnique({ where: { id: jobId } });
  if (!job) throw new UserError("Η εισαγωγή δεν βρέθηκε.");
  const stored = job.rows as unknown as Stored;
  const storedPlan = new Map(stored.plan.map((p) => [p.rowNo, p]));
  const writeOn = await itemWriteEnabled();
  // Η προεπισκόπηση έδειξε «θα γραφτεί στο SoftOne» ή «σε αναμονή»· αν ο διακόπτης άλλαξε από τότε, δεν εκτελείται τίποτα
  if (stored.writeOn !== writeOn) throw new UserError("Ο διακόπτης του SoftOne άλλαξε από την προεπισκόπηση — ξανακάνε προεπισκόπηση.");
  // Το ίδιο για την εγγραφή τιμής web (παλιές εισαγωγές χωρίς priceOn: ισχύει ο τωρινός)
  const priceOn = webPriceWriteEnabled();
  if (stored.priceOn !== undefined && stored.priceOn !== priceOn) throw new UserError("Η εγγραφή τιμής web άλλαξε από την προεπισκόπηση — ξανακάνε προεπισκόπηση.");
  const want = new Set(rowNos);
  // Εισαγωγή από πριν την επιλογή Icecat/EPREL (χωρίς `enriched`): η προεπισκόπηση δεν έδειξε συμπλήρωση — δεν γίνεται ούτε τώρα
  const eopts: EngineOpts | undefined = stored.enriched === undefined ? { ...(stored.opts ?? DEFAULT_OPTS), enrich: ENRICH_OFF } : stored.opts;
  const learned: CatEvidence = {};
  const ctx = await compute(stored.foreign, writeOn, priceOn, { rowNos: want, stored: stored.plan }, eopts, { done: stored.enriched, applyBudgetMs: applyBudget(startedAt) }, stored.config, learned);
  const errors: { rowNo: number; error: string }[] = [];
  for (const n of want) if (!ctx.some((c) => c.row.rowNo === n)) errors.push({ rowNo: n, error: "Η γραμμή δεν υπάρχει στην εισαγωγή." });
  const results: Record<number, string> = { ...(stored.results ?? {}) };
  // Ο χρήστης ενέκρινε ό,τι είδε στον έλεγχο: αν η φρέσκια αντιστοίχιση είναι άλλη, η γραμμή δεν αγγίζεται
  const changed = new Set(ctx.filter((c) => matchChanged(storedPlan.get(c.row.rowNo), c.plan)).map((c) => c.row.rowNo));
  // …και ό,τι είδε στην προεπισκόπηση (ενέργεια + είδος): άλλη ενέργεια τώρα → άρνηση, ποτέ κάτι διαφορετικό σιωπηλά
  const flagOn = webFlagWriteEnabled();
  const stale = new Set(ctx.filter((c) => !changed.has(c.row.rowNo) && seenChanged(seen, String(c.row.rowNo), foreignRowPreview(c.plan, FIELD_LABELS, { priceOn, flagOn }))).map((c) => c.row.rowNo));
  for (const n of stale) changed.add(n);
  const sel = ctx.filter((c) => !changed.has(c.row.rowNo));
  const rowErr = new Map<number, string[]>();
  const fail = (rowNo: number, msg: string) => rowErr.set(rowNo, [...(rowErr.get(rowNo) ?? []), msg]);
  const notes: { rowNo: number; note: string }[] = [];
  // ιστορικό / αναίρεση: όλες οι εγγραφές αυτής της εισαγωγής (και των επόμενων παρτίδων της) στο ίδιο ImportJob
  const run: RunRef = { jobId, staffId, fileName: job.fileName };

  const existing = sel.filter((c) => c.mtrl != null && !c.plan.problem);
  if (writeOn) {
    for (const over of [false, true]) {
      const pick = (c: Ctx) => (over ? c.parsedOver : c.parsed);
      const withChanges = existing.filter((c) => pick(c) && c.plan.changes.length && !rowErr.has(c.row.rowNo));
      if (!withChanges.length) continue;
      const res = await applyImport({ meta: null, rows: withChanges.map((c) => pick(c)!), warnings: [], sheets: [] }, { toSoftone: true, activate: false, onlyBlank: !over, extraItems: extraOf(ctx), eshopGaps: !over, enrich: ENRICH_OFF, run }, withChanges.map((c) => keyOf(c.row.rowNo)));
      for (const r of res) {
        const rowNo = Number(r.key.split("#")[1]);
        if (!r.ok) fail(rowNo, r.message); else for (const w of r.warnings ?? []) notes.push({ rowNo, note: w });
      }
    }
    // Είδη που μόλις πήραν web κατηγορία έγιναν προϊόντα: τώρα περνούν και οι φωτογραφίες τους
    const later = existing.filter((c) => c.mediaLater && !rowErr.has(c.row.rowNo));
    if (later.length) {
      const res = await applyMedia(later.map((c) => c.mediaLater!), later.map((c) => keyOf(c.row.rowNo)), false, staffId);
      for (const r of res) if (!r.ok) notes.push({ rowNo: Number(r.key.split("#")[1]), note: `Φωτογραφίες: ${r.message}` });
      await recordWrites(run, mediaWrites(later, res, (c) => c.mediaLater!));
    }
    // Τιμή μόνο αν τα στοιχεία της γραμμής πέρασαν — όχι μισοεκτελεσμένη γραμμή. Με κλειστή εγγραφή τιμής web: παραλείπεται
    // (η προεπισκόπηση το έδειξε με σημείωση), όχι σφάλμα.
    for (const c of priceOn ? existing.filter((x) => x.plan.price && !rowErr.has(x.row.rowNo)) : []) {
      const w = await writeWebPrice(c.mtrl!, c.plan.price!.price, { mode: stored.opts?.policy.price === "overwrite" ? "any" : "higher" });
      if (w.stored) await recordWrites(run, [{ mtrl: c.mtrl!, field: "webPrice", before: normWrite("webPrice", w.before), after: normWrite("webPrice", c.plan.price!.price) }]);
      if (!w.ok) { fail(c.row.rowNo, `Τιμή web: ${w.error ?? "δεν γράφτηκε."}`); continue; }
      // Όπως στην έγκριση νέων ειδών: το κατάστημα και ο καθρέφτης παίρνουν αμέσως την τιμή
      try { await syncItem(c.mtrl!, "manual"); await projectItem(c.mtrl!); }
      catch (e) { console.error("[foreign-import/price-sync]", c.mtrl, e); notes.push({ rowNo: c.row.rowNo, note: "Η τιμή γράφτηκε στο SoftOne· το κατάστημα θα την πάρει στον επόμενο συγχρονισμό." }); }
    }
    // «Αρχική Τιμή Web» (NUM03, η διαγραμμένη): μετά την τιμή web και μόνο σε γραμμή που πέρασε
    const initialDone = new Map<number, number>();
    for (const c of priceOn ? existing.filter((x) => x.plan.initialPrice && !rowErr.has(x.row.rowNo)) : []) {
      const v = c.plan.initialPrice!.price;
      const w = await writeInitialWebPrice(c.mtrl!, v, { keepIfSet: stored.opts?.policy.price !== "overwrite" });
      if (w.stored) await recordWrites(run, [{ mtrl: c.mtrl!, field: "initialWebPrice", before: normWrite("initialWebPrice", w.before), after: normWrite("initialWebPrice", v) }]);
      if (!w.ok) { fail(c.row.rowNo, `Αρχική τιμή web: ${w.error ?? "δεν γράφτηκε."}`); continue; }
      if (!w.stored) notes.push({ rowNo: c.row.rowNo, note: "Η αρχική τιμή web δεν άλλαξε (το είδος είχε ήδη τιμή)." });
      else initialDone.set(c.mtrl!, v);
    }
    // ο καθρέφτης της διαγραμμένης τιμής (τον διαβάζει η προσφορά «Διαγραμμένες τιμές SoftOne»)· αλλιώς θα περίμενε το πέρασμα των 10′
    if (initialDone.size) {
      try {
        const next = Object.fromEntries(await initialPrices());
        for (const [m, v] of initialDone) next[String(m)] = v;
        if (await saveInitialPrices(next)) await import("@/lib/promo/offers").then((m) => m.recomputeOffers());
      } catch (e) { console.error("[foreign-import/initial-price-sync]", e); }
    }
  }
  // «Εξαίρεση Web» (επιλογή του χρήστη): μόνο για γραμμές που άλλαξαν και πέρασαν· κλειστός διακόπτης → σημείωση, όχι σφάλμα
  if (writeOn) for (const c of existing.filter((x) => x.plan.webFlag && !rowErr.has(x.row.rowNo))) {
    if (!webFlagWriteEnabled()) { notes.push({ rowNo: c.row.rowNo, note: WEB_FLAG_OFF }); continue; }
    const w = await writeWebExcluded(c.mtrl!, c.plan.webFlag!.to);
    if (w.stored) await recordWrites(run, [{ mtrl: c.mtrl!, field: "webExcluded", before: normWrite("webExcluded", w.before), after: normWrite("webExcluded", c.plan.webFlag!.to) }]);
    if (!w.ok) { fail(c.row.rowNo, `Εξαίρεση Web: ${w.error ?? "δεν γράφτηκε."}`); continue; }
    try { await syncItem(c.mtrl!, "manual"); await projectItem(c.mtrl!); }
    catch (e) { console.error("[foreign-import/flag-sync]", c.mtrl, e); notes.push({ rowNo: c.row.rowNo, note: "Η «Εξαίρεση Web» γράφτηκε στο SoftOne· το κατάστημα θα την πάρει στον επόμενο συγχρονισμό." }); }
  }
  // Φωτογραφίες: τρέχουν και με το SoftOne σε αναμονή (μόνο προσθήκη, ποτέ αντικατάσταση)· όχι σε γραμμή που απέτυχε στο SoftOne
  const withMedia = existing.filter((c) => c.media && !rowErr.has(c.row.rowNo));
  if (withMedia.length) {
    const res = await applyMedia(withMedia.map((c) => c.media!), withMedia.map((c) => keyOf(c.row.rowNo)), false, staffId);
    for (const r of res) if (!r.ok) fail(Number(r.key.split("#")[1]), r.message);
    await recordWrites(run, mediaWrites(withMedia, res, (c) => c.media!));
  }
  // EPREL (βρέθηκε στην προεπισκόπηση): ετικέτα και δελτίο στο προϊόν, όπως σε κάθε προϊόν· χωρίς προϊόν ακόμη → μόνο σημείωση
  for (const c of existing.filter((x) => x.enriched?.eprelModel && !rowErr.has(x.row.rowNo))) {
    if (pastDeadline(startedAt)) { notes.push({ rowNo: c.row.rowNo, note: LATE_NOTE }); continue; }
    const pid = (await db.product.findFirst({ where: { erpCode: String(c.mtrl) }, select: { id: true } }))?.id;
    const r = pid ? await matchProductEprel(pid).catch((e: Error) => ({ ok: false as const, error: e.message })) : null;
    if (!pid) notes.push({ rowNo: c.row.rowNo, note: `EPREL: μοντέλο ${c.enriched!.eprelModel} — η ετικέτα θα δεθεί όταν το είδος γίνει προϊόν του καταστήματος.` });
    else if (r && !r.ok) notes.push({ rowNo: c.row.rowNo, note: `EPREL: η ετικέτα δεν δέθηκε — ${r.error}` });
  }

  // Διαθεσιμότητα προμηθευτή → προϊόν του καταστήματος (και με το SoftOne σε αναμονή)· μετά, κανόνες και πληρότητα
  const avail = existing.filter((c) => c.supplierAvail !== undefined && !rowErr.has(c.row.rowNo));
  if (avail.length) {
    const touched: string[] = [];
    for (const c of avail) {
      const ps = await db.product.findMany({ where: { erpCode: String(c.mtrl) }, select: { id: true } });
      if (!ps.length) { notes.push({ rowNo: c.row.rowNo, note: "Η διαθεσιμότητα του προμηθευτή θα περάσει όταν το είδος γίνει προϊόν του καταστήματος." }); continue; }
      await db.product.updateMany({ where: { id: { in: ps.map((p) => p.id) } }, data: { supplierAvail: c.supplierAvail ?? null } });
      touched.push(...ps.map((p) => p.id));
    }
    if (touched.length) {
      const [{ projectAvailability }, { projectPublishReady }] = await Promise.all([import("@/lib/catalog/availability"), import("@/lib/catalog/publish-ready-server")]);
      await projectAvailability(touched); await projectPublishReady(touched);
    }
  }

  // «Μόνο στο site» → Spec του προϊόντος στη βάση μας (source "import"), και με το SoftOne σε αναμονή· ποτέ εγγραφή SoftOne
  for (const c of existing.filter((x) => x.siteSpecs && !rowErr.has(x.row.rowNo))) {
    await applySiteSpecWrites(c.siteSpecs!.productId, c.siteSpecs!);
    const n = c.siteSpecs!.create.length + c.siteSpecs!.update.length;
    if (n) await recordWrites(run, [{ mtrl: c.mtrl!, field: "siteSpecs", before: null, after: String(n) }]);
  }

  // Νέα είδη → PendingItem: μία ανάγνωση για όσα υπάρχουν ήδη και μία εισαγωγή (μοναδικό jobId+rowNo, skipDuplicates).
  // Ίδιος κωδικός / EAN ήδη ανοιχτό στα «Νέα είδη» από άλλη εισαγωγή (π.χ. ξανά το ίδιο αρχείο) → δεν μπαίνει δεύτερο.
  const fresh = sel.filter((c) => c.plan.status === "new");
  let already = new Map<number, string>();
  if (fresh.length) {
    const have = new Set((await db.pendingItem.findMany({ where: { jobId, rowNo: { in: fresh.map((c) => c.row.rowNo) } }, select: { rowNo: true } })).map((p) => p.rowNo));
    const open = await db.pendingItem.findMany({ where: { status: { in: [...OPEN, "creating"] } }, select: { id: true, status: true, media: true, jobId: true, rowNo: true, code: true, fields: true } });
    already = openDuplicates(jobId, fresh.filter((c) => !have.has(c.row.rowNo)).map((c) => ({ rowNo: c.row.rowNo, code: newItemCode(c.row.fields), barcode: c.row.fields.barcode })), open);
    // Το ίδιο είδος περιμένει ήδη δημιουργία (ήρθε πρώτα το αρχείο προϊόντων, τώρα αυτό με τις φωτογραφίες): τα πολυμέσα
    // της γραμμής προστίθενται σε εκείνο, αλλιώς θα χάνονταν μαζί με τη γραμμή που δεν μπαίνει δεύτερη φορά
    // …και τα «μόνο στο site» της γραμμής (η προεπισκόπηση υποσχέθηκε ότι μένουν με το νέο είδος)
    for (const c of fresh.filter((x) => already.has(x.row.rowNo) && (mediaCount(x.row) || Object.keys(x.row.siteSpecs ?? {}).length))) {
      const code = newItemCode(c.row.fields).toLowerCase(), bk = barcodeKey(c.row.fields.barcode);
      const p = open.find((o) => OPEN.includes(o.status) && ((code && o.code.trim().toLowerCase() === code) || (bk && barcodeKey(pendingFields(o.fields).barcode) === bk)));
      if (!p) continue;
      const cur = pendingMedia(p.media), add = c.row.media;
      const media = { image: [...new Set([...cur.image, ...add.image])], banner: [...new Set([...cur.banner, ...add.banner])], video: [...new Set([...cur.video, ...add.video])] };
      const n = media.image.length + media.banner.length + media.video.length - cur.image.length - cur.banner.length - cur.video.length;
      const site = mergePendingSite(p.fields, c.row.siteSpecs ?? {});
      if (n || site.added) await db.pendingItem.update({ where: { id: p.id }, data: { ...(n ? { media } : {}), ...(site.added ? { fields: site.fields } : {}) } });
      if (site.added) p.fields = site.fields; // δεύτερη γραμμή για το ίδιο είδος στο ίδιο αρχείο: ενώνεται πάνω στην πρώτη
      const msgs = [
        ...(mediaCount(c.row) ? [n ? `Προστέθηκαν σε αυτό ${n} ${n === 1 ? "πολυμέσο" : "πολυμέσα"} της γραμμής` : "Τα πολυμέσα της γραμμής τα έχει ήδη"] : []),
        ...(site.added ? [`${mediaCount(c.row) ? "και " : "Προστέθηκαν σε αυτό "}${site.added} ${site.added === 1 ? "χαρακτηριστικό" : "χαρακτηριστικά"} μόνο στο site`] : []),
      ];
      if (msgs.length) already.set(c.row.rowNo, `${already.get(c.row.rowNo)} ${msgs.join(" ")}.`);
    }
    const data = fresh.filter((c) => !have.has(c.row.rowNo) && !already.has(c.row.rowNo)).map((c) => {
      const r = c.row, fields = { ...r.fields };
      const e = fields.barcode ? normEan(fields.barcode) : null;
      if (e) fields.barcode = e;
      return {
        // Χαρακτηριστικά με τις ετικέτες του χρήστη (όχι της ομάδας της προεπισκόπησης): στην έγκριση αντιστοιχίζονται στην ΤΕΛΙΚΗ ομάδα
        // + τα κενά που συμπλήρωσαν Icecat / EPREL (ονόματα της ομάδας — ταιριάζουν και στην τελική) και οι φωτογραφίες του Icecat
        jobId, rowNo: r.rowNo, code: newItemCode(r.fields), fields: pendingFieldsJson(fields, r.siteSpecs ?? {}), specs: { ...r.specs, ...c.added }, media: c.images ? { ...r.media, image: [...r.media.image, ...c.images] } : r.media,
        brandId: r.brandId, specGroupS1Id: c.groupS1Id, webCategoryId: r.categoryId, unitId: r.unitId, markId: r.markId,
        cost: r.cost ? parseMoney(r.cost) : null, rrp: r.rrp ? parseMoney(r.rrp) : null, price: c.plan.price?.price ?? null,
      };
    });
    if (data.length) await db.pendingItem.createMany({ data, skipDuplicates: true });
  }

  // ό,τι δεν συμπλήρωσαν Icecat / EPREL (όριο χρόνου, σφάλμα, δεν βρέθηκε, διφορούμενο) φαίνεται στο αποτέλεσμα της γραμμής
  for (const c of sel) if (!c.plan.problem) for (const note of shortfalls(c.plan.notes)) notes.push({ rowNo: c.row.rowNo, note });

  let done = 0, waiting = 0, pending = 0;
  const waitingRows: number[] = [];
  for (const c of ctx) {
    const n = c.row.rowNo;
    if (changed.has(n)) { errors.push({ rowNo: n, error: stale.has(n) ? SEEN_CHANGED : "Η αντιστοίχιση άλλαξε από τον έλεγχο — ξανακάνε έλεγχο." }); results[n] = "error"; continue; }
    if (c.plan.status === "problem") { errors.push({ rowNo: n, error: c.plan.problem ?? "Πρόβλημα στη γραμμή." }); results[n] = "error"; continue; }
    if (c.plan.status === "new") {
      const dup = already.get(n);
      if (dup) { notes.push({ rowNo: n, note: dup }); results[n] = "already"; } else { pending++; results[n] = "pending"; }
      // νέο είδος: δεν υπάρχει ακόμη προϊόν για την ετικέτα του EPREL
      if (!dup && c.enriched?.eprelModel) notes.push({ rowNo: n, note: `EPREL: μοντέλο ${c.enriched.eprelModel} — η ετικέτα θα δεθεί όταν το είδος γίνει προϊόν του καταστήματος.` });
      continue;
    }
    const errs = rowErr.get(n);
    if (errs) { errors.push({ rowNo: n, error: errs.join(" · ") }); results[n] = "error"; }
    else if (c.plan.status === "waiting") { waiting++; waitingRows.push(n); results[n] = "waiting"; }
    else if (c.plan.status === "update") { done++; results[n] = "done"; }
    else results[n] = "unchanged";
  }

  // Το αποθηκευμένο σχέδιο παίρνει τις φρέσκιες γραμμές — εκτός από όσες άλλαξαν αντιστοίχιση (θέλουν νέο έλεγχο)
  for (const c of sel) storedPlan.set(c.row.rowNo, c.plan);
  const plan = stored.plan.map((p) => storedPlan.get(p.rowNo)!);
  // Κατάσταση και μετρητές από ΟΛΕΣ τις παρτίδες ως τώρα (results ανά γραμμή), όχι μόνο από αυτή
  const tally = { done: 0, waiting: 0, pending: 0, error: 0, unchanged: 0 } as Record<string, number>;
  for (const v of Object.values(results)) tally[v] = (tally[v] ?? 0) + 1;
  await db.importJob.update({ where: { id: jobId }, data: {
    status: tally.error || tally.waiting ? "partial" : "applied",
    counts: { ...countStatus(plan), applied: { done: tally.done, waiting: tally.waiting, pending: tally.pending, errors: tally.error } },
    rows: { ...stored, plan, results, enriched: { ...stored.enriched, ...enrichedOf(sel) } } as object,
  } });
  // «Η διαδρομή Χ του προμηθευτή = η δική μας Υ»: μνήμη μόνο αν η παρτίδα πέρασε χωρίς σφάλμα, η ψήφος του αρχείου είναι βέβαιη και
  // ΟΛΕΣ οι νέες γραμμές της διαδρομής που εκτελέστηκαν (με όποιο τεκμήριο, ή χωρίς κατηγορία) είναι στην ίδια κατηγορία
  if (!errors.length && engineSteps(stored.opts?.unattended).rememberCategories) await rememberCategories(learnablePaths(learned, sel.filter((c) => c.mtrl == null && !c.plan.problem && !c.obsolete).map((c) => ({ value: c.row.categoryRaw, categoryId: c.row.categoryId }))));
  return { done, waiting, pending, errors, notes, waitingRows, stale: [...changed] }; // και η «αντιστοίχιση άλλαξε»: θέλει νέα προεπισκόπηση, όχι επανάληψη
}

/** Φωτογραφίες/βίντεο που πέρασαν (δεν αναιρούνται — καταγράφονται για να φαίνεται πόσα): ένα ανά είδος με το πλήθος. */
function mediaWrites<C extends { mtrl: number | null; row: { rowNo: number } }>(list: C[], res: { key: string; ok: boolean }[], media: (c: C) => MediaRow) {
  const ok = new Set(res.filter((r) => r.ok).map((r) => r.key));
  return list.filter((c) => c.mtrl != null && ok.has(keyOf(c.row.rowNo))).map((c) => { const m = media(c); return { mtrl: c.mtrl!, field: "media", before: null, after: String(m.image.length + m.banner.length + m.video.length) }; });
}

export type MissingProduct = { id: string; mtrl: number; title: string; sku: string; brand: string; /** απόθεμα κεντρικής — μόνο για ενημέρωση, η απενεργοποίηση γίνεται και με απόθεμα */ stock: number | null; webExcluded: boolean;
  /** είναι στο αρχείο, αλλά ο προμηθευτής το δηλώνει καταργημένο (όχι «λείπει») */ obsolete?: boolean };

/**
 * Ενεργά προϊόντα των μαρκών του αρχείου που ΔΕΝ βρέθηκαν σε καμία γραμμή του, και όσα βρέθηκαν αλλά ο προμηθευτής τα
 * δηλώνει καταργημένα (`obsolete`): υποψήφια για απενεργοποίηση. Μόνο λίστα —
 * ο χρήστης διαλέγει (ένα αρχείο μπορεί να είναι μέρος του καταλόγου της μάρκας, π.χ. ένα φύλλο από τα δύο).
 */
export async function missingFromJob(jobId: string): Promise<MissingProduct[]> {
  const job = await db.importJob.findUnique({ where: { id: jobId }, select: { rows: true } });
  const stored = job?.rows as unknown as Stored | undefined;
  if (!stored || !Array.isArray(stored.foreign) || !Array.isArray(stored.plan)) return [];
  const brands = [...new Set(stored.foreign.map((r) => r.brandId).filter((x): x is string => !!x))];
  const inFile = new Set(stored.plan.map((p) => p.mtrl).filter((m): m is number => m != null).map(String));
  // και όσα είναι στο αρχείο αλλά ο προμηθευτής τα δηλώνει καταργημένα (Obsolete)
  const mtrlOf = new Map(stored.plan.map((p) => [p.rowNo, p.mtrl]));
  const obsolete = new Set(stored.foreign.filter((r) => r.supplierStatus === "obsolete").map((r) => mtrlOf.get(r.rowNo)).filter((m): m is number => m != null).map(String));
  if (!brands.length && !obsolete.size) return [];
  const ps = await db.product.findMany({ where: { active: true, OR: [{ brandId: { in: brands } }, { erpCode: { in: [...obsolete] } }] }, select: { id: true, erpCode: true, title: true, sku: true, brand: { select: { name: true } } }, orderBy: { title: "asc" } });
  const left = ps.filter((p) => /^\d+$/.test(p.erpCode) && (!inFile.has(p.erpCode) || obsolete.has(p.erpCode)));
  const s1 = new Map((await db.s1Item.findMany({ where: { mtrl: { in: left.map((p) => Number(p.erpCode)) } }, select: { mtrl: true, stockCentral: true, webExcluded: true } })).map((i) => [i.mtrl, i]));
  return left.map((p) => { const i = s1.get(Number(p.erpCode)); return { id: p.id, mtrl: Number(p.erpCode), title: p.title, sku: p.sku ?? "", brand: p.brand?.name ?? "", stock: i?.stockCentral != null ? Number(i.stockCentral) : null, webExcluded: !!i?.webExcluded, ...(obsolete.has(p.erpCode) ? { obsolete: true } : {}) }; });
}

/**
 * Απενεργοποίηση όσων διάλεξε ο χρήστης από τη λίστα «λείπουν από το αρχείο», **ανεξάρτητα από το απόθεμα**: στο SoftOne
 * τσεκάρεται η «Εξαίρεση Web» (δεν προβάλλεται στο web) ΚΑΙ το είδος γίνεται ανενεργό (ISACTIVE=0)· μετά συγχρονίζεται, ώστε
 * να φύγει αμέσως από το eshop. Η λίστα ξαναϋπολογίζεται: προϊόν που δεν λείπει πια (ή ήταν άλλης μάρκας) δεν αγγίζεται.
 */
export async function deactivateMissing(jobId: string, ids: string[], staffId: string | null = null): Promise<{ id: string; ok: boolean; error?: string }[]> {
  if (!(await itemWriteEnabled())) throw new UserError("Οι αλλαγές προς το SoftOne είναι κλειστές (Ρυθμίσεις → SoftOne) — η απενεργοποίηση γίνεται εκεί.");
  if (!webFlagWriteEnabled()) throw new UserError(WEB_FLAG_OFF);
  const allowed = new Map((await missingFromJob(jobId)).map((p) => [p.id, p]));
  const run: RunRef = { jobId, staffId, fileName: (await db.importJob.findUnique({ where: { id: jobId }, select: { fileName: true } }))?.fileName ?? null };
  const out: { id: string; ok: boolean; error?: string }[] = [];
  for (const id of [...new Set(ids)]) {
    const p = allowed.get(id);
    if (!p) { out.push({ id, ok: false, error: "Δεν είναι πια στη λίστα όσων λείπουν — ανανέωσε." }); continue; }
    try {
      // πρώτα η «Εξαίρεση Web» (όσο το είδος είναι ακόμη ενεργό), μετά ανενεργό
      const web = await writeWebExcluded(p.mtrl, true);
      if (web.stored) await recordWrites(run, [{ mtrl: p.mtrl, field: "webExcluded", before: "0", after: "1" }]);
      if (!web.ok) { out.push({ id, ok: false, error: web.error ?? "Το SoftOne δεν δέχτηκε την «Εξαίρεση Web»." }); continue; }
      const act = { active: { from: true, to: false } };
      const w = await writeItem(p.mtrl, act);
      await recordWrites(run, () => itemWrites(p.mtrl, act, w));
      await syncItem(p.mtrl, "manual"); await projectItem(p.mtrl);
      if (!w.ok) { out.push({ id, ok: false, error: `Βγήκε από το eshop («Εξαίρεση Web»), αλλά δεν έγινε ανενεργό στο SoftOne: ${w.error ?? "το SoftOne δεν δέχτηκε την αλλαγή."}` }); continue; }
      out.push({ id, ok: true });
    } catch (e) { console.error("[foreign-import/deactivate]", p.mtrl, e); out.push({ id, ok: false, error: "Απρόσμενο σφάλμα — ξαναδοκίμασε." }); }
  }
  return out;
}

/** Οι γραμμές μιας εισαγωγής που είναι νέα είδη ΧΩΡΙΣ κατηγορία site — αυτές έχει νόημα να ρωτηθεί το AI. Μόνο ανάγνωση. */
export async function rowsWithoutCategory(jobId: string): Promise<{ rowNo: number; name: string; brand?: string; extra: string; /** αβέβαιη πρόταση του καταρράκτη — προτείνεται χωρίς AI */ hint?: { categoryId: string; why: string; path: string; groupS1Id: number } }[]> {
  const job = await db.importJob.findUnique({ where: { id: jobId }, select: { rows: true } });
  const stored = job?.rows as unknown as Stored | undefined;
  if (!stored || !Array.isArray(stored.foreign) || !Array.isArray(stored.plan)) throw new UserError("Η εισαγωγή δεν βρέθηκε — ξανακάνε προεπισκόπηση.");
  const isNew = new Set(stored.plan.filter((p) => p.status === "new").map((p) => p.rowNo));
  const planOf = new Map(stored.plan.map((p) => [p.rowNo, p]));
  const applied = new Set<string>(["memory", "path", "sibling", "keywords", "file", "specs", "icecat", "eprel", "synonym"]); // σίγουρη πρόταση καταρράκτη: εφαρμόζεται ήδη στο σχέδιο
  const rows = stored.foreign.filter((r) => isNew.has(r.rowNo) && !r.categoryId && !applied.has(planOf.get(r.rowNo)?.categoryHow ?? ""));
  const brands = new Map((await db.brand.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.brandId).filter((x): x is string => !!x))] } }, select: { id: true, name: true } })).map((b) => [b.id, b.name]));
  // Οι υποδείξεις γίνονται προτάσεις με διαδρομή και ομάδα (σαν του AI)· υπόδειξη σε κατηγορία χωρίς ομάδα αγνοείται
  const hintIds = [...new Set(rows.map((r) => planOf.get(r.rowNo)?.categoryHint?.categoryId).filter((x): x is string => !!x))];
  const hc = hintIds.length ? await db.category.findMany({ where: { id: { in: hintIds } }, select: { id: true, erpCode: true } }) : [];
  const gOf = new Map(hc.map((c) => [c.id, /^s1:g:(\d+)$/.exec(c.erpCode ?? "")?.[1]]));
  const pathOf = hintIds.length ? new Map((await categoryOptions()).map((o) => [o.id, o.path])) : new Map<string, string>();
  const hintOf = (n: number) => { const h = planOf.get(n)?.categoryHint; const g = h && gOf.get(h.categoryId); return h && g ? { categoryId: h.categoryId, why: h.why, path: pathOf.get(h.categoryId) ?? "", groupS1Id: Number(g) } : undefined; };
  return rows.map((r) => ({
    rowNo: r.rowNo, name: (r.fields.name || r.fields.code || r.fields.factoryCode || "").trim(), ...(hintOf(r.rowNo) ? { hint: hintOf(r.rowNo) } : {}), ...(r.brandId && brands.get(r.brandId) ? { brand: brands.get(r.brandId)! } : {}),
    extra: [r.fields.shortDesc, r.fields.descText?.slice(0, 120), Object.entries(r.specs).slice(0, 6).map(([k, v]) => `${k}: ${v}`).join(" · ")].filter(Boolean).join(" · "),
  }));
}

/**
 * Κατηγορία site ανά γραμμή (όσες δέχτηκε ο χρήστης από τις προτάσεις): γράφεται στις γραμμές της εισαγωγής και το σχέδιο
 * ξαναϋπολογίζεται, ώστε να βγουν ομάδα χαρακτηριστικών, ΦΠΑ και κανόνας τιμής. Αγγίζει μόνο το ImportJob.
 */
export async function setRowCategories(jobId: string, picks: Record<number, string>): ReturnType<typeof replanForeign> {
  const job = await db.importJob.findUnique({ where: { id: jobId } });
  const stored = job?.rows as unknown as Stored | undefined;
  if (!job || !stored || !Array.isArray(stored.foreign)) throw new UserError("Η εισαγωγή δεν βρέθηκε — ξανακάνε προεπισκόπηση.");
  const ids = [...new Set(Object.values(picks))];
  const valid = new Set((await db.category.findMany({ where: { id: { in: ids } }, select: { id: true } })).map((c) => c.id));
  const foreign = pickRowCategories(stored.foreign, picks, valid);
  // Επιβεβαιωμένες από τον χρήστη: θυμόμαστε την τιμή της στήλης κατηγορίας (όχι τις προτάσεις AI που δεν επιβεβαιώθηκαν)
  await rememberCategories(agreedCategories(picksToRemember(stored.foreign, picks, valid, new Set((stored.plan ?? []).filter((p) => p.categoryHow).map((p) => p.rowNo)))));
  await db.importJob.update({ where: { id: jobId }, data: { rows: { ...stored, foreign } as object } });
  // shortcut: ξαναϋπολογίζει όλη την εισαγωγή ακόμη και για μία γραμμή — αργό σε χιλιάδες γραμμές· αν ενοχλήσει, replan μόνο των γραμμών που άλλαξαν
  return replanForeign(jobId);
}

/**
 * «Εξαίρεση Web» ανά γραμμή (παράκαμψη της επιλογής για όλο το αρχείο, από την προεπισκόπηση): μπαίνει στις επιλογές της
 * εισαγωγής και το σχέδιο ξαναϋπολογίζεται. Και το «keep» μένει ρητή παράκαμψη. Αγγίζει μόνο το ImportJob.
 */
export async function setRowWebFlags(jobId: string, rows: Record<number, WebExcludedChoice>): ReturnType<typeof replanForeign> {
  if (!webFlagWriteEnabled()) throw new UserError(WEB_FLAG_OFF);
  const job = await db.importJob.findUnique({ where: { id: jobId } });
  const stored = job?.rows as unknown as Stored | undefined;
  if (!job || !stored || !Array.isArray(stored.foreign)) throw new UserError("Η εισαγωγή δεν βρέθηκε — ξανακάνε προεπισκόπηση.");
  const base = stored.opts ?? DEFAULT_OPTS;
  const opts: EngineOpts = { ...base, webExcluded: mergeRowFlags(base.webExcluded, rows) };
  await db.importJob.update({ where: { id: jobId }, data: { rows: { ...stored, opts } as object } });
  // shortcut: ξαναϋπολογίζει όλη την εισαγωγή για μία γραμμή — αργό σε χιλιάδες γραμμές· αν ενοχλήσει, replan μόνο της γραμμής
  return replanForeign(jobId);
}

/** Ό,τι χρειάζεται η ζωντανή κάρτα του eshop για μία γραμμή και δεν το ξέρει ο browser: τιμή από τον κανόνα και τα χαρακτηριστικά της κατηγορίας. */
export type LiveCard = {
  price: ForeignPrice | null; priceNote: string | null; category: string | null;
  /** η ομάδα χαρακτηριστικών της κατηγορίας: κάθε χαρακτηριστικό με την τιμή του από το αρχείο (null = κενό) */
  group: { name: string; specs: { name: string; value: string | null }[] } | null;
  /** χαρακτηριστικά του αρχείου που δεν υπάρχουν στην ομάδα (αγνοούνται στην εισαγωγή) */
  extra: string[];
};

/** Ομάδα χαρακτηριστικών μιας κατηγορίας: από τον κωδικό της, αλλιώς η συχνότερη ομάδα των ειδών της. */
async function groupIdOf(cat: { id: string; erpCode: string | null }): Promise<number | null> {
  const g = groupOfCategory(cat.erpCode);
  if (g != null) return g;
  const ps = await db.product.findMany({ where: { categoryId: cat.id }, select: { erpCode: true }, take: 500 });
  const nums = ps.map((p) => p.erpCode).filter((c) => /^\d+$/.test(c)).map(Number);
  const sg = nums.length ? await db.s1Item.findMany({ where: { mtrl: { in: nums }, missing: false }, select: { specGroupS1Id: true } }) : [];
  return mostCommon(sg.map((s) => s.specGroupS1Id));
}

export type CategorySpecs = Record<string, { name: string; group: string | null; specs: string[] }>;
/** Για κάθε κατηγορία: το όνομά της και τα χαρακτηριστικά της ομάδας της (κενό όταν δεν έχει ομάδα). Μόνο ανάγνωση. */
export async function categorySpecs(ids: string[]): Promise<CategorySpecs> {
  const cats = await db.category.findMany({ where: { id: { in: [...new Set(ids)].slice(0, 200) } }, select: { id: true, name: true, erpCode: true } });
  const gid = await Promise.all(cats.map((c) => groupIdOf(c)));
  const groups = await loadGroups([...new Set(gid.filter((g): g is number => g != null))]);
  const paths = new Map((await categoryOptions()).map((o) => [o.id, o.path]));
  return Object.fromEntries(cats.map((c, i) => { const g = gid[i] != null ? groups.get(gid[i]!) : undefined; return [c.id, { name: paths.get(c.id) ?? c.name, group: g?.name ?? null, specs: g?.specs.map((x) => x.name) ?? [] }]; }));
}

export type FileCategoryGuess = { rowNo: number; label: string; categoryId: string; sure: boolean; /** από τον καταρράκτη (μνήμη/διαδρομή/αδελφό/λέξεις)· λείπει όταν το πρότεινε το AI */ how?: CatHow };
/**
 * «Μάντεψε κατηγορίες» για ΟΛΟ το φύλλο (όχι μόνο τις πρώτες γραμμές): οι γραμμές χωρίς κατηγορία από στήλη/φύλλο πάνε στο AI
 * με όνομα, μάρκα και λίγα στοιχεία. Μόνο προτάσεις — τίποτα δεν γράφεται.
 */
export async function guessFileCategories(matrix: string[][], headerRow: number, config: MappingConfig): Promise<{ guesses: FileCategoryGuess[]; asked: number; left: number; options: { id: string; name: string }[]; total: number }> {
  const rows = toRows(matrix, headerRow, { ...config, rowCats: undefined }, await brandNamesFor(config, true));
  const todo = rows.filter((r) => !r.categoryId);
  if (!todo.length) throw new UserError("Όλες οι γραμμές έχουν ήδη κατηγορία από στήλη του αρχείου ή από το φύλλο.");
  const ids = [...new Set(todo.map((r) => r.brandId).filter((x): x is string => !!x))];
  const brands = new Map((await db.brand.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } })).map((b) => [b.id, b.name]));
  const label = (r: ForeignRow) => (r.fields.name || r.fields.shortDesc || r.fields.code || r.fields.factoryCode || "").trim();
  // Πρώτα ο καταρράκτης· στο AI πάνε μόνο όσες γραμμές μένουν
  const cascaded = await cascadeCategories(todo, (id) => brands.get(id), {}); // χωρίς αντιστοίχιση με το SoftOne εδώ: τα γνωστά του αρχείου μετρούν στην προεπισκόπηση
  const nameOf0 = new Map(todo.map((r) => [String(r.rowNo), label(r)]));
  const own: FileCategoryGuess[] = [...cascaded].map(([rowNo, p]) => ({ rowNo, label: nameOf0.get(String(rowNo)) ?? "", categoryId: p.categoryId, sure: p.sure, how: p.how }));
  const rest = todo.filter((r) => !cascaded.has(r.rowNo));
  if (!rest.length) return { guesses: own, asked: 0, left: 0, options: (await categoryOptions()).map((o) => ({ id: o.id, name: o.path })), total: todo.length };
  const res = await suggestProductCategories(rest.map((r) => ({
    key: String(r.rowNo), name: label(r), ...(r.brandId && brands.get(r.brandId) ? { brand: brands.get(r.brandId)! } : {}),
    extra: [r.fields.shortDesc, r.fields.descText?.slice(0, 120), Object.entries(r.specs).slice(0, 6).map(([k, v]) => `${k}: ${v}`).join(" · ")].filter(Boolean).join(" · "),
  })));
  const nameOf = nameOf0;
  return { guesses: [...own, ...res.guesses.map((g) => ({ rowNo: Number(g.key), label: nameOf.get(g.key) ?? "", categoryId: g.categoryId, sure: g.sure }))], asked: res.asked, left: res.left, options: res.options, total: todo.length };
}

/** Καμία εγγραφή: ίδιοι κανόνες με το σχέδιο (κανόνας τιμής ανά μάρκα/κατηγορία, ΦΠΑ από αδελφά είδη, ομάδα από την κατηγορία). */
export async function liveCard(input: { brandId: string | null; categoryId: string | null; cost: string | null; rrp: string | null; webPrice?: string | null; specs: Record<string, string>; opts: EngineOpts }): Promise<LiveCard> {
  const [rules, cat, vats] = await Promise.all([
    db.markupRule.findMany({ where: { active: true }, orderBy: { createdAt: "asc" } }),
    input.categoryId ? db.category.findUnique({ where: { id: input.categoryId }, select: { id: true, name: true, erpCode: true } }) : null,
    db.vatRate.findMany({ where: { s1Id: { not: null } }, select: { s1Id: true, percent: true } }),
  ]);
  const groupS1Id = cat ? await groupIdOf(cat) : null;
  const g = groupS1Id != null ? (await loadGroups([groupS1Id])).get(groupS1Id) : undefined;
  const rk = rekeySpecs(input.specs, g ? g.specs.map((s) => s.name) : null);
  // ΦΠΑ: ο συχνότερος των ειδών της ομάδας (όπως στα νέα είδη), αλλιώς 24%
  const vatOf = new Map(vats.map((v) => [v.s1Id!, Number(v.percent)]));
  const pair = groupS1Id != null ? (await db.s1Item.groupBy({ by: ["vatS1Id"], where: { specGroupS1Id: groupS1Id, missing: false }, _count: { _all: true } })).filter((v) => v.vatS1Id != null).sort((a, b) => b._count._all - a._count._all)[0] : undefined;
  const vat = (pair && vatOf.get(String(pair.vatS1Id))) ?? 24;
  const rule = pickRule(rules, input.brandId, input.categoryId);
  const names = rule ? await Promise.all([rule.brandId ? db.brand.findUnique({ where: { id: rule.brandId }, select: { name: true } }) : null, rule.categoryId ? db.category.findUnique({ where: { id: rule.categoryId }, select: { name: true } }) : null]) : [null, null];
  const pr = policyPrice({
    mode: input.opts.priceMode, vatIncluded: input.opts.policy.vatIncluded, markupPercent: input.opts.policy.markupPercent, cost: input.cost, rrp: input.rrp, webPrice: input.webPrice ?? null, vat,
    rule: rule ? { percent: rule.percent, rounding: ROUNDING.has(rule.rounding as Rounding) ? (rule.rounding as Rounding) : "none" } : null,
    label: rule ? ruleLabel(rule, { brand: names[0]?.name, category: names[1]?.name }) : "",
  });
  const noSource = input.webPrice?.trim() ? "Η τιμή web της γραμμής δεν είναι ποσό." : input.opts.priceMode === "retail" ? "Το αρχείο δεν δίνει λιανική για αυτή τη γραμμή." : "Το αρχείο δεν δίνει κόστος για αυτή τη γραμμή.";
  return {
    price: pr.price ?? null, priceNote: pr.price ? null : pr.warning ?? noSource, category: cat?.name ?? null,
    group: g ? { name: g.name, specs: g.specs.map((s) => ({ name: s.name, value: rk.specs[s.name] ?? null })) } : null,
    extra: g ? Object.keys(input.specs).filter((l) => !g.specs.some((s) => labelKey(s.name) === labelKey(l))) : [],
  };
}
