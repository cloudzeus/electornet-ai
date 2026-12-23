"use server";
import { requirePermission } from "@/lib/rbac/guard";
import { can } from "@/lib/rbac/permissions";
import { audit } from "@/lib/rbac/audit";
import { findMapping, autosaveMapping } from "@/lib/catalog/foreign-import/read";
import { applyForeign, replanForeign, assertConfigIds, missingFromJob, deactivateMissing, rowsWithoutCategory, setRowCategories, setRowKeys, setRowWebFlags, liveCard, categorySpecs, saveSpecCellMemory, saveSpecValueMemory, rememberPathCategories, type LiveCard, type CategorySpecs, type ForeignPlanRow, type MissingProduct } from "@/lib/catalog/foreign-import/server";
import { suggestProductCategories, type CatGuess } from "@/lib/catalog/category-ai";
import { pendingViews } from "@/lib/catalog/foreign-import/pending";
import { groupOptions, unitOptions, erpOptions, categoryOptions, type ErpOpt } from "@/lib/catalog/foreign-import/options";
import { db } from "@/lib/db";
import type { PendingView } from "@/components/admin/catalog/PendingItems";
import { ensureFreshSpecGroups } from "@/lib/catalog/supplier-sheet";
import { itemWriteEnabled, webFlagWriteEnabled } from "@/lib/softone/item-write";
import { resetCatalogCache } from "@/lib/data/db-catalog";
import { UserError, FIX_KEYS, type SavedConfig } from "@/lib/catalog/foreign-import/core";
import { ignoreRows, restoreRows } from "@/lib/suppliers/file-detail";
import { pagePhotos } from "@/lib/catalog/foreign-import/page-photos";
import type { PageHit } from "@/lib/catalog/foreign-import/page-photos-core";
import { isPageUrl } from "@/lib/data-import/columns";

const SWITCH_CHANGED = "Ο διακόπτης του SoftOne άλλαξε από την προεπισκόπηση — ξανακάνε προεπισκόπηση.";
import { parseConfig, parsePrice, parseSpecCellMap, parseSpecValueMap, type SavedMappingRef } from "@/lib/catalog/foreign-import/ui-core";
import { normPolicy } from "@/lib/catalog/xml-import/policy-core";
import { parseSeen, SEEN_REQUIRED, type PreviewRow } from "@/lib/data-import";
import { rememberDecisions, rememberLabelDecisions } from "@/lib/catalog/import-hub/decision-memory";
import { parseDecisions, parseLabelDecisions } from "@/lib/catalog/import-hub/decision-memory-core";
import type { WebExcludedChoice, WebExcludedOpts } from "@/lib/catalog/foreign-import/plan-core";

/** Αποθηκευμένη αντιστοίχιση για αυτές τις επικεφαλίδες (όταν ο χρήστης αλλάζει φύλλο ή γραμμή επικεφαλίδας). */
export async function lookupMapping(headers: string[]): Promise<SavedMappingRef | null> {
  await requirePermission("catalog.products.write");
  const m = await findMapping(headers.slice(0, 200).map((h) => String(h ?? "")));
  return m ? { id: m.id, name: m.name, config: m.config as SavedConfig } : null;
}

/**
 * Αυτόματη αποθήκευση στα βήματα 2–3: στήλες, μάρκες/κατηγορίες και επιλογές τιμής (ΦΠΑ, markup) κρατιούνται ανά
 * επικεφαλίδες αρχείου, ώστε ο χρήστης να συνεχίσει άλλη μέρα ανεβάζοντας ξανά το ίδιο αρχείο. Καμία εγγραφή σε προϊόντα.
 */
