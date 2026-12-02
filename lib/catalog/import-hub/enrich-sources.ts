import "server-only";
import { enrichFromIcecat } from "@/lib/catalog/enrich";
import { findInEprel } from "@/lib/catalog/eprel-match";
import { hasEprelKey } from "@/lib/eprel/client";
import { classLabel } from "@/lib/eprel/normalize";
import { db } from "@/lib/db";
import { loadGroups } from "@/lib/catalog/supplier-sheet";
import { loadLabelMemory } from "./spec-memory";
import { runEnrich, prefetchIcecat, type Cached, type EnrichDeps, type EnrichLimits, type EnrichOpts, type EnrichRow, type Enriched, type EprelHit } from "./enrich-sources-core";

export * from "./enrich-sources-core";

const CACHE_MS = 30 * 24 * 3600_000;

/** Η αναζήτηση με τις πραγματικές πηγές (Icecat, EPREL, cache της βάσης)· `deps` αντικαθιστούν όποια δοθούν. */
export async function enrichRows(rows: EnrichRow[], opts: EnrichOpts, deps?: Partial<EnrichDeps>, limits: EnrichLimits = {}): Promise<Map<string, Enriched>> {
  return runEnrich(rows, opts, { ...REAL, ...deps }, limits);
}

/** Icecat πριν την κατηγορία (τεκμήριο κατηγορίας) με την πραγματική πηγή — η απάντηση ξαναχρησιμοποιείται στη συμπλήρωση. */
export const prefetchIcecatRows = (rows: EnrichRow[], limits: { budgetMs: number; cap: number }) => prefetchIcecat(rows, REAL, limits);
/** Υπάρχοντα προϊόντα με πρόσφατη cache Icecat: η συμπλήρωση δεν ρωτά το Icecat γι' αυτά (άρα ούτε η κατηγορία). */
export const icecatCachedIds = async (ids: string[]): Promise<Set<string>> => new Set([...(ids.length ? await REAL.cached(ids) : new Map<string, Cached>())].filter(([, c]) => c.icecat).map(([id]) => id));

/** Οι πραγματικές πηγές. */
const REAL: EnrichDeps = {
  now: () => Date.now(),
  icecat: (p) => enrichFromIcecat(p),
  eprel: async (p, brand, groups) => {
    if (!hasEprelKey()) throw new Error("λείπει το κλειδί EPREL");
    const o = await findInEprel({ sku: p.sku, title: p.title }, p.model, brand, groups);
    return o.status === "matched" ? { status: "matched", model: String(o.raw.modelIdentifier ?? o.model ?? ""), energyClass: classLabel(o.raw.energyClass ?? null) } : { status: o.status, model: o.model };
  },
  groups: loadGroups,
  labelMemory: loadLabelMemory,
  /**
   * Icecat: ProductEnrichment (found/none) των τελευταίων 30 ημερών → χαρακτηριστικά από Spec(icecat), φωτογραφίες από τις
   * προτάσεις του Icecat. EPREL: έλεγχος των τελευταίων 30 ημερών, ή — όποτε κι αν έγινε — προϊόν ήδη δεμένο με καταχώριση
   * EPREL (τότε δεν ξαναδένεται).
   */
  cached: async (ids) => {
    const since = new Date(Date.now() - CACHE_MS);
    const [enr, specs, imgs, prods] = await Promise.all([
      db.productEnrichment.findMany({ where: { productId: { in: ids }, source: "icecat", checkedAt: { gte: since }, status: { in: ["found", "none"] } }, select: { productId: true, status: true } }),
      db.spec.findMany({ where: { productId: { in: ids }, source: "icecat" }, select: { productId: true, key: true, value: true } }),
      db.enrichSuggestion.findMany({ where: { productId: { in: ids }, source: "icecat", kind: "image", status: { not: "rejected" }, url: { not: null } }, select: { productId: true, url: true } }),
      db.product.findMany({
        where: { id: { in: ids }, OR: [{ eprelCheckedAt: { gte: since }, eprelStatus: { in: ["matched", "ambiguous", "none"] } }, { energy: { is: { eprelRegistrationNumber: { not: null } } } }] },
        select: { id: true, eprelStatus: true, modelCode: true, energy: { select: { class: true, source: true, eprelRegistrationNumber: true } } },
      }),
    ]);
    const out = new Map<string, Cached>();
    for (const x of enr) out.set(x.productId, { icecat: { status: x.status as "found" | "none", specs: specs.filter((s) => s.productId === x.productId), images: imgs.filter((i) => i.productId === x.productId).map((i) => i.url!) } });
    for (const p of prods) {
      const linked = !!p.energy?.eprelRegistrationNumber;
      const eprel: EprelHit = linked ? { status: "matched", model: p.modelCode, energyClass: p.energy!.class } : { status: p.eprelStatus as EprelHit["status"], model: p.modelCode, energyClass: p.energy?.source === "eprel" ? p.energy.class : null };
      out.set(p.id, { ...out.get(p.id), eprel });
    }
    return out;
  },
};
