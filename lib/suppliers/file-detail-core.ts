import type { ForeignRow } from "@/lib/catalog/foreign-import/core";
import { NO_WEB_CATEGORY, SECTION_TITLE, type ForeignPlanRow } from "@/lib/catalog/foreign-import/plan-core";
import { parseMoney } from "@/lib/catalog/pricing/markup";
import type { Kind } from "./overview-core";

/**
 * Το παράθυρο ενός αρχείου εισαγωγής στη σελίδα «Προμηθευτές» — καθαρές αποφάσεις (χωρίς βάση): τι δίνει το αρχείο για
 * κάθε είδος (όνομα, περιγραφή, κατηγορία, τιμή, χαρακτηριστικά, φωτογραφίες), τι το σταματά, και τι προτείνουμε να
 * αγνοηθεί επειδή δεν είναι απαραίτητο. Ο χρήστης διαλέγει· τίποτα δεν αγνοείται μόνο του από εδώ.
 */
export type NeedKey = "name" | "desc" | "category" | "price" | "specs" | "photos";
export interface Need { key: NeedKey; label: string; have: number; total: number; /** χωρίς αυτό το είδος δεν είναι πλήρες */ must: boolean; /** τι παθαίνουν όσα δεν το έχουν */ miss: string }
/** Κάτι που σταματά το αρχείο. `ignore`: τι σημαίνει να το αγνοήσεις (null = δεν αγνοείται, θέλει διόρθωση). */
export interface Stop { id: string; title: string; n: number; samples: string[]; rows: number[]; cols: number[]; ignore: string | null; /** προτείνεται προεπιλεγμένο */ pre: boolean; fix: string | null }
export interface Prod { rowNo: number; title: string; brand: string; category: string; price: number | null; priceFrom: string; images: string[]; desc: string; specs: [string, string][]; /** νέο είδος· null = δεν ξέρουμε ακόμη */ fresh: boolean | null; missing: string[]; problem: string | null }
export interface Past { at: string; by: string | null; kind: Kind; text: string }
export interface FileDetail {
  mode: "job" | "draft" | "own"; /** ποιες γραμμές μετρά το «τι δίνει το αρχείο» */ scope: string; total: number;
  needs: Need[]; stops: Stop[]; /** όσα αγνόησε ήδη μόνο του το σύστημα επειδή δεν ήταν απαραίτητα */ auto: { text: string; n: number }[];
  /** γραμμές που αγνόησε ο χρήστης από εδώ (επαναφέρονται) */ ignored: { n: number; samples: string[] } | null;
  history: Past[]; prods: Prod[]; /** μπορεί να αγνοηθεί κάτι από εδώ (η προεπισκόπηση δεν έχει εκτελεστεί) */ open: boolean; note?: string;
  /** γραμμές της προεπισκόπησης που περνούν όπως είναι τώρα· null = δεν έχει φτάσει σε προεπισκόπηση */ ready: number | null;
}
export type Row = Pick<ForeignRow, "rowNo" | "fields" | "specs" | "siteSpecs" | "media" | "brandId" | "brandRaw" | "categoryId" | "categoryRaw" | "rrp" | "cost" | "cellsLater">;
export type Plan = Pick<ForeignPlanRow, "rowNo" | "mtrl" | "title" | "price" | "card" | "problem" | "warnings">;

const LABEL: Record<NeedKey, string> = { name: "Όνομα", desc: "Περιγραφή", category: "Κατηγορία", price: "Τιμή", specs: "Χαρακτηριστικά", photos: "Φωτογραφίες" };
const MISS: Record<NeedKey, string> = {
  name: "χωρίς όνομα δεν γίνεται είδος", desc: "μπαίνουν με άδεια περιγραφή", category: "την ορίζουμε εμείς στην έγκριση",
  price: "μπαίνουν χωρίς τιμή και δεν πωλούνται", specs: "δεν θα βρίσκονται από τα φίλτρα", photos: "φαίνονται χωρίς εικόνα",
};
/** Ό,τι ζητά ένα νέο είδος για να μπει πλήρες· οι φωτογραφίες βοηθούν αλλά δεν το κρατούν έξω. */
const MUST: NeedKey[] = ["name", "desc", "category", "price", "specs"];
export const NEEDS = Object.keys(LABEL) as NeedKey[];
const t = (s: string | null | undefined) => (s ?? "").trim();
const many = (n: number, one: string, more: string) => `${n.toLocaleString("el-GR")} ${n === 1 ? one : more}`;