export async function saveDraftMapping(headers: string[], rawConfig: unknown, rawPrice: unknown, fileName: string, saveAs: string): Promise<SavedMappingRef | { error: string }> {
  const user = await requirePermission("catalog.products.write");
  try {
    const config = parseConfig(rawConfig);
    if (!Object.keys(config.columns).length) return { error: "Δεν αντιστοιχίστηκε καμία στήλη." };
    await assertConfigIds(config);
    const m = await autosaveMapping(String(saveAs ?? "").trim().slice(0, 80), String(fileName ?? ""), headers.slice(0, 200).map((h) => String(h ?? "")), config, user.id, parsePrice(rawPrice));
    return { id: m.id, name: m.name, config: m.config as SavedConfig };
  } catch (e) {
    if (e instanceof UserError) return { error: e.message };
    console.error("[foreign-import/autosave]", e);
    return { error: "Κάτι πήγε στραβά στην αυτόματη αποθήκευση." };
  }
}

export type RunResult = { done: number; waiting: number; pending: number; errors: { rowNo: number; error: string }[]; notes: { rowNo: number; note: string }[]; /** δεν εκτελέστηκαν: άλλαξαν από την προεπισκόπηση */ stale: number[] } | { error: string };

export type ReplanResult = { jobId: string; fileName: string; rows: ForeignPlanRow[]; preview: PreviewRow[]; writeOn: boolean; noCreate?: boolean; /** αποθηκευμένη «Εξαίρεση Web» (αρχείο + ανά γραμμή) */ webExcluded?: WebExcludedOpts; /** γραμμές που ο χρήστης άφησε έξω */ ignored?: number } | { error: string };

/**
 * «Νέα προεπισκόπηση» μιας εισαγωγής από τις «Πρόσφατες εισαγωγές»: ξαναϋπολογίζει όλες τις γραμμές της με τον τωρινό
 * διακόπτη του SoftOne (π.χ. όταν άνοιξε, για τις γραμμές «Σε αναμονή») και ανοίγει το βήμα της προεπισκόπησης. Καμία εγγραφή.
 */
export async function replanJob(jobId: string): Promise<ReplanResult> {
  const user = await requirePermission("catalog.products.write");
  try {
    await ensureFreshSpecGroups();
    const res = await replanForeign(String(jobId));
    await audit(user.id, "catalog.foreign-import.replan", "ImportJob", res.jobId, null, { rows: res.rows.length, writeOn: res.writeOn });
    return res;
  } catch (e) {
    if (e instanceof UserError) return { error: e.message };
    console.error("[foreign-import/replan]", e);
    return { error: "Κάτι πήγε στραβά στη νέα προεπισκόπηση." };
  }
}

/**
 * Εκτέλεση μίας παρτίδας (έως 50 γραμμές) της προεπισκόπησης. Όπως στην εισαγωγή template: όταν η εγγραφή στο SoftOne
 * είναι ανοιχτή χρειάζεται και το «Εκτέλεση συγχρονισμού ERP», γιατί υπάρχοντα είδη γράφονται στο ERP.
 */
/** `seen` (υποχρεωτικό): rowNo → `seenSig` όπως τη γραμμή την είδε ο χρήστης· όποια βγαίνει τώρα άλλη δεν εκτελείται. */
export async function runForeignBatch(jobId: string, rowNos: number[], previewWriteOn: boolean, seen: Record<string, string>): Promise<RunResult> {
  const user = await requirePermission("catalog.products.write");
  const writeOn = await itemWriteEnabled();
  // Γρήγορη άρνηση εδώ· ο ίδιος έλεγχος γίνεται και στο applyForeign με τον διακόπτη που αποθηκεύτηκε στην εισαγωγή
  if (writeOn !== previewWriteOn) return { error: SWITCH_CHANGED };
  if (writeOn && !can(user.permissions, "catalog.sync.run")) return { error: "Η εγγραφή στο SoftOne είναι ανοιχτή: για εκτέλεση χρειάζεται και το δικαίωμα «Εκτέλεση συγχρονισμού ERP»." };
  const rows = [...new Set(rowNos.filter((n) => Number.isInteger(n) && n > 0))].slice(0, 50);
  if (!rows.length) return { error: "Δεν επιλέχθηκε καμία γραμμή." };
  // παλιά σελίδα ή κλήση χωρίς προεπισκόπηση: δεν εκτελείται τίποτα «στα τυφλά»
  if (seen == null) return { error: SEEN_REQUIRED };
  const seenRows = parseSeen(seen);
  if (!seenRows) return { error: "Μη έγκυρη προεπισκόπηση — ξανακάνε προεπισκόπηση." };
  try {
    const res = await applyForeign(String(jobId), rows, user.id, seenRows);
    resetCatalogCache();
    await audit(user.id, "catalog.foreign-import.apply", "ImportJob", jobId, null, { rows, done: res.done, waiting: res.waiting, pending: res.pending, errors: res.errors.length, stale: res.stale.length });
    return res;
  } catch (e) {
    if (e instanceof UserError) return { error: e.message };
    console.error("[foreign-import/apply]", e);
    return { error: "Κάτι πήγε στραβά στην εκτέλεση." };
  }
}

