import "server-only";
import { shouldRecheck } from "@/lib/catalog/xml-import/check-core";
import { normPolicy } from "@/lib/catalog/xml-import/policy-core";
import { db } from "@/lib/db";
import { MAX_FEED_BYTES } from "@/lib/catalog/xml-import/download";
import { feedBytes, setSnapshotProducts } from "@/lib/catalog/xml-import/snapshot";
import { clampMinFetch } from "@/lib/catalog/xml-import/cache-core";
import { UserError, configToSaved, configForHeaders, type MappingConfig, type SavedConfig, type Target } from "@/lib/catalog/foreign-import/core";
import { parseFeed, CATEGORY_PAIR, type ParsedFeed } from "@/lib/catalog/xml-import/parse-core";
import { sheetsToFeed } from "@/lib/catalog/xml-import/parse-table";
import { deliveryInfo, feedFormat, isDelivery } from "@/lib/catalog/xml-import/source-core";
import { resolveKey, rowKeyOf, type KeyCols, type RowKey } from "@/lib/catalog/xml-import/keys-core";
import { mergeDelivery } from "@/lib/suppliers/folder-core";
import { eanVariants } from "@/lib/data-import/values";
import { readWorkbook } from "@/lib/catalog/foreign-import/read";
import { applyTransform, type Transform, type PriceMode } from "@/lib/catalog/xml-import/transform-core";
import { diffItems, type Diff } from "@/lib/catalog/xml-import/diff-core";
import { statusFor } from "@/lib/catalog/xml-import/skip-core";

/**
 * Το feed ενός προμηθευτή: έλεγχος, αποθήκευση αντιστοίχισης, φόρτωση σε `SupplierFeedItem`, και λίστα με φίλτρα.
 *
 * Η αντιστοίχιση αποθηκεύεται με κλειδί **κανονικοποιημένη επικεφαλίδα** (υπάρχον `configToSaved`), ώστε να ισχύει
 * ακόμη κι αν ο προμηθευτής αλλάξει τη σειρά των tags. Το ίδιο και οι μετατροπές μονάδων.
 *
 * Σε κάθε τρέξιμο το `payload` ξαναγράφεται, τα `edits` του χρήστη **δεν αγγίζονται ποτέ**, και προϊόν που δεν ήρθε
 * σημαίνεται `gone` — χωρίς καμία επίπτωση στα δικά μας προϊόντα.
 */

export { MAX_FEED_BYTES };
const CHUNK = 500;

export interface FeedConfig {
  /** στήλες με κλειδί επικεφαλίδας (όπως το αποθηκεύει το `configToSaved`) */
  saved: SavedConfig;
  /** η σειρά των επικεφαλίδων όπως τη δούλεψε ο χρήστης — η ουρά ξαναχτίζει τον πίνακα από τα payload με αυτή */
  headers: string[];
  /** μετατροπή μονάδας ανά επικεφαλίδα */
  transforms: Record<string, Transform>;
  /**
   * Οι επικεφαλίδες που ο χρήστης άφησε ρητά «Αγνόηση». Το `configToSaved` κρατά μόνο τις στήλες που έχουν στόχο, άρα
   * χωρίς αυτό η «αγνόηση» δεν θα ήταν απόφαση: στο επόμενο άνοιγμα της αντιστοίχισης η στήλη θα ξαναρωτιόταν — και
   * μάλιστα στο AI.
   */
  ignored?: string[];
  /**
   * Μάρκες του προμηθευτή που ο χρήστης αποφάσισε να ΜΗΝ εισάγει. Τα προϊόντα τους φορτώνονται (για να φαίνεται τι
   * αφήνουμε απ' έξω) αλλά δεν μπαίνουν ποτέ στην ουρά.
   */
  skipBrands?: string[];
  /**
   * `true` = μπαίνουν στην εισαγωγή ΚΑΙ τα υπάρχοντα είδη που έχουν «Εξαίρεση Web» στο SoftOne. Εξ ορισμού μένουν έξω
   * (παραλείπονται): δεν ανεβαίνουν στο site, άρα φωτογραφίες και περιεχόμενο γι' αυτά είναι δουλειά χωρίς αποτέλεσμα.
   */
  withWebExcluded?: boolean;
  /**
   * Από ποια παράδοση ήρθε κάθε στήλη (ανά επικεφαλίδα: αρχείο + ημερομηνία). Ο φάκελος του προμηθευτή το δείχνει στη
   * γραμμή («η τιμή ήρθε από timokatalogos.xlsx, 22/12») — βλ. `lib/suppliers/folder-core`.
   */
  sources?: Record<string, { file: string; at: string }>;
  priceMode: PriceMode;
  toSoftone: boolean;
}

