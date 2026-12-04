import { matchLabels, matchValue, mergeSources, primaryEnergyKey, type LabelStat, type Source, type SourcedSpecs } from "@/lib/data-import";
import { eprelGroupsFor } from "@/lib/catalog/energy-types";
import { BATCH_CREATE_DEADLINE_MS } from "@/lib/softone/item-create-core";
import { mapLimit } from "./resolve-core";

/**
 * «Συμπλήρωση από Icecat και EPREL» στην εισαγωγή: για κάθε γραμμή φέρνει χαρακτηριστικά και φωτογραφίες από το Icecat και
 * την ενεργειακή κλάση από το EPREL, ήδη αντιστοιχισμένα στα χαρακτηριστικά της ομάδας. Τίποτα δεν γράφεται εδώ — οι
 * μηχανές εισαγωγής τα περνούν από τους ίδιους φρουρημένους writers με το αρχείο, και μόνο σε κενά (`fillFrom`).
 * Καθαρό module (επιλογές, όρια, λογική ανά γραμμή με εξαρτήσεις που δίνονται απ' έξω)· οι πραγματικές πηγές είναι στο
 * enrich-sources.ts (server). Τα tests δίνουν ψεύτικες — καμία κλήση δικτύου.
 */
export type EnrichOpts = { icecat: boolean; eprel: boolean };
export const ENRICH_DEFAULT: EnrichOpts = { icecat: true, eprel: true };
export const ENRICH_OFF: EnrichOpts = { icecat: false, eprel: false };
/** Όριο χρόνου της αναζήτησης στην προεπισκόπηση (το route έχει 300 s)· όσες γραμμές δεν προλάβουν γίνονται στην εκτέλεση */
export const ENRICH_PREVIEW_BUDGET_MS = 90_000;
/** Όριο χρόνου στην εκτέλεση μιας παρτίδας — μετά οι γραμμές περνούν χωρίς συμπλήρωση, με σημείωση */
export const ENRICH_APPLY_BUDGET_MS = 60_000;
export const ENRICH_ROW_CAP = 300;
/** Φωτογραφίες Icecat ανά γραμμή (κατεβαίνουν μία μία στην εκτέλεση) */
export const ENRICH_MAX_IMAGES = 4;
const CONCURRENCY = 4;
const CACHE_MS = 30 * 24 * 3600_000;
export const LATER_NOTE = "Icecat/EPREL μετά την εκτέλεση";
export const SKIPPED_NOTE = "Icecat/EPREL: δεν έγινε (όριο χρόνου) — ξανατρέξε την εισαγωγή για να συμπληρωθεί";

export interface EnrichRow { key: string; ean: string | null; code: string; model: string | null; brand: string; /** η μάρκα όπως στο αρχείο: δεύτερη δοκιμή στο Icecat αν η δική μας δεν βρει */ brandRaw?: string; title: string; groupS1Id: number | null; /** υπάρχον προϊόν: για την cache (ProductEnrichment / EPREL) */ productId?: string | null; /** το είδος έχει ήδη φωτογραφίες (ή τις φέρνει το αρχείο): του Icecat δεν προστίθενται */ hasImages?: boolean; /** η απάντηση Icecat που φέραμε ήδη (πριν την κατηγορία): δεν ξαναζητείται */ icecat?: IcecatHit }
/** `later`: δεν έγινε ακόμη (όριο γραμμών ή χρόνου)· `eprelModel`: βρέθηκε ΤΩΡΑ στο EPREL (όχι από cache) — η ετικέτα δένεται στο προϊόν μετά την εκτέλεση */
export interface Enriched { layers: SourcedSpecs[]; images: string[]; notes: string[]; /** ετικέτες Icecat που ο χρήστης έστειλε σε πεδίο του είδους (βάρος, εγγύηση, άξονες) — μετατρέπονται στον server */ fields?: { key: string; label: string; value: string }[]; groupS1Id: number | null; eprelModel?: string; later?: boolean; /** η κατηγορία του προϊόντος στο Icecat (τεκμήριο κατηγορίας) */ icecatCategory?: string; /** γραμμή χωρίς ομάδα: η απάντηση Icecat που φέραμε για την κατηγορία — η εκτέλεση δεν ξαναρωτά */ icecatHit?: IcecatHit; /** τα EAN του Icecat (γραμμή με ομάδα) */ icecatEans?: string[] }

export type IcecatHit = { status: "found" | "none" | "failed"; specs: { key: string; value: string }[]; images?: string[]; error?: string; category?: string; /** έγκυρα EAN του προϊόντος στο Icecat — για barcode που χάλασε από το Excel (`sciMatches`) */ eans?: string[] };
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