export type FinishData = { pending: PendingView[]; units: { id: string; name: string }[]; erpOpts: { suppliers: ErpOpt[]; busUnits: ErpOpt[]; acns: ErpOpt[] }; groups: { id: string; name: string }[]; missing: MissingProduct[]; writeOn: boolean; canApprove: boolean; flagOn: boolean } | { error: string };

/** Βήμα 5 του οδηγού: τα νέα είδη ΑΥΤΗΣ της εισαγωγής (ό,τι δεν έχει απορριφθεί) και τα ενεργά προϊόντα της μάρκας που λείπουν από το αρχείο. Καμία εγγραφή. */
export async function finishData(jobId: string): Promise<FinishData> {
  const user = await requirePermission("catalog.products.write");
  try {
    const [rows, groups, missing, writeOn] = await Promise.all([
      db.pendingItem.findMany({ where: { jobId: String(jobId), status: { not: "discarded" } }, orderBy: { rowNo: "asc" } }),
      groupOptions(), missingFromJob(String(jobId)), itemWriteEnabled(),
    ]);
    return { pending: await pendingViews(rows), units: await unitOptions(), erpOpts: await erpOptions(), groups: groups.map((g) => ({ id: String(g.id), name: g.name })), missing, writeOn, canApprove: can(user.permissions, "catalog.sync.run"), flagOn: webFlagWriteEnabled() };
  } catch (e) { console.error("[foreign-import/finish]", e); return { error: "Δεν φορτώθηκαν τα νέα είδη της εισαγωγής — ξαναδοκίμασε." }; }
}

/** Απενεργοποίηση όσων διάλεξε ο χρήστης από τα «λείπουν από το αρχείο» (παρτίδα έως 20): γράφει «ανενεργό» στο SoftOne, άρα θέλει και το δικαίωμα συγχρονισμού ERP. */
export async function deactivateMissingProducts(jobId: string, ids: string[]): Promise<{ id: string; ok: boolean; error?: string }[] | { error: string }> {
  const user = await requirePermission("catalog.products.write");
  if (!can(user.permissions, "catalog.sync.run")) return { error: "Για απενεργοποίηση χρειάζεται και το δικαίωμα «Εκτέλεση συγχρονισμού ERP»." };
  const list = [...new Set(ids.filter((x) => typeof x === "string" && x))].slice(0, 20);
  try {
    const res = await deactivateMissing(String(jobId), list, user.id);
    if (res.some((r) => r.ok)) resetCatalogCache();
    await audit(user.id, "catalog.foreign-import.deactivate", "ImportJob", String(jobId), null, { results: res });
    return res;
  } catch (e) {
    if (e instanceof UserError) return { error: e.message };
    console.error("[foreign-import/deactivate]", e);
    return { error: "Κάτι πήγε στραβά στην απενεργοποίηση." };
  }
}

export type JobCategoryAi = { guesses: (CatGuess & { label: string })[]; asked: number; left: number; options: { id: string; name: string }[] } | { error: string };

