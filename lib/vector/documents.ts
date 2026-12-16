import "server-only";
import { pickDims } from "@/lib/catalog/dimensions";
import { createHash } from "node:crypto";
import { db } from "@/lib/db";
import { normalizeModel, specLines } from "@/lib/eprel/normalize";

/**
 * Το κείμενο που «διαβάζει» το LLM για κάθε προϊόν. Ένα έγγραφο ανά είδος,
 * γραμμένο σε φυσική γλώσσα ώστε η ερώτηση του πελάτη («ήσυχο πλυντήριο 9
 * κιλών για μικρό μπάνιο») να πέφτει κοντά του: μάρκα και όνομα, διαδρομή
 * κατηγορίας, περιγραφές, τι χαρακτηριστικά έχει ο τύπος προϊόντος,
 * διαστάσεις, εγγύηση, διαθεσιμότητα, και τα δηλωμένα στοιχεία του EPREL
 * όταν ο κωδικός εργοστασίου ταιριάζει με καταχώριση που έχουμε.
 *
 * v2: μπαίνουν και όσα ξέρει πια η βιτρίνα για το προϊόν — οι ΤΙΜΕΣ των χαρακτηριστικών του («Χωρητικότητα: 9 kg»),
 * οι ομογενοποιημένες διαστάσεις (εκ., Π × Υ × Β) και τα στοιχεία της ενεργειακής ετικέτας από την αντιστοίχιση
 * του EPREL. ΔΕΝ μπαίνουν τιμή και απόθεμα: αλλάζουν καθημερινά και θα ξαναπλήρωναν embedding κάθε φορά — αυτά τα
 * φιλτράρει ο Ερμής απευθείας στη βάση (lib/advisor/retrieve.ts). Όταν αλλάξει το κείμενο αλλάζει το hash και το
 * embedding ανανεώνεται μόνο του.
 */
export const DOC_VERSION = 3; // v3: + επίσημα χαρακτηριστικά από Icecat / ιστότοπο κατασκευαστή

const stripHtml = (s: string) => s.replace(/<(br|\/p|\/li|\/div|\/h\d)\s*\/?>/gi, "\n").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n").trim();
const cap = (s: string, n: number) => (s.length > n ? `${s.slice(0, n).replace(/\s+\S*$/, "")}…` : s);

export interface BuiltDoc { kind: "product"; refId: string; title: string; text: string; meta: Record<string, string | number | boolean | null>; hash: string }

export interface DocContext {
  brands: Map<number, string>; cat: Map<string, string>; groups: Map<number, { name: string; specs: string[] }>;
  eprel: Map<string, { cls: string | null; kwh: number | null; lines: string[] }>;
  /** ανά MTRL: ό,τι ξέρει η βιτρίνα για το προϊόν (φίλτρα με τιμές, διαστάσεις, γραμμές ενεργειακής ετικέτας) */
  shop: Map<string, { facets: string[]; dims: string | null; label: string[]; cls: string | null; /** επίσημα χαρακτηριστικά από Icecat / ιστότοπο κατασκευαστή */ official: string[]; /** κείμενο των banners του κατασκευαστή (απόδελτίωση) */ story: string[] }>;
  /** ανά κωδικό: οι τρεις προτάσεις «για ποιον είναι» (lib/vector/sales-text.ts)· λείπει όσο δεν έχουν γραφτεί */
  sales?: Map<string, string>;
}

/**
 * Τα κοινά για όλον τον κατάλογο (μικρά: μάρκες, κατηγορίες, ομάδες χαρακτηριστικών, EPREL).
 * Τα βαριά ανά προϊόν (χαρακτηριστικά, κείμενα κατασκευαστή, φίλτρα) τα φέρνει το `loadShopContext`
 * ανά σελίδα ειδών — μαζεμένα είναι ~90MB ωμά δεδομένα και γέμιζαν ένα γιγαμπάιτ μνήμης σε κάθε πέρασμα.
 */