/**
 * Όριο χρόνου της συμπλήρωσης σε μια παρτίδα εκτέλεσης: έως 60 s και πάντα 30 s πριν από το όριο δημιουργίας της παρτίδας
 * (BATCH_CREATE_DEADLINE_MS από την έναρξη του αιτήματος). ≤ 0 → καμία αναζήτηση, οι γραμμές περνούν χωρίς συμπλήρωση.
 */
export const applyBudget = (startedAt: number, now = Date.now()) => Math.min(ENRICH_APPLY_BUDGET_MS, BATCH_CREATE_DEADLINE_MS - 30_000 - (now - startedAt));
/** Πέρασε το όριο δημιουργίας της παρτίδας: φωτογραφίες / ετικέτα EPREL μένουν για επόμενο τρέξιμο */
export const pastDeadline = (startedAt: number, now = Date.now()) => now - startedAt > BATCH_CREATE_DEADLINE_MS;
export const LATE_NOTE = "Φωτογραφίες/EPREL: δεν προλάβαμε — τρέξε ξανά τη συμπλήρωση";
/** Οι σημειώσεις που λένε ότι κάτι ΔΕΝ συμπληρώθηκε (όριο χρόνου, σφάλμα, δεν βρέθηκε, διφορούμενο) — φαίνονται στην εκτέλεση ως προειδοποιήσεις */
export const shortfalls = (notes: string[] | undefined) => (notes ?? []).filter((n) => !/^Icecat: \d+ χαρακτηριστικά/.test(n) && !/^EPREL: βρέθηκε/.test(n));

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 120);

/** `icecatMap`: οι αποφάσεις του βήματος «Χαρακτηριστικά» για ετικέτες του Icecat (ομάδα → ετικέτα → χαρακτηριστικό | "ignore"), πάνω από τη μνήμη */
export type EnrichLimits = { budgetMs?: number; cap?: number; laterNote?: string; icecatMap?: Record<number, Record<string, string>> };
/** Μόνο βέβαιο όνομα γεμίζει από το Icecat· «συνώνυμο» / «παρόμοιο» είναι πρόταση και θέλει έγκριση στο βήμα (`icecatMap`). */
const SURE_NAME = new Set(["memory", "exact", "alias"]);

/**
 * Η αναζήτηση για όλες τις γραμμές. Κάθε γραμμή «τρέχει» απέναντι στον χρόνο που μένει: όποια δεν τελειώσει μέσα στο όριο
 * (αργό EPREL, κλήση που κόλλησε) ή δεν ξεκίνησε, γίνεται `later` — το όριο δεσμεύει τον πραγματικό χρόνο, όχι μόνο την έναρξη.
 */