/** «Πρότεινε κατηγορία (AI)» στην προεπισκόπηση: για τα νέα είδη της εισαγωγής που δεν έχουν κατηγορία. Μόνο πρόταση — τίποτα δεν αλλάζει. */
export async function suggestJobCategories(jobId: string): Promise<JobCategoryAi> {
  const user = await requirePermission("catalog.products.write");
  try {
    const rows = await rowsWithoutCategory(String(jobId));
    if (!rows.length) return { error: "Όλα τα νέα είδη αυτής της εισαγωγής έχουν ήδη κατηγορία." };
    // Οι αβέβαιες προτάσεις του καταρράκτη βγαίνουν ως προτάσεις χωρίς AI· στο AI πάνε μόνο όσες δεν έχουν καμία
    const hinted = rows.filter((r) => r.hint), rest = rows.filter((r) => !r.hint);
    const res = rest.length ? await suggestProductCategories(rest.map((r) => ({ key: String(r.rowNo), name: r.name, brand: r.brand, extra: r.extra }))) : { guesses: [], asked: 0, left: 0, options: (await categoryOptions()).map((o) => ({ id: o.id, name: o.path })) };
    const nameOf = new Map(rows.map((r) => [String(r.rowNo), r.name]));
    await audit(user.id, "catalog.foreign-import.category-ai", "ImportJob", String(jobId), null, { asked: res.asked, guesses: res.guesses.length, hints: hinted.length });
    return { ...res, asked: res.asked + hinted.length, guesses: [...hinted.map((r) => ({ key: String(r.rowNo), categoryId: r.hint!.categoryId, path: r.hint!.path, groupS1Id: r.hint!.groupS1Id, sure: false, label: r.name })), ...res.guesses.map((g) => ({ ...g, label: nameOf.get(g.key) ?? "" }))] };
  } catch (e) {
    if (e instanceof UserError) return { error: e.message };
    console.error("[foreign-import/category-ai]", e);
    return { error: "Κάτι πήγε στραβά με τις προτάσεις κατηγορίας — ξαναδοκίμασε." };
  }
}

/** Εφαρμογή όσων προτάσεων δέχτηκε ο χρήστης: η κατηγορία μπαίνει στις γραμμές και η προεπισκόπηση ξαναϋπολογίζεται. */
export async function applyJobCategories(jobId: string, picks: { rowNo: number; categoryId: string }[]): Promise<ReplanResult> {
  await requirePermission("catalog.products.write");
  try {
    const map = Object.fromEntries((Array.isArray(picks) ? picks : []).slice(0, 10_000).filter((p) => Number.isInteger(p?.rowNo) && typeof p?.categoryId === "string" && p.categoryId).map((p) => [p.rowNo, p.categoryId]));
    await ensureFreshSpecGroups();
    return await setRowCategories(String(jobId), map);
  } catch (e) {
    if (e instanceof UserError) return { error: e.message };
    console.error("[foreign-import/category-apply]", e);
    return { error: "Κάτι πήγε στραβά στην εφαρμογή των κατηγοριών." };
  }
}

export type RowsFix = { /** γραμμές που μένουν έξω */ out?: number[]; /** όσες έμειναν έξω γυρίζουν πίσω */ back?: boolean; /** διόρθωση κλειδιών μίας γραμμής (κενό = αγνοείται) */ edit?: { rowNo: number; keys: Record<string, string> } };

/**
 * Λύση επί τόπου στην προεπισκόπηση, χωρίς να ξανανεβεί το αρχείο: γραμμές που μένουν έξω (ή γυρίζουν πίσω) και διόρθωση
 * των κλειδιών μίας γραμμής. Το σχέδιο ξαναϋπολογίζεται· τίποτα δεν εκτελείται και τίποτα δεν γράφεται στο SoftOne.
 */