function has(k: NeedKey, r: Row, p?: Plan): boolean {
  switch (k) {
    case "name": return !!t(r.fields.name) || (p?.mtrl != null && !!t(p.title));
    case "desc": return !!t(r.fields.descText) || !!t(r.fields.shortDesc);
    // χωρίς προεπισκόπηση η αντιστοίχιση δεν έχει γίνει ακόμη: μετρά ότι το αρχείο ΛΕΕΙ κατηγορία
    case "category": return !!r.categoryId || (!p && !!t(r.categoryRaw)) || (p?.mtrl != null && !p.problem?.includes(NO_WEB_CATEGORY));
    case "price": return !!p?.price || (p?.card?.current ?? 0) > 0 || !!t(r.rrp) || !!t(r.cost);
    case "specs": return Object.keys(r.specs ?? {}).length + Object.keys(r.siteSpecs ?? {}).length + (r.cellsLater?.cells?.length ?? 0) > 0;
    case "photos": return (r.media?.image?.length ?? 0) > 0 || (p?.card?.images?.length ?? 0) > 0;
  }
}
const section = (p?: Plan) => p?.problem === SECTION_TITLE;

/**
 * Τι δίνει το αρχείο για κάθε είδος. Με προεπισκόπηση μετρούν τα ΝΕΑ είδη (αυτά πρέπει να έρθουν πλήρη)· αν όλα υπάρχουν
 * ήδη στο SoftOne, μετρούν όλα αλλά τίποτα δεν είναι υποχρεωτικό (ό,τι λείπει από το αρχείο το έχει ήδη το είδος).
 */
export function needsOf(rows: Row[], plan?: Plan[]): { needs: Need[]; scope: string; total: number } {
  const of = new Map((plan ?? []).map((p) => [p.rowNo, p])), real = rows.filter((r) => !section(of.get(r.rowNo)));
  const fresh = plan ? real.filter((r) => of.get(r.rowNo)?.mtrl == null) : real, on = plan && !fresh.length ? real : fresh, must = !plan || fresh.length > 0;
  const old = real.length - fresh.length;
  const scope = !plan ? `${many(real.length, "γραμμή", "γραμμές")} του αρχείου, όπως διαβάζονται με τις στήλες που ορίστηκαν`
    : fresh.length ? `${many(fresh.length, "νέο είδος", "νέα είδη")}${old ? ` · άλλα ${old.toLocaleString("el-GR")} υπάρχουν ήδη και απλώς ενημερώνονται` : ""}`
    : `${many(real.length, "είδος υπάρχει", "είδη υπάρχουν")} ήδη στο SoftOne: το αρχείο τα ενημερώνει, ό,τι λείπει το έχουν ήδη`;
  return { scope, total: on.length, needs: NEEDS.map((key) => ({ key, label: LABEL[key], have: on.filter((r) => has(key, r, of.get(r.rowNo))).length, total: on.length, must: must && MUST.includes(key), miss: MISS[key] })) };
}

const shown = (p: Plan) => t(p.title) || `Γραμμή ${p.rowNo}`;
const stop = (id: string, list: Plan[], title: (n: number) => string, ignore: string | null, pre: boolean, fix: string | null, rows = list.map((p) => p.rowNo)): Stop[] =>
  list.length ? [{ id, title: title(list.length), n: list.length, samples: [...new Set(list.map(shown))].slice(0, 3), rows, cols: [], ignore, pre, fix }] : [];
const REST = "Μένουν έξω μόνο αυτά· όλα τα άλλα προχωρούν";

