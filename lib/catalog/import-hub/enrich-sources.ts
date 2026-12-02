import { matchLabels, matchValue, mergeSources, isEnergyKey, type Source, type SourcedSpecs } from "@/lib/data-import";
import { eprelGroupsFor } from "@/lib/catalog/energy-types";
import { mapLimit } from "./resolve-core";

/**
 * «Συμπλήρωση από Icecat και EPREL» στην εισαγωγή: για κάθε γραμμή φέρνει χαρακτηριστικά και φωτογραφίες από το Icecat και
 * την ενεργειακή κλάση από το EPREL, ήδη αντιστοιχισμένα στα χαρακτηριστικά της ομάδας. Τίποτα δεν γράφεται εδώ — οι
 * μηχανές εισαγωγής τα περνούν από τους ίδιους φρουρημένους writers με το αρχείο, και μόνο σε κενά (`fillFrom`).
 * Οι πραγματικές πηγές φορτώνονται μόνο όταν δεν δοθούν `deps` (τα tests δίνουν ψεύτικες — καμία κλήση δικτύου).
 */
export type EnrichOpts = { icecat: boolean; eprel: boolean };
export const ENRICH_DEFAULT: EnrichOpts = { icecat: true, eprel: true };
export const ENRICH_OFF: EnrichOpts = { icecat: false, eprel: false };
/** Όριο χρόνου της αναζήτησης στην προεπισκόπηση (το route έχει 300 s)· όσες γραμμές δεν προλάβουν γίνονται στην εκτέλεση */
export const ENRICH_PREVIEW_BUDGET_MS = 90_000;
/** Όριο χρόνου στην εκτέλεση μιας παρτίδας — μετά οι γραμμές περνούν χωρίς συμπλήρωση, με σημείωση */
export const ENRICH_APPLY_BUDGET_MS = 60_000;
export const ENRICH_ROW_CAP = 300;
const CONCURRENCY = 4;
const CACHE_MS = 30 * 24 * 3600_000;
export const LATER_NOTE = "Icecat/EPREL μετά την εκτέλεση";
export const SKIPPED_NOTE = "Icecat/EPREL: δεν έγινε (όριο χρόνου) — ξανατρέξε την εισαγωγή για να συμπληρωθεί";

export interface EnrichRow { key: string; ean: string | null; code: string; model: string | null; brand: string; title: string; groupS1Id: number | null; /** υπάρχον προϊόν: για την cache (ProductEnrichment / EPREL) */ productId?: string | null; /** το είδος έχει ήδη φωτογραφίες (ή τις φέρνει το αρχείο): του Icecat δεν προστίθενται */ hasImages?: boolean }
/** `later`: δεν έγινε ακόμη (όριο γραμμών ή χρόνου)· `eprelModel`: βρέθηκε ΤΩΡΑ στο EPREL (όχι από cache) — η ετικέτα δένεται στο προϊόν μετά την εκτέλεση */
export interface Enriched { layers: SourcedSpecs[]; images: string[]; notes: string[]; groupS1Id: number | null; eprelModel?: string; later?: boolean }

export type IcecatHit = { status: "found" | "none" | "failed"; specs: { key: string; value: string }[]; images?: string[]; error?: string };
export type EprelHit = { status: "matched" | "ambiguous" | "none"; model: string | null; energyClass?: string | null };
export type Cached = { icecat?: IcecatHit; eprel?: EprelHit };
export interface EnrichDeps {
  icecat(p: { ean: string | null; sku: string; modelCode: string | null; brand: string }): Promise<IcecatHit>;
  eprel(p: { sku: string; title: string; model: string | null }, brand: string, groups: string[]): Promise<EprelHit>;
  /** productId → ό,τι βρέθηκε τις τελευταίες 30 ημέρες (μόνο υπάρχοντα προϊόντα) */
  cached(productIds: string[]): Promise<Map<string, Cached>>;
  groups(ids: number[]): Promise<Map<number, { name: string; specs: { name: string }[] }>>;
  labelMemory(ids: number[]): Promise<Record<number, Record<string, string | "ignore">>>;
  now(): number;
}

/** Η επιλογή από το αίτημα (JSON `{icecat, eprel}`)· απουσία ή λάθος → και τα δύο ανοιχτά. */
export function parseEnrich(raw: unknown): EnrichOpts {
  let v: unknown = raw;
  if (typeof raw === "string") { try { v = JSON.parse(raw); } catch { v = null; } }
  if (!v || typeof v !== "object") return { ...ENRICH_DEFAULT };
  const o = v as Record<string, unknown>;
  return { icecat: o.icecat !== false, eprel: o.eprel !== false };
}

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 120);