export async function fixJobRows(jobId: string, fix: RowsFix): Promise<ReplanResult> {
  const user = await requirePermission("catalog.products.write"), id = String(jobId);
  try {
    await ensureFreshSpecGroups();
    if (fix?.edit) {
      const rowNo = Number(fix.edit.rowNo), raw = fix.edit.keys && typeof fix.edit.keys === "object" ? fix.edit.keys : {};
      const keys = Object.fromEntries(FIX_KEYS.filter((k) => typeof raw[k] === "string").map((k) => [k, raw[k]]));
      if (!Number.isInteger(rowNo) || !Object.keys(keys).length) return { error: "Δεν δόθηκε διόρθωση." };
      const res = await setRowKeys(id, rowNo, keys);
      await audit(user.id, "catalog.foreign-import.row-keys", "ImportJob", id, null, { rowNo, keys: Object.keys(keys) });
      return res;
    }
    let res: ReplanResult | undefined;
    const replan = async () => { try { res = await replanForeign(id); return {}; } catch (e) { if (e instanceof UserError) return { error: e.message }; console.error("[foreign-import/fix]", e); return { error: "Η προεπισκόπηση δεν ξαναϋπολογίστηκε — οι γραμμές έμειναν όπως ήταν." }; } };
    const rows = (Array.isArray(fix?.out) ? fix.out : []).map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 10_000);
    const r = fix?.back ? await restoreRows(id, replan) : rows.length ? await ignoreRows(id, rows, user.id, replan) : { n: 0 };
    if ("error" in r && r.error) return { error: r.error };
    if (!r.n || !res) return { error: "Δεν άλλαξε τίποτα — ξανακάνε προεπισκόπηση." };
    await audit(user.id, fix?.back ? "catalog.foreign-import.rows-back" : "catalog.foreign-import.rows-out", "ImportJob", id, null, { n: r.n });
    return res;
  } catch (e) {
    if (e instanceof UserError) return { error: e.message };
    console.error("[foreign-import/fix]", e);
    return { error: "Κάτι πήγε στραβά στη διόρθωση — ξαναδοκίμασε." };
  }
}

/** Ζωντανή κάρτα (βήματα 2–3): τιμή από τον κανόνα και τα χαρακτηριστικά της κατηγορίας για μία γραμμή. Μόνο ανάγνωση. */
export async function liveCardInfo(input: { brandId: string | null; categoryId: string | null; cost: string | null; rrp: string | null; webPrice?: string | null; specs: Record<string, string>; price: unknown }): Promise<LiveCard | { error: string }> {
  await requirePermission("catalog.products.write");
  try {
    const id = (v: unknown) => (typeof v === "string" && v.trim() && v.length <= 64 ? v.trim() : null);
    const money = (v: unknown) => (typeof v === "string" ? v.slice(0, 40) : null);
    const specs = Object.fromEntries(Object.entries(input.specs && typeof input.specs === "object" ? input.specs : {}).slice(0, 200).filter((e): e is [string, string] => typeof e[1] === "string").map(([k, v]) => [k.slice(0, 80), v.slice(0, 300)]));
    const p = parsePrice(input.price);
    return await liveCard({ brandId: id(input.brandId), categoryId: id(input.categoryId), cost: money(input.cost), rrp: money(input.rrp), webPrice: money(input.webPrice), specs, opts: { policy: normPolicy(input.price), priceMode: p.priceMode } });
  } catch (e) {
    console.error("[foreign-import/live-card]", e);
    return { error: "Η τιμή και τα χαρακτηριστικά δεν φορτώθηκαν." };
  }
}

/**
 * Βήμα 2, ζωντανή κάρτα: οι φωτογραφίες που δηλώνει η σελίδα προϊόντος μιας γραμμής, όταν ο προμηθευτής έδωσε σελίδα αντί για
 * φωτογραφία, και αν η σελίδα αναφέρει το μοντέλο / barcode της γραμμής (`notFor`). Μόνο ανάγνωση.
 */