export interface Inspection {
  counts: ReturnType<typeof parseFeed>["counts"];
  headers: string[];
  /** το πρώτο προϊόν ακατέργαστο, μόνο τα μη κενά — ο χρήστης το βλέπει πριν δεσμευτεί */
  sample: Record<string, string>;
  bytes: number;
}

/**
 * Από πού έρχονται τα bytes του feed. Εξ ορισμού από το **αποθηκευμένο XML** της τελευταίας λήψης (`FeedSnapshot`),
 * και μόνο αν δεν υπάρχει γίνεται λήψη: ο προμηθευτής βάζει όριο (ο δοκιμασμένος: 2 λήψεις την ώρα) και τα βήματα του
 * οδηγού θέλουν πολλές φορές τα ίδια bytes. Η παράμετρος υπάρχει ώστε ο καλών να ζητήσει ρητά νέα λήψη — και για να
 * ελέγχεται η φόρτωση χωρίς δίκτυο.
 */
export type FeedSource = (url: string) => Promise<Buffer>;

/** Η προεπιλεγμένη πηγή: ό,τι έχουμε αποθηκευμένο, αλλιώς λήψη. */
export const storedOrDownload: FeedSource = async (url) => (await feedBytes(url, { intent: "reuse" })).bytes;

/**
 * **Τα bytes μιας πηγής → ο εικονικός πίνακας.** XML και Keyvoto τα διαβάζει ο `parseFeed`· μια παράδοση αρχείου
 * (xlsx/csv) ο ίδιος αναγνώστης φύλλων με το Κέντρο εισαγωγής. Από εδώ και κάτω η μηχανή του feed δεν ξέρει, και δεν
 * χρειάζεται να ξέρει, από πού ήρθαν τα προϊόντα.
 */
export async function parseSource(bytes: Buffer, url: string): Promise<ParsedFeed> {
  const d = deliveryInfo(url);
  if (!d) return parseFeed(bytes);
  const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  return sheetsToFeed((await readWorkbook(buf, d.fileName)).sheets);
}

/** Βήμα ②: τι περιέχει το feed, χωρίς να αποθηκευτεί τίποτα. */
export async function inspectFeed(url: string, source: FeedSource = storedOrDownload): Promise<Inspection> {
  const bytes = await source(url);
  const parsed = await parseSource(bytes, url);
  if (!parsed.counts.products) throw new UserError(deliveryInfo(url) ? "Το αρχείο ανέβηκε αλλά δεν βρέθηκε κανένα προϊόν μέσα του." : "Το feed κατέβηκε αλλά δεν βρέθηκε κανένα προϊόν μέσα του.");
  const sample: Record<string, string> = {};
  parsed.headers.forEach((h, i) => { const v = parsed.matrix[1]?.[i]; if (v) sample[h] = v; });
  return { counts: parsed.counts, headers: parsed.headers, sample, bytes: bytes.length };
}