export async function runEnrich(rows: EnrichRow[], opts: EnrichOpts, d: EnrichDeps, limits: EnrichLimits = {}): Promise<Map<string, Enriched>> {
  const out = new Map<string, Enriched>();
  if (!opts.icecat && !opts.eprel) return out;
  const budget = limits.budgetMs ?? ENRICH_PREVIEW_BUDGET_MS, cap = limits.cap ?? ENRICH_ROW_CAP, later = limits.laterNote ?? LATER_NOTE;
  const t0 = d.now();
  const withGroup = rows.filter((r) => r.groupS1Id != null);
  const notReached = (r: EnrichRow) => out.set(r.key, { layers: [], images: [], notes: [later], groupS1Id: r.groupS1Id, later: true });
  if (budget <= 0) { for (const r of withGroup) notReached(r); return out; }
  const ids = [...new Set(withGroup.map((r) => r.groupS1Id!))];
  const pids = [...new Set(withGroup.slice(0, cap).map((r) => r.productId).filter((x): x is string => !!x))];
  const [groups, memory, cache] = await Promise.all([d.groups(ids), opts.icecat ? d.labelMemory(ids) : ({} as Record<number, Record<string, string | "ignore">>), pids.length ? d.cached(pids) : new Map<string, Cached>()]);
  for (const r of withGroup.slice(cap)) notReached(r);
  const one = async (r: EnrichRow): Promise<Enriched | undefined> => {
    const g = groups.get(r.groupS1Id!);
    if (!g) return undefined;
    const c = r.productId ? cache.get(r.productId) : undefined;
    const e: Enriched = { layers: [], images: [], notes: [], groupS1Id: r.groupS1Id };
    if (opts.icecat) {
      try {
        const hit = c?.icecat ?? r.icecat ?? (await askIcecat(d, r));
        if (hit.eans?.length) e.icecatEans = hit.eans;
        if (hit.status === "found") {
          if (hit.category) e.icecatCategory = hit.category;
          const defs = g.specs.map((s) => ({ key: s.name, name: s.name }));
          const m = matchLabels(hit.specs.map((s) => ({ label: s.key, count: 1, samples: [s.value] })), defs, { ...memory[r.groupS1Id!], ...limits.icecatMap?.[r.groupS1Id!] });
          const specs: Record<string, string> = {};
          const fields: NonNullable<Enriched["fields"]> = [];
          m.forEach((x, i) => {
            if (!x.key || !SURE_NAME.has(x.how)) return;
            // πεδίο του είδους: μόνο από απόφαση του βήματος (icecatMap / μνήμη)· η μετατροπή μονάδας γίνεται με τους μετατροπείς της μηχανής
            if (x.key.startsWith("field:")) { if (!fields.some((f) => f.key === x.key)) fields.push({ key: x.key, label: hit.specs[i].key, value: hit.specs[i].value }); }
            else if (!(x.key in specs)) specs[x.key] = hit.specs[i].value;
          });
          if (fields.length) e.fields = fields;
          const unmatched = m.filter((x) => !x.key || !SURE_NAME.has(x.how)).length;
          if (Object.keys(specs).length) e.layers.push({ source: "icecat", specs });
          e.images = r.hasImages ? [] : [...new Set(hit.images ?? [])].slice(0, ENRICH_MAX_IMAGES);
          e.notes.push(`Icecat: ${Object.keys(specs).length} χαρακτηριστικά${e.images.length ? `, ${e.images.length} φωτογραφίες` : ""}${unmatched ? ` (${unmatched} χωρίς αντιστοίχιση στην ομάδα — αγνοούνται)` : ""}`);
        } else e.notes.push(hit.status === "failed" ? `Icecat: σφάλμα — ${hit.error ?? "δοκίμασε ξανά"}` : "Icecat: δεν βρέθηκε");
      } catch (err) { e.notes.push(`Icecat: σφάλμα — ${errText(err)}`); }
    }
    const eg = opts.eprel ? eprelGroupsFor(g.name) : null;
    if (eg) {
      try {
        const hit = c?.eprel ?? (await d.eprel({ sku: r.code, title: r.title, model: r.model }, r.brand, eg));
        if (hit.status === "matched") {
          // μόνο το κύριο χαρακτηριστικό κλάσης (όχι «… SDR», «… στεγνώματος»)
          const key = primaryEnergyKey(g.specs.map((s) => s.name));
          if (hit.energyClass && key) e.layers.push({ source: "eprel", specs: { [key]: hit.energyClass } });
          e.notes.push(`EPREL: βρέθηκε (μοντέλο ${hit.model ?? "—"})`);
          if (!c?.eprel && hit.model) e.eprelModel = hit.model;
        } else e.notes.push(hit.status === "ambiguous" ? "EPREL: διφορούμενο — έλεγξέ το" : "EPREL: δεν βρέθηκε");
      } catch (err) { e.notes.push(`EPREL: σφάλμα — ${errText(err)}`); }
    }
    return e;
  };
  await raceBudget(withGroup.slice(0, cap), t0 + budget, d.now, one, (r, res) => { if (res) out.set(r.key, res); }, notReached);
  return out;
}

const icecatQuery = (r: EnrichRow) => ({ ean: r.ean, sku: r.code, modelCode: r.model, brand: r.brand });
/** Icecat με τη δική μας μάρκα· «δεν βρέθηκε» και άλλη γραφή στο αρχείο → μία ακόμη με τη γραφή του αρχείου (όπως ψάχνει το βήμα πριν την αντιστοίχιση). */
async function askIcecat(d: Pick<EnrichDeps, "icecat">, r: EnrichRow): Promise<IcecatHit> {
  const hit = await d.icecat(icecatQuery(r)), raw = r.brandRaw?.trim();
  return hit.status === "none" && raw && raw.toLowerCase() !== r.brand.trim().toLowerCase() ? d.icecat({ ...icecatQuery(r), brand: raw }) : hit;
}

/**
 * Κάθε στοιχείο «τρέχει» απέναντι στον χρόνο που μένει ως το `deadline`: όποιο δεν τελειώσει (κλήση που κόλλησε) ή δεν ξεκίνησε
 * γίνεται `late`. Η κλήση που έχασε συνεχίζει στο παρασκήνιο, αλλά το αποτέλεσμά της αγνοείται.
 */
async function raceBudget<T, R>(items: T[], deadline: number, now: () => number, run: (x: T) => Promise<R>, done: (x: T, r: R) => void, late: (x: T) => void): Promise<void> {
  await mapLimit(items, CONCURRENCY, async (x) => {
    const left = deadline - now();
    if (left <= 0) { late(x); return; }
    const LOST = Symbol("lost");
    let timer: ReturnType<typeof setTimeout> | undefined;
    const res = await Promise.race([run(x), new Promise<typeof LOST>((ok) => { timer = setTimeout(() => ok(LOST), left); })]);
    clearTimeout(timer);
    if (res === LOST) late(x); else done(x, res);
  });
}