export async function pagePhotosInfo(url: string, row: { rowNo: number; hints: string[]; ids: string[] }): Promise<PageHit> {
  await requirePermission("catalog.products.write");
  if (typeof url !== "string" || url.length > 2000 || !isPageUrl(url)) return { reason: "μη έγκυρη διεύθυνση" };
  const list = (v: unknown) => (Array.isArray(v) ? v : []).filter((x): x is string => typeof x === "string" && !!x).slice(0, 4).map((x) => x.slice(0, 80));
  try {
    return await pagePhotos(url, { hints: list(row?.hints), rows: [{ rowNo: Number(row?.rowNo) || 0, ids: list(row?.ids) }] });
  } catch (e) {
    console.error("[foreign-import/page-photos]", e);
    return { reason: "δεν διαβάστηκε" };
  }
}

/** Τα χαρακτηριστικά της ομάδας κάθε κατηγορίας (καρτέλα «Κατηγορίες και χαρακτηριστικά» του βήματος 2). Μόνο ανάγνωση. */
export async function categorySpecsInfo(ids: string[]): Promise<CategorySpecs | { error: string }> {
  await requirePermission("catalog.products.write");
  try {
    return await categorySpecs((Array.isArray(ids) ? ids : []).filter((x): x is string => typeof x === "string" && !!x && x.length < 64).slice(0, 200));
  } catch (e) {
    console.error("[foreign-import/category-specs]", e);
    return { error: "Δεν φόρτωσαν τα χαρακτηριστικά της κατηγορίας — ξαναδοκίμασε." };
  }
}

/** Αποθήκευση των επιλογών του χρήστη (ομάδα → ετικέτα → χαρακτηριστικό | ignore | desc) στη μνήμη, για τα επόμενα αρχεία. */
export async function saveSpecCellMap(rawMap: unknown): Promise<{ ok: true; memoryOn: boolean } | { error: string }> {
  const user = await requirePermission("catalog.products.write");
  try {
    const map = parseSpecCellMap(rawMap);
    const memoryOn = await saveSpecCellMemory(map);
    await audit(user.id, "catalog.foreign-import.spec-cell-memory", "SpecLabelAlias", "bulk", null, { groups: Object.keys(map).length });
    return { ok: true, memoryOn };
  } catch (e) {
    if (e instanceof UserError) return { error: e.message };
    console.error("[foreign-import/spec-cell-memory]", e);
    return { error: "Δεν αποθηκεύτηκε η μνήμη ετικετών." };
  }
}

/** Αποφάσεις του πίνακα «Τιμές» (π.χ. «RGB-Mini LED» → «Mini LED») στη μνήμη τιμών. memoryOn false = ισχύουν μόνο γι' αυτό το αρχείο. */
export async function saveSpecValueMap(raw: unknown): Promise<{ ok: true; memoryOn: boolean } | { error: string }> {
  const user = await requirePermission("catalog.products.write");
  try {
    const map = parseSpecValueMap(raw);
    const memoryOn = await saveSpecValueMemory(map);
    await audit(user.id, "catalog.foreign-import.spec-value-memory", "SpecValueAlias", "bulk", null, { groups: Object.keys(map).length });
    return { ok: true, memoryOn };
  } catch (e) {
    if (e instanceof UserError) return { error: e.message };
    console.error("[foreign-import/spec-value-memory]", e);
    return { error: "Δεν αποθηκεύτηκε η μνήμη τιμών." };
  }
}

/** Βήμα 2: οι ρητές αποφάσεις ανά διαδρομή (κατηγορία / εξαίρεση / χωρίς κατηγορία) → μνήμη RAG για παρόμοιες διαδρομές όλων των προμηθευτών. Δεν αγγίζει προϊόντα. */
export async function rememberImportDecisions(raw: unknown, file: unknown): Promise<{ ok: true; saved: number } | { error: string }> {
  const user = await requirePermission("catalog.products.write");
  try {
    const list = parseDecisions(raw);
    if (!list.length) return { ok: true, saved: 0 };
    const saved = await rememberDecisions(list, typeof file === "string" ? file : null);
    await audit(user.id, "catalog.foreign-import.decision-memory", "VectorDoc", "bulk", null, { decisions: saved });
    return { ok: true, saved };
  } catch (e) {
    console.error("[foreign-import/decision-memory]", e);
    return { error: "Δεν αποθηκεύτηκε η μνήμη αποφάσεων." };
  }
}