export async function loadDocContext(): Promise<Omit<DocContext, "shop">> {
  const [brands, cats, groups, eprel] = await Promise.all([
    db.brand.findMany({ where: { s1Id: { not: null } }, select: { s1Id: true, name: true } }),
    db.s1WebCategory.findMany({ where: { missing: false } }),
    db.s1SpecGroup.findMany({ where: { missing: false }, include: { specs: { where: { missing: false, active: true }, orderBy: { code: "asc" }, select: { name: true } } } }),
    // Το EPREL μένει ολόκληρο: το κλειδί είναι ο κανονικοποιημένος κωδικός μοντέλου, οπότε δεν γίνεται
    // να το φιλτράρουμε με ακριβή αντιστοίχιση χωρίς να χαθούν γραμμές. Είναι και το μικρότερο (4,5MB).
    db.eprelProduct.findMany({ select: { modelIdentifier: true, energyClass: true, annualKwh: true, data: true } }),
  ]);
  return {
    brands: new Map(brands.map((b) => [Number(b.s1Id), b.name])),
    cat: new Map(cats.map((c) => [c.key, c.name])),
    groups: new Map(groups.map((g) => [g.s1Id, { name: g.name, specs: g.specs.map((s) => s.name) }])),
    eprel: new Map(eprel.map((e) => [normalizeModel(e.modelIdentifier), { cls: e.energyClass, kwh: e.annualKwh, lines: specLines(e.data).slice(0, 14).map((l) => `${l.label}: ${l.value}${l.unit ? ` ${l.unit}` : ""}`) }])),
  };
}

/**
 * Ό,τι ξέρει η βιτρίνα, ΜΟΝΟ για τα είδη που ζητήθηκαν. Διαβάζει πάντα τις ζωντανές γραμμές, χωρίς
 * ημερομηνίες και χωρίς «τι άλλαξε»: έτσι πιάνονται και οι αλλαγές που δεν περνούν από το SoftOne
 * (iSite, XML, χειροκίνητες). Το κλειδί `erpCode` είναι το MTRL, οπότε η αντιστοίχιση είναι ακριβής.
 */
export async function loadShopContext(codes: string[], source: "softone" | "softone-set" = "softone"): Promise<DocContext["shop"]> {
  const shop: DocContext["shop"] = new Map();
  if (!codes.length) return shop;
  const shopRows = await db.product.findMany({ where: { source, erpCode: { in: codes } }, select: {
    erpCode: true, energy: { select: { class: true } },
    facetValues: { orderBy: { facet: { sortNo: "asc" } }, select: { value: true, facet: { select: { label: true } } } },
    dimensions: { select: { source: true, w: true, h: true, d: true } },
    specs: { where: { source: { in: ["eprel", "icecat", "web"] } }, orderBy: { sortNo: "asc" }, select: { key: true, value: true, source: true } },
    sections: { where: { hidden: false }, orderBy: { sortNo: "asc" }, select: { title: true, subtitle: true, body: true, features: true } },
  } });
  for (const p of shopRows) {
    if (!p.erpCode) continue;
    const byFacet = new Map<string, string[]>();
    for (const v of p.facetValues) { const k = v.facet.label.replace(/\s*\([^)]*\)/, "").trim(); if (v.value !== "Όχι") byFacet.set(k, [...(byFacet.get(k) ?? []), v.value]); }
    const d = pickDims(p.dimensions);
    shop.set(p.erpCode, {
      facets: [...byFacet.entries()].map(([k, v]) => (v.length === 1 && v[0] === "Ναι" ? k : `${k}: ${v.join(", ")}`)),
      dims: d ? `πλάτος ${d.w} εκ., ύψος ${d.h} εκ., βάθος ${d.d} εκ.` : null,
      label: p.specs.filter((x) => x.source === "eprel").map((x) => `${x.key}: ${x.value}`), cls: p.energy?.class ?? null,
      official: p.specs.filter((x) => x.source !== "eprel").map((x) => `${x.key}: ${x.value}`),
      story: p.sections.map((s) => [s.title, s.subtitle, s.body, ...(Array.isArray(s.features) ? (s.features as { label?: string }[]).map((f) => f.label) : [])].filter(Boolean).join(" — ")),
    });
  }
  return shop;
}

type Item = Awaited<ReturnType<typeof db.s1Item.findMany>>[number];

/**
 * `as`: όταν το προϊόν που πουλάμε ΔΕΝ είναι το ίδιο το είδος αλλά ένα σετ του (κλιματιστικά: εσωτερική +
 * εξωτερική μονάδα, κωδικός «SET-626»). Το κείμενο βγαίνει από το κύριο είδος του σετ — όνομα, κατηγορία,
 * περιγραφές — με τα χαρακτηριστικά και την τιμή του ΣΕΤ, γιατί αυτό βλέπει και αγοράζει ο πελάτης.
 */