/**
 * Icecat για γραμμές ΠΡΙΝ την κατηγορία (η κατηγορία του Icecat είναι τεκμήριο): μέσα στο ίδιο όριο χρόνου, έως `cap` γραμμές.
 * Η ίδια απάντηση περνά μετά στη συμπλήρωση (`EnrichRow.icecat`) — μία κλήση ανά γραμμή. Σφάλμα = απάντηση «failed».
 */
export async function prefetchIcecat(rows: EnrichRow[], d: Pick<EnrichDeps, "icecat" | "now">, limits: { budgetMs: number; cap: number }): Promise<{ hits: Map<string, IcecatHit>; late: string[] }> {
  const hits = new Map<string, IcecatHit>(), late: string[] = rows.slice(limits.cap).map((r) => r.key);
  const ask = async (r: EnrichRow): Promise<IcecatHit> => { try { return await askIcecat(d, r); } catch (e) { return { status: "failed", specs: [], error: errText(e) }; } };
  await raceBudget(rows.slice(0, limits.cap), d.now() + limits.budgetMs, d.now, ask, (r, h) => hits.set(r.key, h), (r) => late.push(r.key));
  return { hits, late };
}

/**
 * Τι συμπληρώνεται σε μία γραμμή: μόνο χαρακτηριστικά της ομάδας που δεν έχουν τιμή ούτε στο είδος ούτε στο αρχείο, με την
 * τιμή ευθυγραμμισμένη στις επιλογές (όπως οι τιμές του αρχείου). `current`/`file`: με τα ονόματα της ομάδας.
 */
/** `write`: η συνάρτηση που αποφασίζει την τιμή (στην εισαγωγή αρχείου: `specWrite`, ίδια με τις τιμές του αρχείου)· χωρίς αυτήν, μόνο οι επιλογές. */
export function fillFrom(current: Record<string, string>, file: Record<string, string>, e: Enriched | undefined, defs: { name: string; code: number; options: { name: string }[] }[], valueMem: Record<number, Record<string, string>> = {}, write?: (name: string, value: string) => string): { add: Record<string, string>; from: Record<string, Source>; warnings: string[] } {
  const add: Record<string, string> = {}, from: Record<string, Source> = {}, warnings: string[] = [];
  if (!e?.layers.length) return { add, from, warnings };
  const m = mergeSources(current, [{ source: "file", specs: file }, ...e.layers]);
  for (const def of defs) {
    const s = m.from[def.name];
    if (!s || s === "file") continue;
    const opts = def.options.map((o) => o.name);
    const v = write ? write(def.name, m.specs[def.name]) : opts.length ? matchValue(m.specs[def.name], opts, valueMem[def.code] ?? {}).option ?? m.specs[def.name] : m.specs[def.name];
    if (!v) continue; // «Αγνόηση» στον πίνακα «Τιμές»
    add[def.name] = v; from[def.name] = s;
  }
  for (const c of m.conflicts) warnings.push(`«${c.spec}»: το αρχείο γράφει «${c.file}», το EPREL «${c.eprel}» — κρατήθηκε η τιμή του αρχείου, έλεγξέ τη.`);
  return { add, from, warnings };
}


/** Έως `cap` γραμμές, εναλλάξ από κάθε ομάδα: με όριο, κάθε ομάδα παίρνει δείγμα (όχι μόνο οι πρώτες του αρχείου). */
export function sampleByGroup<T extends { groupS1Id: number | null }>(rows: T[], cap: number): T[] {
  const by = new Map<number | null, T[]>();
  for (const r of rows) { const l = by.get(r.groupS1Id); if (l) l.push(r); else by.set(r.groupS1Id, [r]); }
  const lists = [...by.values()], out: T[] = [];
  for (let i = 0; out.length < Math.min(cap, rows.length); i++) for (const l of lists) if (i < l.length && out.length < cap) out.push(l[i]);
  return out;
}

/** Οι ετικέτες του Icecat μιας ομάδας: σε πόσα είδη βρέθηκε η καθεμία, έως `samples` διαφορετικές τιμές — όπως οι ετικέτες του κελιού. */
export function icecatLabels(hits: IcecatHit[], samples = 30): LabelStat[] {
  const m = new Map<string, LabelStat>();
  for (const h of hits) {
    if (h.status !== "found") continue;
    const seen = new Set<string>();
    for (const { key, value } of h.specs) {
      const st = m.get(key) ?? { label: key, count: 0, samples: [] };
      if (!seen.has(key)) { st.count++; seen.add(key); }
      if (value && st.samples.length < samples && !st.samples.includes(value)) st.samples.push(value);
      m.set(key, st);
    }
  }
  return [...m.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}