export async function enrichRows(rows: EnrichRow[], opts: EnrichOpts, deps?: Partial<EnrichDeps>, limits: { budgetMs?: number; cap?: number; laterNote?: string } = {}): Promise<Map<string, Enriched>> {
  const out = new Map<string, Enriched>();
  if (!opts.icecat && !opts.eprel) return out;
  const d: EnrichDeps = { ...(await realDeps(deps)), ...deps } as EnrichDeps;
  const budget = limits.budgetMs ?? ENRICH_PREVIEW_BUDGET_MS, cap = limits.cap ?? ENRICH_ROW_CAP, later = limits.laterNote ?? LATER_NOTE;
  const t0 = d.now();
  const withGroup = rows.filter((r) => r.groupS1Id != null);
  const ids = [...new Set(withGroup.map((r) => r.groupS1Id!))];
  const pids = [...new Set(withGroup.slice(0, cap).map((r) => r.productId).filter((x): x is string => !!x))];
  const [groups, memory, cache] = await Promise.all([d.groups(ids), opts.icecat ? d.labelMemory(ids) : ({} as Record<number, Record<string, string | "ignore">>), pids.length ? d.cached(pids) : new Map<string, Cached>()]);
  const notReached = (r: EnrichRow) => out.set(r.key, { layers: [], images: [], notes: [later], groupS1Id: r.groupS1Id, later: true });
  for (const r of withGroup.slice(cap)) notReached(r);
  await mapLimit(withGroup.slice(0, cap), CONCURRENCY, async (r) => {
    // ο έλεγχος γίνεται πριν ξεκινήσει η γραμμή: όσες άρχισαν τελειώνουν
    if (d.now() - t0 > budget) { notReached(r); return; }
    const g = groups.get(r.groupS1Id!);
    if (!g) return;
    const c = r.productId ? cache.get(r.productId) : undefined;
    const e: Enriched = { layers: [], images: [], notes: [], groupS1Id: r.groupS1Id };
    if (opts.icecat) {
      try {
        const hit = c?.icecat ?? (await d.icecat({ ean: r.ean, sku: r.code, modelCode: r.model, brand: r.brand }));
        if (hit.status === "found") {
          const defs = g.specs.map((s) => ({ key: s.name, name: s.name }));
          const m = matchLabels(hit.specs.map((s) => ({ label: s.key, count: 1, samples: [s.value] })), defs, memory[r.groupS1Id!] ?? {});
          const specs: Record<string, string> = {};
          m.forEach((x, i) => { if (x.key && !(x.key in specs)) specs[x.key] = hit.specs[i].value; });
          const unmatched = m.filter((x) => !x.key).length;
          if (Object.keys(specs).length) e.layers.push({ source: "icecat", specs });
          e.images = r.hasImages ? [] : [...new Set(hit.images ?? [])].slice(0, 10);
          e.notes.push(`Icecat: ${Object.keys(specs).length} χαρακτηριστικά${e.images.length ? `, ${e.images.length} φωτογραφίες` : ""}${unmatched ? ` (${unmatched} χωρίς αντιστοίχιση στην ομάδα — αγνοούνται)` : ""}`);
        } else e.notes.push(hit.status === "failed" ? `Icecat: σφάλμα — ${hit.error ?? "δοκίμασε ξανά"}` : "Icecat: δεν βρέθηκε");
      } catch (err) { e.notes.push(`Icecat: σφάλμα — ${errText(err)}`); }
    }
    const eg = opts.eprel ? eprelGroupsFor(g.name) : null;
    if (eg) {
      try {
        const hit = c?.eprel ?? (await d.eprel({ sku: r.code, title: r.title, model: r.model }, r.brand, eg));
        if (hit.status === "matched") {
          const keys = g.specs.map((s) => s.name).filter(isEnergyKey);
          if (hit.energyClass && keys.length) e.layers.push({ source: "eprel", specs: Object.fromEntries(keys.map((k) => [k, hit.energyClass!])) });
          e.notes.push(`EPREL: βρέθηκε (μοντέλο ${hit.model ?? "—"})`);
          if (!c?.eprel && hit.model) e.eprelModel = hit.model;
        } else e.notes.push(hit.status === "ambiguous" ? "EPREL: διφορούμενο — έλεγξέ το" : "EPREL: δεν βρέθηκε");
      } catch (err) { e.notes.push(`EPREL: σφάλμα — ${errText(err)}`); }
    }
    out.set(r.key, e);
  });
  return out;
}