export function productDoc(it: Item, ctx: DocContext, model: string, as?: { refId: string; title: string; price: number | null }): BuiltDoc {
  const brand = it.manufacturerS1Id ? ctx.brands.get(it.manufacturerS1Id) ?? null : null;
  const c1 = it.webCat1 ? ctx.cat.get(`1:${it.webCat1}`) ?? null : null;
  const c2 = it.webCat1 && it.webCat2 ? ctx.cat.get(`2:${it.webCat1}:${it.webCat2}`) ?? null : null;
  const group = it.specGroupS1Id ? ctx.groups.get(it.specGroupS1Id) ?? null : null;
  const path = [c1, c2, group?.name].filter(Boolean).join(" › ");
  const ep = it.factoryCode ? ctx.eprel.get(normalizeModel(it.factoryCode)) ?? null : null;
  const sh = ctx.shop.get(as?.refId ?? String(it.mtrl)) ?? null;
  // «Για ποιον είναι» (lib/vector/sales-text.ts): μπαίνει ΑΜΕΣΩΣ μετά τον τίτλο, γιατί εκεί ταιριάζει
  // η ερώτηση του πελάτη — το υπόλοιπο έγγραφο είναι δελτίο κατασκευαστή.
  const pitch = ctx.sales?.get(as?.refId ?? String(it.mtrl)) ?? null;
  // Ο τίτλος που βλέπει ο πελάτης στο site (WEBNAME)· χωρίς αυτόν, μάρκα + όνομα ERP όπως πριν
  const title = as?.title?.trim() || it.webName?.trim() || [brand, it.name].filter(Boolean).join(" ");
  const lines = [
    title,
    pitch,
    path && `Κατηγορία: ${path}`,
    `Κωδικός: ${it.code}${it.factoryCode ? ` · μοντέλο κατασκευαστή ${it.factoryCode}` : ""}${it.barcode ? ` · barcode ${it.barcode}` : ""}`,
    it.webName?.trim() ? it.name : null, // το όνομα ERP κρατά κωδικούς και λέξεις (ίντσες, Smart, χρώμα) που δεν έχει η Περιγραφή για Web
    it.name2 && it.name2 !== it.name ? it.name2 : null,
    it.shortDesc && cap(stripHtml(it.shortDesc), 600),
    it.longDesc && cap(stripHtml(it.longDesc), 1800),
    group?.specs.length ? `Χαρακτηριστικά αυτού του τύπου προϊόντος: ${cap(group.specs.join(", "), 500)}` : null,
    sh?.facets.length ? `Τι έχει αυτό το προϊόν: ${cap(sh.facets.join(" · "), 700)}` : null,
    sh?.dims ? `Διαστάσεις: ${sh.dims}${it.weightKg ? ` Βάρος ${it.weightKg} κιλά.` : ""}` : it.widthCm && it.heightCm && it.lengthCm ? `Διαστάσεις: πλάτος ${it.widthCm} εκ., ύψος ${it.heightCm} εκ., βάθος ${it.lengthCm} εκ.${it.weightKg ? ` Βάρος ${it.weightKg} κιλά.` : ""}` : null,
    sh?.story.length ? `Από τον κατασκευαστή: ${cap(sh.story.join(" · "), 2000)}` : null,
    sh?.official.length ? `Επίσημα τεχνικά χαρακτηριστικά (κατασκευαστής): ${cap(sh.official.join(" · "), 2200)}` : null,
    sh?.label.length ? `Ενεργειακή ετικέτα (EPREL): ${sh.cls ? `κλάση ${sh.cls}. ` : ""}${sh.label.join(". ")}` : ep ? `Ενεργειακή ετικέτα EPREL: κλάση ${ep.cls ?? "—"}${ep.kwh ? `, ${ep.kwh} kWh τον χρόνο` : ""}. ${ep.lines.join(". ")}` : null,
    it.guaranteeMonths ? `Εγγύηση ${it.guaranteeMonths} μήνες${it.extWarranty ? ", με δυνατότητα επέκτασης εγγύησης" : ""}.` : it.extWarranty ? "Με δυνατότητα επέκτασης εγγύησης." : null,
  ].filter(Boolean) as string[];
  const text = lines.join("\n");
  const meta = { mtrl: it.mtrl, code: as?.refId ?? it.code, brand, brandS1Id: it.manufacturerS1Id, cat1: it.webCat1, cat2: it.webCat2, group: it.specGroupS1Id, price: as ? as.price : it.priceRetail, active: as ? true : it.active && !it.missing, hasEprel: !!ep, set: !!as };
  const hash = createHash("sha256").update(`${DOC_VERSION}|${model}|${text}`).digest("hex");
  return { kind: "product", refId: as?.refId ?? String(it.mtrl), title, text, meta, hash };
}