/** Τι σταματά μια προεπισκόπηση, ανά αιτία, με την πρόταση για το καθένα. */
export function stopsOf(plan: Plan[]): Stop[] {
  const bad = plan.filter((p) => p.problem), left = new Set(bad);
  const take = (f: (p: Plan) => boolean) => { const l = [...left].filter(f); for (const p of l) left.delete(p); return l; };
  const titles = take((p) => p.problem === SECTION_TITLE);
  // επαναλήψεις: σήμερα δεν περνά ΚΑΜΙΑ από τις γραμμές του ίδιου είδους· αγνοώντας όλες εκτός από την πρώτη, η πρώτη περνά
  const dup = take((p) => /βρέθηκε σε περισσότερες γραμμές:|υπάρχει σε περισσότερες νέες γραμμές:/.test(p.problem!));
  const extra = dup.filter((p) => [...p.problem!.matchAll(/γραμμές: ([\d, ]+)/g)].some((m) => Math.min(...m[1].split(",").map(Number)) !== p.rowNo));
  const cat = take((p) => p.problem!.includes(NO_WEB_CATEGORY));
  const match = take((p) => /δεν υπάρχει στο SoftOne|ανήκει σε περισσότερα από ένα είδη|δείχνουν σε διαφορετικά είδη/.test(p.problem!));
  const other = [...left];
  return [
    ...stop("titles", titles, (n) => `${many(n, "γραμμή είναι τίτλος", "γραμμές είναι τίτλοι")} ενότητας του τιμοκαταλόγου, όχι ${n === 1 ? "προϊόν" : "προϊόντα"}`, "Δεν χάνεται κανένα προϊόν", true, null),
    ...stop("dup", extra, (n) => `${many(n, "γραμμή επαναλαμβάνει", "γραμμές επαναλαμβάνουν")} είδος που υπάρχει πιο πάνω στο αρχείο`, "Κρατάμε την πρώτη γραμμή κάθε είδους· σήμερα δεν περνά καμία", true, null),
    ...stop("cat", cat, (n) => `${many(n, "είδος δεν έχει", "είδη δεν έχουν")} κατηγορία στο site`, REST, false, "Καλύτερα: δώσε κατηγορία στο βήμα «Τιμή & κατηγορία»"),
    ...stop("match", match, (n) => `${many(n, "γραμμή", "γραμμές")}: δεν ξέρουμε σε ποιο είδος ${n === 1 ? "ανήκει" : "ανήκουν"}`, REST, false, "Ή διόρθωσε τον κωδικό στο αρχείο και ανέβασέ το ξανά"),
    ...stop("other", other, (n) => `${many(n, "γραμμή", "γραμμές")} με άλλο πρόβλημα${other[0] ? `: ${t(other[0].problem).slice(0, 110)}` : ""}`, REST, false, null),
  ];
}

/**
 * Τι λύνει ΜΙΑ γραμμή με πρόβλημα επί τόπου, στην προεπισκόπηση του οδηγού: `category` = της λείπει μόνο κατηγορία site·
 * `group` = όλες οι γραμμές του ίδιου είδους (κρατώντας μία, οι άλλες μένουν έξω)· `noMtrl` = το MTRL του αρχείου δεν
 * υπάρχει (αγνοώντας το, το είδος ψάχνεται με τα άλλα κλειδιά ή γίνεται νέο). Το «άφησέ τη έξω» ισχύει πάντα.
 */
export function rowFix(problem: string): { category: boolean; group: number[] | null; noMtrl: boolean } {
  const group = [...new Set([...problem.matchAll(/γραμμές: ([\d, ]+)/g)].flatMap((m) => m[1].split(",").map(Number)).filter((n) => Number.isInteger(n) && n > 0))];
  return { category: problem.includes(NO_WEB_CATEGORY), group: group.length > 1 ? group : null, noMtrl: /^Το MTRL .+ δεν υπάρχει στο SoftOne/.test(problem) };
}

const AUTO: [RegExp, string][] = [
  [/δεν είναι αριθμός — το πεδίο δεν θα περάσει/, "με πεδίο που δεν ήταν αριθμός (π.χ. εγγύηση «60-120»): άφησε έξω μόνο το πεδίο"],
  [/δεν είναι στις επιλογές του φίλτρου/, "με τιμή χαρακτηριστικού εκτός των επιλογών του φίλτρου: περνά όπως είναι"],
  [/δεν είναι έγκυρο EAN/, "με barcode που δεν είναι έγκυρο EAN: περνά όπως το έδωσε ο προμηθευτής"],
];
/** Όσα μη απαραίτητα αγνόησε ήδη μόνο του το σύστημα, για να φαίνεται ότι δεν κρατούν το είδος έξω. */
export const autoOf = (plan: Plan[]): { text: string; n: number }[] =>
  AUTO.map(([re, text]) => ({ text, n: plan.filter((p) => !p.problem && p.warnings?.some((w) => re.test(w))).length })).filter((x) => x.n > 0);

const KEYS = ["field:mtrl", "field:code", "field:barcode", "field:factoryCode"];
const COL: Partial<Record<NeedKey, (v: string) => boolean>> = {
  name: (v) => v === "field:name", desc: (v) => v === "field:descText" || v === "field:shortDesc", category: (v) => v === "category" || v === "pathPart",
  price: (v) => v === "cost" || v === "rrp", specs: (v) => v === "spec" || v === "siteSpec" || v === "specCell", photos: (v) => v.startsWith("media"),
};
/** Ποια απαραίτητα δεν έχουν στήλη σε μια μισή δουλειά του οδηγού (δήλωση για όλο το φύλλο μετρά ως στήλη). */
export function missingCols(cols: Record<string, string>, sheet: { categoryId?: unknown } = {}): NeedKey[] {
  const used = Object.values(cols);
  return MUST.filter((k) => !used.some((v) => COL[k]!(v)) && !(k === "category" && sheet.categoryId));
}