/**
 * Τι συμπληρώνεται σε μία γραμμή: μόνο χαρακτηριστικά της ομάδας που δεν έχουν τιμή ούτε στο είδος ούτε στο αρχείο, με την
 * τιμή ευθυγραμμισμένη στις επιλογές (όπως οι τιμές του αρχείου). `current`/`file`: με τα ονόματα της ομάδας.
 */
export function fillFrom(current: Record<string, string>, file: Record<string, string>, e: Enriched | undefined, defs: { name: string; code: number; options: { name: string }[] }[], valueMem: Record<number, Record<string, string>> = {}): { add: Record<string, string>; from: Record<string, Source>; warnings: string[] } {
  const add: Record<string, string> = {}, from: Record<string, Source> = {}, warnings: string[] = [];
  if (!e?.layers.length) return { add, from, warnings };
  const m = mergeSources(current, [{ source: "file", specs: file }, ...e.layers]);
  for (const def of defs) {
    const s = m.from[def.name];
    if (!s || s === "file") continue;
    const opts = def.options.map((o) => o.name);
    const v = opts.length ? matchValue(m.specs[def.name], opts, valueMem[def.code] ?? {}).option ?? m.specs[def.name] : m.specs[def.name];
    add[def.name] = v; from[def.name] = s;
  }
  for (const c of m.conflicts) warnings.push(`«${c.spec}»: το αρχείο γράφει «${c.file}», το EPREL «${c.eprel}» — κρατήθηκε η τιμή του αρχείου, έλεγξέ τη.`);
  return { add, from, warnings };
}

/** Οι πραγματικές πηγές — φορτώνονται μόνο όταν χρειάζονται (server). */
async function realDeps(given?: Partial<EnrichDeps>): Promise<Partial<EnrichDeps>> {
  const all: (keyof EnrichDeps)[] = ["icecat", "eprel", "cached", "groups", "labelMemory", "now"];
  if (given && all.every((k) => given[k])) return {};
  const [{ enrichFromIcecat }, { findInEprel }, { hasEprelKey }, { classLabel }, { db }, { loadGroups }, { loadLabelMemory }] = await Promise.all([
    import("@/lib/catalog/enrich"), import("@/lib/catalog/eprel-match"), import("@/lib/eprel/client"), import("@/lib/eprel/normalize"),
    import("@/lib/db"), import("@/lib/catalog/supplier-sheet"), import("./spec-memory"),
  ]);
  return {
    now: () => Date.now(),
    icecat: (p) => enrichFromIcecat(p),
    eprel: async (p, brand, groups) => {
      if (!hasEprelKey()) throw new Error("λείπει το κλειδί EPREL");
      const o = await findInEprel({ sku: p.sku, title: p.title }, p.model, brand, groups);
      return o.status === "matched" ? { status: "matched", model: String(o.raw.modelIdentifier ?? o.model ?? ""), energyClass: classLabel(o.raw.energyClass ?? null) } : { status: o.status, model: o.model };
    },
    groups: loadGroups,
    labelMemory: loadLabelMemory,
    cached: async (ids) => {
      const since = new Date(Date.now() - CACHE_MS);
      const [enr, specs, imgs, prods] = await Promise.all([
        db.productEnrichment.findMany({ where: { productId: { in: ids }, source: "icecat", checkedAt: { gte: since }, status: { in: ["found", "none"] } }, select: { productId: true, status: true } }),
        db.spec.findMany({ where: { productId: { in: ids }, source: "icecat" }, select: { productId: true, key: true, value: true } }),
        db.enrichSuggestion.findMany({ where: { productId: { in: ids }, source: "icecat", kind: "image", status: { not: "rejected" }, url: { not: null } }, select: { productId: true, url: true } }),
        db.product.findMany({ where: { id: { in: ids }, eprelCheckedAt: { gte: since }, eprelStatus: { in: ["matched", "ambiguous", "none"] } }, select: { id: true, eprelStatus: true, modelCode: true, energy: { select: { class: true, source: true } } } }),
      ]);
      const out = new Map<string, Cached>();
      for (const x of enr) out.set(x.productId, { icecat: { status: x.status as "found" | "none", specs: specs.filter((s) => s.productId === x.productId), images: imgs.filter((i) => i.productId === x.productId).map((i) => i.url!) } });
      for (const p of prods) out.set(p.id, { ...out.get(p.id), eprel: { status: p.eprelStatus as EprelHit["status"], model: p.modelCode, energyClass: p.energy?.source === "eprel" ? p.energy.class : null } });
      return out;
    },
  };
}