/** Βήμα ③ → αποθήκευση: η αντιστοίχιση με δείκτες γίνεται αντιστοίχιση με επικεφαλίδες. Υπάρχον feed του προμηθευτή ενημερώνεται. */
export async function saveFeed(
  supplierId: string,
  url: string,
  input: { config: MappingConfig; headers: string[]; transforms: Record<string, Transform>; priceMode: PriceMode; toSoftone: boolean; minFetchMin?: number; skipBrands?: string[] },
  staffId: string | null,
): Promise<string> {
  const supplier = await db.supplier.findUnique({ where: { id: supplierId }, select: { id: true } });
  if (!supplier) throw new UserError("Ο προμηθευτής δεν βρέθηκε — ξανακάνε αναζήτηση.");
  const cfg: FeedConfig = {
    saved: configToSaved(input.config, input.headers),
    headers: input.headers,
    transforms: input.transforms,
    ignored: input.headers.filter((_, i) => { const t = input.config.columns[i]; return !t || t.kind === "ignore"; }),
    skipBrands: input.skipBrands ?? [],
    priceMode: input.priceMode,
    toSoftone: input.toSoftone,
  };
  const minFetchMin = clampMinFetch(input.minFetchMin ?? 30);
  const format = feedFormat(url);
  // Ένα feed ανά προμηθευτή ΚΑΙ ανά πηγή: ο ίδιος προμηθευτής μπορεί να έχει XML και Keyvoto χωρίς να πατά το ένα το άλλο.
  const existing = await db.supplierFeed.findFirst({ where: { supplierId, format }, orderBy: { createdAt: "desc" }, select: { id: true, config: true } });
  // ο χάρτης διαθεσιμότητας ρυθμίζεται χωριστά (βήμα ①) — μια νέα αντιστοίχιση στηλών δεν τον σβήνει
  const keptAvail = existing ? cfgOf(existing.config).saved.availMap : undefined;
  if (!cfg.saved.availMap && keptAvail && Object.keys(keptAvail).length) cfg.saved.availMap = keptAvail;
  // το ίδιο και η απόφαση για τα είδη με «Εξαίρεση Web» (ορίζεται στη λίστα)
  if (existing && cfgOf(existing.config).withWebExcluded) cfg.withWebExcluded = true;
  // …και η προέλευση των στηλών: νέα αντιστοίχιση δεν σημαίνει ότι ξεχνάμε ποιο αρχείο έφερε τι
  const keptSources = existing ? cfgOf(existing.config).sources : undefined;
  if (keptSources && Object.keys(keptSources).length) cfg.sources = keptSources;
  if (existing) {
    await db.supplierFeed.update({ where: { id: existing.id }, data: { url, config: cfg as object, priceMode: cfg.priceMode, toSoftone: cfg.toSoftone, minFetchMin } });
    return existing.id;
  }
  const feed = await db.supplierFeed.create({ data: { supplierId, url, format, config: cfg as object, priceMode: cfg.priceMode, toSoftone: cfg.toSoftone, minFetchMin, createdById: staffId }, select: { id: true } });
  return feed.id;
}

/** Κενή αντιστοίχιση: feed που σώθηκε από το βήμα ① έχει μόνο διεύθυνση. */
const EMPTY_CFG: FeedConfig = {
  saved: { columns: {}, brandMap: {}, categoryMap: {} },
  headers: [], transforms: {}, priceMode: "cost", toSoftone: false, ignored: [], skipBrands: [],
};

/** Η αντιστοίχιση όπως τη βρίσκει ο υπόλοιπος κώδικας: ποτέ `undefined` πεδία, ακόμη κι αν το feed δεν έχει ρυθμιστεί. */
export function cfgOf(raw: unknown): FeedConfig {
  const c = (raw ?? {}) as Partial<FeedConfig>;
  return {
    ...EMPTY_CFG,
    ...c,
    saved: { ...EMPTY_CFG.saved, ...(c.saved ?? {}) },
    headers: c.headers ?? [],
    transforms: c.transforms ?? {},
  };
}

export async function loadFeed(feedId: string) {
  const feed = await db.supplierFeed.findUnique({ where: { id: feedId }, select: { id: true, url: true, config: true, priceMode: true, toSoftone: true, minFetchMin: true, active: true, updatePolicy: true, supplier: { select: { id: true, name: true, code: true } } } });
  if (!feed) throw new UserError("Το feed δεν βρέθηκε.");
  return { ...feed, cfg: cfgOf(feed.config), policy: normPolicy(feed.updatePolicy) };
}

/** Έχει περάσει ο χρήστης την αντιστοίχιση; (feed που σώθηκε μόνο ως διεύθυνση, όχι) */
export const isMapped = (cfg: FeedConfig) => (cfg.headers ?? []).length > 0;

/** Η επικεφαλίδα της στήλης με έναν ρόλο (κόστος, λιανική, όνομα), ή null αν καμία στήλη δεν έχει οριστεί έτσι. */
export function headerFor(cfg: FeedConfig, is: (t: Target) => boolean): string | null {
  const headers = cfg.headers ?? [], hit = Object.entries(configForHeaders(cfg.saved, headers).columns).find(([, t]) => is(t));
  return hit ? headers[Number(hit[0])] ?? null : null;
}