/**
 * Τι σταματά μια μισή δουλειά του οδηγού στο βήμα «Στήλες». Άγνωστες στήλες = μη απαραίτητες, εκτός αν λείπει ακόμη
 * στήλη για κάτι απαραίτητο: τότε μία από αυτές μπορεί να είναι αυτή, άρα η πρόταση δεν είναι προεπιλεγμένη.
 */
export function draftStops(state: { cols?: unknown; unsure?: unknown; decoded?: unknown; pathOrder?: unknown; sheetCategoryId?: unknown }, head: (i: number) => string): Stop[] {
  const cols = (state.cols && typeof state.cols === "object" ? state.cols : {}) as Record<string, string>;
  const arr = (x: unknown) => (Array.isArray(x) ? x.map(Number).filter(Number.isInteger) : []);
  const path = new Set(arr(state.pathOrder)), unsure = arr(state.unsure).filter((i) => !path.has(i)), done = new Set(arr(state.decoded));
  const packed = Object.entries(cols).filter(([i, v]) => v === "composite" && !done.has(Number(i))).map(([i]) => Number(i));
  const lack = missingCols(cols, { categoryId: state.sheetCategoryId });
  const names = (l: number[]) => l.slice(0, 4).map((i) => `«${head(i)}»`);
  const out: Stop[] = [];
  if (!Object.values(cols).some((v) => KEYS.includes(v))) out.push({ id: "key", title: "Καμία στήλη δεν ορίστηκε ως κωδικός ή barcode", n: 1, samples: [], rows: [], cols: [], ignore: null, pre: false, fix: "Χωρίς αυτήν δεν ξέρουμε ποιο είδος είναι κάθε γραμμή. Διάλεξέ τη στο βήμα «Στήλες»" });
  if (unsure.length) out.push({
    id: "unknown", title: `${many(unsure.length, "στήλη του αρχείου δεν την αναγνωρίσαμε", "στήλες του αρχείου δεν τις αναγνωρίσαμε")}`, n: unsure.length, samples: names(unsure), rows: [], cols: unsure,
    ignore: "Δεν διαβάζονται· όλα τα άλλα στοιχεία περνούν κανονικά", pre: lack.length === 0, fix: lack.length ? `Πρώτα δες μήπως μία από αυτές είναι: ${lack.map((k) => LABEL[k]).join(", ")}` : null,
  });
  if (packed.length) out.push({
    id: "packed", title: `${many(packed.length, "στήλη έχει", "στήλες έχουν")} πολλές τιμές μαζί (π.χ. διαστάσεις 60x85x55) και ${packed.length === 1 ? "θέλει" : "θέλουν"} εξήγηση`, n: packed.length, samples: names(packed), rows: [], cols: packed,
    ignore: "Το είδος μπαίνει χωρίς αυτά τα στοιχεία", pre: false, fix: `Ή εξήγησέ ${packed.length === 1 ? "την" : "τες"} στο βήμα «Στήλες»`,
  });
  return out;
}

const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
/** Ένα προϊόν όπως βγαίνει από τη γραμμή του αρχείου (και από την προεπισκόπηση, όταν υπάρχει). Χωρίς κόστος αγοράς. */
export function prodOf(r: Row, p: Plan | undefined, name: { brand: (id: string) => string | undefined; category: (id: string) => string | undefined }): Prod {
  const rrp = t(r.rrp) ? parseMoney(r.rrp!) : null, cur = p?.card?.current ?? null;
  const [price, priceFrom] = p?.price ? [p.price.price, "από τον κανόνα τιμολόγησης"] : cur && cur > 0 ? [cur, "η τιμή που έχει ήδη στο site"] : rrp && rrp > 0 ? [rrp, "προτεινόμενη λιανική του αρχείου"] : [null, ""];
  return {
    rowNo: r.rowNo, title: t(p?.title) || t(r.fields.name) || t(r.fields.code) || t(r.fields.factoryCode) || `Γραμμή ${r.rowNo}`,
    brand: t(p?.card?.brand) || (r.brandId && name.brand(r.brandId)) || t(r.brandRaw), category: (r.categoryId && name.category(r.categoryId)) || t(p?.card?.category) || t(r.categoryRaw),
    price, priceFrom, images: [...new Set([...(p?.card?.images ?? []), ...(r.media?.image ?? [])])].slice(0, 6),
    desc: text(t(r.fields.descText) || t(r.fields.shortDesc)).slice(0, 700), specs: Object.entries({ ...r.specs, ...r.siteSpecs }).filter(([, v]) => t(v)).slice(0, 16),
    fresh: p ? p.mtrl == null : null, missing: NEEDS.filter((k) => !has(k, r, p)).map((k) => LABEL[k]), problem: p?.problem ?? null,
  };
}