/** Βήμα 2, ετικέτες κελιού: οι ρητές αποφάσεις (στόχος / «Αγνόηση») → μνήμη RAG για παρόμοιες ετικέτες όλων των προμηθευτών. Δεν αγγίζει προϊόντα. */
export async function rememberLabelChoices(raw: unknown, file: unknown): Promise<{ ok: true; saved: number } | { error: string }> {
  const user = await requirePermission("catalog.products.write");
  try {
    const list = parseLabelDecisions(raw);
    if (!list.length) return { ok: true, saved: 0 };
    const saved = await rememberLabelDecisions(list, typeof file === "string" ? file : null);
    await audit(user.id, "catalog.foreign-import.label-memory", "VectorDoc", "bulk", null, { labels: saved });
    return { ok: true, saved };
  } catch (e) {
    console.error("[foreign-import/label-memory]", e);
    return { error: "Δεν αποθηκεύτηκε η μνήμη ετικετών." };
  }
}

/** Βήμα 2, κατηγορίες ανά διαδρομή: οι επιλογές που επιβεβαίωσε ο χρήστης (διαδρομή → κατηγορία) γίνονται μνήμη. Δεν αγγίζει προϊόντα. */
export async function rememberPathCats(raw: unknown): Promise<{ ok: true; memoryOn: boolean } | { error: string }> {
  const user = await requirePermission("catalog.products.write");
  try {
    const map = Object.fromEntries(Object.entries(raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {}).slice(0, 2000).filter((e): e is [string, string] => typeof e[1] === "string" && !!e[1] && e[1].length < 64 && e[0].length <= 500));
    if (!Object.keys(map).length) return { ok: true, memoryOn: true };
    const memoryOn = await rememberPathCategories(map);
    await audit(user.id, "catalog.foreign-import.path-category-memory", "CategoryAlias", "bulk", null, { paths: Object.keys(map).length });
    return { ok: true, memoryOn };
  } catch (e) {
    console.error("[foreign-import/path-category-memory]", e);
    return { error: "Δεν αποθηκεύτηκε η μνήμη κατηγοριών." };
  }
}

/**
 * «Εξαίρεση Web» ανά γραμμή από την προεπισκόπηση (Καμία αλλαγή / Κρύψ' το / Εμφάνισέ το): μπαίνει στην εισαγωγή και το
 * σχέδιο ξαναϋπολογίζεται. Τίποτα δεν γράφεται στο SoftOne εδώ — μόνο στην «Εκτέλεση». Με κλειστό διακόπτη: άρνηση.
 */
export async function applyJobWebFlags(jobId: string, rows: Record<number, WebExcludedChoice>): Promise<ReplanResult> {
  await requirePermission("catalog.products.write");
  try {
    const ok = Object.fromEntries(Object.entries(rows && typeof rows === "object" ? rows : {}).slice(0, 10_000).filter(([n, c]) => /^\d+$/.test(n) && ["keep", "hide", "show"].includes(c as string))) as Record<number, WebExcludedChoice>;
    if (!Object.keys(ok).length) return { error: "Δεν δόθηκε επιλογή." };
    if (!webFlagWriteEnabled()) return { error: "Η εγγραφή της «Εξαίρεσης Web» δεν έχει ενεργοποιηθεί." };
    return await setRowWebFlags(String(jobId), ok);
  } catch (e) {
    if (e instanceof UserError) return { error: e.message };
    console.error("[foreign-import/web-flags]", e);
    return { error: "Κάτι πήγε στραβά στην αλλαγή της «Εξαίρεσης Web»." };
  }
}