/**
 * Βήμα ①: αποθήκευση **μόνο της διεύθυνσης** ενός προμηθευτή, χωρίς να περάσει ο χρήστης την αντιστοίχιση. Η
 * αντιστοίχιση, αν υπάρχει ήδη, δεν αγγίζεται — εκτός αν αλλάξει η διεύθυνση, οπότε οι φορτωμένες γραμμές αφορούν
 * άλλο feed και σβήνουν (αλλιώς η λίστα θα έδειχνε προϊόντα που δεν ήρθαν ποτέ από αυτή τη διεύθυνση).
 */
export async function saveFeedUrl(supplierId: string, url: string, staffId: string | null): Promise<{ feedId: string; cleared: number }> {
  const u = url.trim();
  const format = feedFormat(u);
  if (format === "xml" && !/^https?:\/\//i.test(u)) throw new UserError("Η διεύθυνση πρέπει να ξεκινά με https:// — όπως τη δίνει ο προμηθευτής.");
  const supplier = await db.supplier.findUnique({ where: { id: supplierId }, select: { id: true } });
  if (!supplier) throw new UserError("Ο προμηθευτής δεν βρέθηκε — ξανακάνε αναζήτηση.");
  const existing = await db.supplierFeed.findFirst({ where: { supplierId, format }, orderBy: { createdAt: "desc" }, select: { id: true, url: true } });
  if (!existing) {
    const feed = await db.supplierFeed.create({ data: { supplierId, url: u, format, config: {}, createdById: staffId }, select: { id: true } });
    return { feedId: feed.id, cleared: 0 };
  }
  let cleared = 0;
  if (existing.url !== u) {
    const r = await db.supplierFeedItem.deleteMany({ where: { feedId: existing.id } });
    cleared = r.count;
    await db.supplierFeed.update({ where: { id: existing.id }, data: { url: u, lastRunAt: null, lastCount: null } });
  } else {
    await db.supplierFeed.update({ where: { id: existing.id }, data: { url: u } });
  }
  return { feedId: existing.id, cleared };
}

/** Ο διακόπτης του feed: ανενεργό σημαίνει «μένει εκεί, αλλά δεν τρέχει». */
export async function setFeedActive(feedId: string, active: boolean): Promise<void> {
  const feed = await db.supplierFeed.findUnique({ where: { id: feedId }, select: { id: true } });
  if (!feed) throw new UserError("Το feed δεν βρέθηκε.");
  await db.supplierFeed.update({ where: { id: feedId }, data: { active } });
}

/** Ποια στήλη κρατά τι, για ΑΥΤΕΣ τις επικεφαλίδες. */
function roles(cfg: FeedConfig, headers: string[]) {
  const config = configForHeaders(cfg.saved, headers);
  const is = (t: Target | undefined, kind: Target["kind"]) => t?.kind === kind;
  const idx = (pred: (t: Target) => boolean) => Object.entries(config.columns).filter(([, t]) => pred(t)).map(([i]) => Number(i)).sort((a, b) => a - b);
  const field = (key: string) => idx((t) => is(t, "field") && (t as { key: string }).key === key)[0] ?? -1;
  const keys: KeyCols = {
    code: field("code") >= 0 ? field("code") : headers.indexOf("SKU"),
    barcode: field("barcode"),
    mtrl: field("mtrl"),
  };
  return {
    config,
    keys,
    sku: keys.code,
    images: idx((t) => is(t, "media") && (t as { type: string }).type === "image"),
    category: idx((t) => is(t, "category"))[0] ?? headers.indexOf(CATEGORY_PAIR),
    brand: idx((t) => is(t, "brand"))[0] ?? -1,
  };
}

/**
 * Προσωρινά κλειδιά (`b:` / `m:`) → ο κωδικός μας, με το πολύ δύο ερωτήσεις στον καθρέφτη. Αρχείο που έχει τον κωδικό
 * μας σε κάθε γραμμή — η συνηθισμένη περίπτωση — δεν ρωτά τίποτα.
 */
async function mirrorKeys(keys: RowKey[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const bars = [...new Set(keys.filter((k) => k.lookup?.kind === "barcode").map((k) => k.lookup!.value))];
  const mtrls = [...new Set(keys.filter((k) => k.lookup?.kind === "mtrl").map((k) => Number(k.lookup!.value)).filter((n) => n > 0))];
  for (let i = 0; i < mtrls.length; i += CHUNK * 10) {
    for (const it of await db.s1Item.findMany({ where: { mtrl: { in: mtrls.slice(i, i + CHUNK * 10) }, missing: false }, select: { mtrl: true, code: true } })) out.set(`m:${it.mtrl}`, it.code.trim());
  }
  // Κάθε γραφή του EAN (με ή χωρίς μηδενικά μπροστά) δείχνει στο ίδιο κλειδί: ο προμηθευτής γράφει EAN-13, εμείς ίσως GTIN-14.
  const spell = new Map<string, string>();
  for (const b of bars) for (const v of eanVariants(b).length ? eanVariants(b) : [b]) spell.set(v, b);
  const vals = [...spell.keys()];
  for (let i = 0; i < vals.length; i += CHUNK * 10) {
    for (const it of await db.s1Item.findMany({ where: { barcode: { in: vals.slice(i, i + CHUNK * 10) }, missing: false }, select: { barcode: true, code: true } })) {
      const k = spell.get((it.barcode ?? "").trim());
      if (k && !out.has(`b:${k}`)) out.set(`b:${k}`, it.code.trim());
    }
  }
  return out;
}

/**
 * Μπορεί μια παράδοση να τρέξει μόνη της; Η αποθηκευμένη αντιστοίχιση είναι με κλειδί επικεφαλίδας, οπότε το ερώτημα
 * είναι αν καλύπτει **αυτές** τις επικεφαλίδες και αν δίνει κλειδί γραμμής. Αλλιώς ο οδηγός ανοίγει το βήμα στηλών.
 */
export function mappedFor(cfg: FeedConfig, headers: string[]): boolean {
  if (!isMapped(cfg)) return false;
  const k = roles(cfg, headers).keys;
  return k.code >= 0 || k.barcode >= 0 || k.mtrl >= 0;
}

export interface RunResult {
  /** από τα `skipped`: όσα παραλείπονται επειδή το είδος τους έχει «Εξαίρεση Web» στο SoftOne */
  webExcluded?: number;
  total: number;
  counts: Record<Diff, number>;
  problems: number;
  /** πόσα προϊόντα του feed είχαν διορθώσεις που συγκρούονται με τη νέα τιμή */
  conflicts: number;
  /** πόσα προϊόντα παραλείπονται επειδή η μάρκα τους δεν εισάγεται */
  skipped: number;
}

/**
 * Κατέβασμα → ανάγνωση → μετατροπές → diff → αποθήκευση. Καμία επαφή με SoftOne και κανένα κατέβασμα φωτογραφίας:
 * αυτά γίνονται στην ουρά εισαγωγής, αφού ο χρήστης ελέγξει τη λίστα.
 */
/**
 * **Κάθε τρέξιμο αφήνει πίσω του αδιάβαστες γραμμές.** Οι καινούργιες δεν έχουν έλεγχο και οι αλλαγμένες έχουν
 * παλιό, οπότε μένουν έξω από κάθε εφαρμογή χωρίς να το λέει κανείς (στον ESTIA: έλεγχος 10/11, τρέξιμο 19/12,
 * 472 γραμμές στον αέρα). Εδώ ο έλεγχος ξαναμπαίνει σε λειτουργία και ο scheduler («xml-feeds») τον συνεχίζει σε
 * κομμάτια. Το `checkAt` ΔΕΝ αλλάζει: έτσι ρωτιούνται μόνο οι αδιάβαστες, όχι όλο το feed ξανά.
 *
 * Προϋπόθεση ο χρήστης να έχει τρέξει έλεγχο έστω μία φορά — η πολιτική ενημέρωσης και ο τρόπος τιμής είναι δικές
 * του αποφάσεις και δεν τις παίρνουμε εμείς.
 */
async function recheckAfterRun(feedId: string, rows: number): Promise<void> {
  if (!rows) return;
  const f = await db.supplierFeed.findUnique({ where: { id: feedId }, select: { checkAt: true, checkStatus: true, updatePolicy: true } });
  if (!f || !shouldRecheck({ rows, checkAt: f.checkAt, checkStatus: f.checkStatus, hasPolicy: !!f.updatePolicy })) return;
  await db.supplierFeed.update({
    where: { id: feedId },
    data: { checkStatus: "running", checkMessage: `Ο έλεγχος ξεκίνησε μόνος του για ${rows.toLocaleString("el-GR")} ${rows === 1 ? "γραμμή που ήρθε ή άλλαξε" : "γραμμές που ήρθαν ή άλλαξαν"} σε αυτό το τρέξιμο.` },
  });
}

export async function runFeed(feedId: string, source: FeedSource = storedOrDownload): Promise<RunResult> {
  const feed = await loadFeed(feedId);
  if (!feed.active) throw new UserError("Το feed αυτού του προμηθευτή είναι ανενεργό. Ενεργοποίησέ το από το πρώτο βήμα για να τρέξει.");
  if (!isMapped(feed.cfg)) throw new UserError("Το feed έχει μόνο διεύθυνση — πέρασε πρώτα την αντιστοίχιση («Ρύθμισε την αντιστοίχιση»).");
  const parsed = await parseSource(await source(feed.url), feed.url);
  if (!parsed.counts.products) throw new UserError(deliveryInfo(feed.url) ? "Το αρχείο δεν έχει προϊόντα." : "Το feed δεν έχει προϊόντα.");
  await setSnapshotProducts(feed.url, parsed.counts.products);
  const { headers, matrix } = parsed;
  const r = roles(feed.cfg, headers);

  // Μετατροπές μονάδων ανά στήλη, πριν από οτιδήποτε άλλο — η υπάρχουσα μηχανή δεν τις μαθαίνει ποτέ.
  const tr = headers.map((h) => feed.cfg.transforms[h] ?? "none");
  // Κλειδί ανά γραμμή (κωδικός → barcode → MTRL) πριν από τα payload: έτσι δύο αρχεία του ίδιου προμηθευτή με
  // διαφορετικό κλειδί πέφτουν στην ίδια γραμμή της λίστας αντί να φτιάχνουν δεύτερη.
  // ΜΟΝΟ για παραδόσεις αρχείων: ένα υπάρχον XML/PIM feed κρατά το κλειδί που έχει σήμερα, αλλιώς οι φορτωμένες
  // γραμμές του (με τις διορθώσεις του χρήστη πάνω τους) θα φαίνονταν ξαφνικά «gone» και θα ξαναγράφονταν από την αρχή.
  const keyCols = isDelivery(feed.url) ? r.keys : { ...r.keys, barcode: -1, mtrl: -1 };
  const rowKeys = matrix.slice(1).map((row) => rowKeyOf(row, keyCols));
  const mirrored = await mirrorKeys(rowKeys);
  const incoming = matrix.slice(1).map((row, n) => {
    const payload: Record<string, string> = {};
    headers.forEach((h, i) => { const v = tr[i] === "none" ? row[i] : applyTransform(row[i], tr[i]); if (v) payload[h] = v; });
    return {
      sku: resolveKey(rowKeys[n], mirrored),
      payload,
      pos: n + 1,
      images: r.images.map((i) => row[i]).filter(Boolean),
      brand: (r.brand >= 0 ? row[r.brand] : "")?.trim() ?? "",
    };
  });

  const existing = await db.supplierFeedItem.findMany({ where: { feedId }, select: { id: true, sku: true, payload: true, edits: true, status: true } });
  const skipSet = new Set((feed.cfg.skipBrands ?? []).map((b) => b.trim()).filter(Boolean));
  // Υπάρχοντα είδη με «Εξαίρεση Web» στο SoftOne (καθρέφτης, μόνο ανάγνωση): παραλείπονται, εκτός αν ο χρήστης τα ζήτησε
  const webExcluded = new Set<string>();
  if (!feed.cfg.withWebExcluded) {
    const skus = [...new Set(incoming.map((x) => x.sku.trim()).filter(Boolean))];
    for (let i = 0; i < skus.length; i += 5000) for (const x of await db.s1Item.findMany({ where: { code: { in: skus.slice(i, i + 5000) }, missing: false, webExcluded: true }, select: { code: true } })) webExcluded.add(x.code.trim());
  }
  const bySku = new Map(existing.map((e) => [e.sku, e]));
  // Παράδοση αρχείου: κάθε αρχείο φέρνει ΜΕΡΟΣ των στηλών (σήμερα τιμές, αύριο φωτογραφίες). Ό,τι δεν φέρνει μένει από
  // την προηγούμενη παράδοση — αλλιώς το δεύτερο αρχείο θα έσβηνε ό,τι έφερε το πρώτο. Τα XML/PIM feeds φέρνουν ολόκληρο
  // τον κατάλογο σε κάθε τρέξιμο, οπότε εκεί η παράλειψη μιας στήλης ΠΡΕΠΕΙ να σβήνει.
  if (isDelivery(feed.url)) for (const it of incoming) { const was = bySku.get(it.sku); if (was) it.payload = mergeDelivery((was.payload ?? {}) as Record<string, string>, it.payload); }
  const rows = diffItems(incoming.map(({ sku, payload, pos }) => ({ sku, payload, pos })), existing.map((e) => ({ sku: e.sku, payload: (e.payload ?? {}) as Record<string, string> })));
  const incBySku = new Map<string, (typeof incoming)[number]>();
  incoming.forEach((it, n) => { const k = it.sku.trim() || `#${n + 1}`; if (!incBySku.has(k)) incBySku.set(k, it); });

  const counts: Record<Diff, number> = { new: 0, changed: 0, same: 0, gone: 0 };
  let problems = 0, conflicts = 0, skipped = 0;
  const fresh: { feedId: string; sku: string; payload: object; images: object; diff: string; status: string; problem: string | null; pendingApply: boolean }[] = [];
  // Η βάση είναι απομακρυσμένη: 2.580 ξεχωριστά update θα ήταν 2.580 γύροι. Ξεχωριστή εγγραφή γίνεται ΜΟΝΟ όπου
  // άλλαξε πραγματικά το payload· τα «same» και τα «gone» πάνε με μαζικά updateMany.
  const sameIds: string[] = [], goneIds: string[] = [], toSkip: string[] = [], toReview: string[] = [];
  const changed: { id: string; payload: Record<string, string>; problem: string | null; status: string }[] = [];

  for (const row of rows) {
    counts[row.diff]++;
    if (row.problem) problems++;
    const was = bySku.get(row.sku);
    if (row.diff === "gone") {
      // Μόνο ένδειξη: τα δικά μας προϊόντα δεν αγγίζονται.
      if (was) goneIds.push(was.id);
      continue;
    }
    const it = incBySku.get(row.sku);
    if (!it) continue;
    const skip = (!!it.brand && skipSet.has(it.brand)) || webExcluded.has(it.sku.trim());
    if (skip) skipped++;
    if (!was) {
      fresh.push({ feedId, sku: row.sku, payload: it.payload, images: it.images, diff: row.diff, status: statusFor(null, { problem: !!row.problem, skip })!, problem: row.problem ?? null, pendingApply: true });
      continue;
    }
    const edits = (was.edits ?? null) as Record<string, string> | null;
    if (edits) for (const [k, mine] of Object.entries(edits)) if (it.payload[k] !== undefined && it.payload[k] !== mine) { conflicts++; break; }
    // Το payload ξαναγράφεται· τα edits ΔΕΝ αγγίζονται.
    if (row.diff === "same") {
      sameIds.push(was.id);
      // Η παράλειψη ανάβει και σβήνει χωρίς νέο κατέβασμα: ο χρήστης αλλάζει γνώμη και ξαναπερνά το αποθηκευμένο XML.
      const next = statusFor(was.status, { problem: !!row.problem, skip });
      if (next === "skipped") toSkip.push(was.id);
      else if (next === "review") toReview.push(was.id);
    } else {
      changed.push({ id: was.id, payload: it.payload, problem: row.problem ?? null, status: skip ? "skipped" : "review" });
    }
  }

  for (let i = 0; i < fresh.length; i += CHUNK) await db.supplierFeedItem.createMany({ data: fresh.slice(i, i + CHUNK) });
  for (let i = 0; i < sameIds.length; i += CHUNK) await db.supplierFeedItem.updateMany({ where: { id: { in: sameIds.slice(i, i + CHUNK) }, diff: { not: "same" } }, data: { diff: "same" } });
  for (let i = 0; i < goneIds.length; i += CHUNK) await db.supplierFeedItem.updateMany({ where: { id: { in: goneIds.slice(i, i + CHUNK) }, diff: { not: "gone" } }, data: { diff: "gone" } });
  for (let i = 0; i < toSkip.length; i += CHUNK) await db.supplierFeedItem.updateMany({ where: { id: { in: toSkip.slice(i, i + CHUNK) } }, data: { status: "skipped" } });
  for (let i = 0; i < toReview.length; i += CHUNK) await db.supplierFeedItem.updateMany({ where: { id: { in: toReview.slice(i, i + CHUNK) } }, data: { status: "review" } });
  // άλλαξε το payload → εκκρεμεί εφαρμογή (το «Εφαρμογή αλλαγών» / η αυτόματη ενημέρωση το περνούν σε SoftOne και eshop)
  // `checkedAt: null` γιατί άλλαξε το payload: ο προηγούμενος έλεγχος αφορούσε άλλα στοιχεία και δεν ισχύει πια.
  for (const c of changed) await db.supplierFeedItem.update({ where: { id: c.id }, data: { payload: c.payload, diff: "changed", problem: c.problem, status: c.status, pendingApply: true, checkedAt: null } });

  await db.supplierFeed.update({ where: { id: feedId }, data: { lastRunAt: new Date(), lastCount: incoming.length } });
  await recheckAfterRun(feedId, fresh.length + changed.length);
  return { total: rows.length, counts, problems, conflicts, skipped, webExcluded: webExcluded.size ? rows.filter((r) => r.diff !== "gone" && webExcluded.has(r.sku.trim())).length : 0 };
}

export const PAGE = 50;
export interface ItemFilter { diff?: Diff; status?: string; problems?: boolean; q?: string; page?: number }

/** Η λίστα ελέγχου: server-side σελίδες και φίλτρα, με τα πλήθη για τα chips. */
export async function listItems(feedId: string, filter: ItemFilter = {}) {
  const where = {
    feedId,
    ...(filter.diff ? { diff: filter.diff } : {}),
    ...(filter.status ? { status: filter.status } : {}),
    ...(filter.problems ? { problem: { not: null } } : {}),
    ...(filter.q ? { sku: { contains: filter.q, mode: "insensitive" as const } } : {}),
  };
  const page = Math.max(1, filter.page ?? 1);
  const [rows, total, byDiff, byStatus, problems] = await Promise.all([
    db.supplierFeedItem.findMany({ where, orderBy: { sku: "asc" }, skip: (page - 1) * PAGE, take: PAGE,
      select: { id: true, sku: true, payload: true, edits: true, images: true, assetIds: true, diff: true, status: true, softone: true, problem: true, mtrl: true, productId: true, error: true } }),
    db.supplierFeedItem.count({ where }),
    db.supplierFeedItem.groupBy({ by: ["diff"], where: { feedId }, _count: { _all: true } }),
    db.supplierFeedItem.groupBy({ by: ["status"], where: { feedId }, _count: { _all: true } }),
    db.supplierFeedItem.count({ where: { feedId, problem: { not: null } } }),
  ]);
  return {
    rows, total, page, pages: Math.max(1, Math.ceil(total / PAGE)),
    counts: {
      diff: Object.fromEntries(byDiff.map((d) => [d.diff, d._count._all])) as Partial<Record<Diff, number>>,
      status: Object.fromEntries(byStatus.map((s) => [s.status, s._count._all])) as Record<string, number>,
      problems,
    },
  };
}

/** «Να μπουν και τα είδη με Εξαίρεση Web»: κρατά την απόφαση στο feed. Η λίστα αλλάζει στο επόμενο πέρασμα (`runFeed`). */
export async function setWithWebExcluded(feedId: string, on: boolean): Promise<void> {
  const feed = await loadFeed(feedId);
  await db.supplierFeed.update({ where: { id: feedId }, data: { config: { ...feed.cfg, withWebExcluded: on } as object } });
}
