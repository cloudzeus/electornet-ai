import "server-only";
import { db } from "@/lib/db";
import { groupedCategories } from "@/lib/catalog/category-ai";
import { configForHeaders, UserError } from "@/lib/catalog/foreign-import/core";
import { cfgOf, headerFor, isMapped } from "@/lib/catalog/xml-import/feed";
import { deliveryInfo, feedSourceLabel, type FeedFormat } from "@/lib/catalog/xml-import/source-core";
import { enqueue } from "@/lib/catalog/xml-import/queue";
import { countReady, missingTally, pileOf, type Pile, NEED_LABEL, needCols, pickSend, rowState, sourceFor, topOf, valueOf, type FolderLine, type Need, type NeedCols } from "./folder-core";

/**
 * **Ο φάκελος του προμηθευτή: τα δεδομένα.** Ένας προμηθευτής μπορεί να έχει ταυτόχρονα αρχεία, XML και PIM — ο φάκελος
 * τα βλέπει σαν **μία** λίστα προϊόντων και ένα κουμπί. Η ουρά της εισαγωγής δουλεύει ανά πηγή, οπότε η αποστολή
 * ομαδοποιεί τα έτοιμα ανά πηγή και χρησιμοποιεί την **υπάρχουσα** `enqueue` — καμία νέα μηχανή.
 */

/** Γραμμές που περιμένουν τον χειριστή. Ό,τι είναι στην ουρά, πέρασε ή παραλείφθηκε δεν ζητά τίποτα. */
const OPEN = { status: { in: ["review", "waiting"] }, problem: null, diff: { not: "gone" } };
const CHUNK = 5000;

export interface FolderFeed {
  id: string;
  format: FeedFormat;
  label: string;
  /** το όνομα του αρχείου της τελευταίας παράδοσης (μόνο για πηγή «αρχείο») */
  fileName: string | null;
  lastRunAt: Date | null;
  toSoftone: boolean;
  cols: NeedCols;
  /** η στήλη με το όνομα και η στήλη με το barcode — για να διαβάζεται η γραμμή */
  nameHeader: string | null;
  barcodeHeader: string | null;
  /** κατηγορίες του προμηθευτή που είναι ήδη αντιστοιχισμένες: η πρόταση «πήγαινέ το εκεί που πήγαν τα προηγούμενα» */
  categoryChoices: string[];
  /** η στήλη κατηγορίας της πηγής και ο χάρτης της σε δικές μας κατηγορίες */
  catHeader: string | null;
  catMap: Record<string, string | null>;
}

/** Οι πηγές του προμηθευτή που μπορούν να στείλουν: ενεργές και με αντιστοίχιση στηλών. */
async function sendableFeeds(supplierId: string): Promise<FolderFeed[]> {
  const feeds = await db.supplierFeed.findMany({
    where: { supplierId, active: true },
    select: { id: true, url: true, format: true, config: true, toSoftone: true, lastRunAt: true },
    orderBy: { createdAt: "asc" },
  });
  return feeds.flatMap((f) => {
    const cfg = cfgOf(f.config);
    if (!isMapped(cfg)) return [];
    const headers = cfg.headers ?? [];
    return [{
      id: f.id,
      format: f.format as FeedFormat,
      label: feedSourceLabel(f.format as FeedFormat),
      fileName: deliveryInfo(f.url)?.fileName ?? null,
      lastRunAt: f.lastRunAt,
      toSoftone: f.toSoftone,
      cols: needCols(configForHeaders(cfg.saved, headers).columns, headers),
      nameHeader: headerFor(cfg, (t) => t.kind === "field" && ["webName", "name"].includes((t as { key: string }).key)),
      barcodeHeader: headerFor(cfg, (t) => t.kind === "field" && (t as { key: string }).key === "barcode"),
      categoryChoices: Object.entries(cfg.saved.categoryMap ?? {}).filter(([v, id]) => v.trim() && id).map(([v]) => v).sort((a, b) => a.localeCompare(b, "el")).slice(0, 60),
      catHeader: headerFor(cfg, (t) => t.kind === "category"),
      catMap: (cfg.saved.categoryMap ?? {}) as Record<string, string | null>,
    }];
  });
}

/** Τι έχει ήδη ο κατάλογός μας ανά κωδικό — ό,τι έχει, δεν λείπει από τη γραμμή — και το όνομά του, για τη λίστα. */
type Known = { needs: Partial<Record<Need, boolean>>; name: string | null };
async function catalogHas(skus: string[]): Promise<Map<string, Known>> {
  const out = new Map<string, Known>();
  if (!skus.length) return out;
  const items: { mtrl: number; code: string; name: string; webName: string | null; webCat1: number | null; webCat2: number | null; eshopPrice: number | null }[] = [];
  for (let i = 0; i < skus.length; i += CHUNK) {
    items.push(...await db.s1Item.findMany({ where: { code: { in: skus.slice(i, i + CHUNK) }, missing: false }, select: { mtrl: true, code: true, name: true, webName: true, webCat1: true, webCat2: true, eshopPrice: true } }));
  }
  const codeOfMtrl = new Map(items.map((i) => [String(i.mtrl), i.code.trim()]));
  const rich = new Map<string, { specs: boolean; photos: boolean }>();
  const erp = [...codeOfMtrl.keys()];
  for (let i = 0; i < erp.length; i += CHUNK) {
    for (const p of await db.product.findMany({
      where: { erpCode: { in: erp.slice(i, i + CHUNK) } },
      select: { erpCode: true, _count: { select: { specs: true } }, media: { where: { kind: "image", hidden: false }, take: 1, select: { id: true } } },
    })) rich.set(p.erpCode, { specs: p._count.specs > 0, photos: p.media.length > 0 });
  }
  for (const it of items) {
    const r = rich.get(String(it.mtrl));
    out.set(it.code.trim(), {
      needs: { category: !!(it.webCat2 ?? it.webCat1), price: (it.eshopPrice ?? 0) > 0, specs: !!r?.specs, photos: !!r?.photos },
      name: (it.webName ?? it.name ?? "").trim() || null,
    });
  }
  return out;
}

/**
 * Οι ανοιχτές γραμμές όλων των πηγών, με το τι έχει ήδη ο κατάλογος πάνω τους.
 *
 * shortcut: διαβάζει ολόκληρο το `payload` κάθε ανοιχτής γραμμής (ένα XML feed έχει μερικές χιλιάδες) — η ετοιμότητα
 * εξαρτάται από στήλες που ορίζει η αντιστοίχιση, άρα δεν φιλτράρεται σε SQL. Αν αργήσει σε μεγάλο feed, η λύση είναι
 * προβολή μόνο των αναγκαίων κλειδιών με raw SQL (`payload->>'...'`).
 */
async function openLines(feeds: FolderFeed[]): Promise<FolderLine[]> {
  if (!feeds.length) return [];
  const rows = await db.supplierFeedItem.findMany({
    where: { feedId: { in: feeds.map((f) => f.id) }, ...OPEN },
    select: { id: true, feedId: true, sku: true, payload: true, edits: true, images: true, status: true, problem: true, appliedAt: true, pendingApply: true, s1Status: true, softone: true, s1Check: true },
  });
  const has = await catalogHas([...new Set(rows.map((r) => r.sku.trim()).filter(Boolean))]);
  const byFeed = new Map(feeds.map((f) => [f.id, f]));
  const catOf = (r: { feedId: string; payload: unknown; edits: unknown }) => {
    const f = byFeed.get(r.feedId);
    if (!f?.catHeader) return null;
    const v = String(((r.edits as Record<string, string>) ?? {})[f.catHeader] ?? ((r.payload as Record<string, string>) ?? {})[f.catHeader] ?? "").trim();
    return v ? !!f.catMap[v] : null;
  };
  return rows.map((r) => ({
    id: r.id,
    feedId: r.feedId,
    sku: r.sku,
    payload: (r.payload ?? {}) as Record<string, string>,
    edits: (r.edits ?? null) as Record<string, string> | null,
    images: (r.images ?? []) as string[],
    status: r.status,
    problem: r.problem,
    appliedAt: r.appliedAt,
    pendingApply: r.pendingApply,
    s1Status: r.s1Status,
    softone: r.softone,
    s1Problem: (r.s1Check as { problem?: string } | null)?.problem ?? null,
    catMapped: catOf(r),
    has: has.get(r.sku.trim())?.needs ?? null,
    title: has.get(r.sku.trim())?.name ?? null,
  }));
}

export interface FolderCounts {
  /** πόσα προϊόντα σε κάθε σωρό — τα νούμερα των κουμπιών */
  piles: Record<Pile, number>;
  /** γραμμές που περιμένουν τον χειριστή */
  open: number;
  /** το νούμερο του κουμπιού «Στείλε τα έτοιμα (N)» */
  ready: number;
  /** έχουν ήδη περάσει σε SoftOne / eshop */
  sent: number;
  /** γραμμές με πρόβλημα που δεν μπορούν να σταλούν όπως είναι */
  problems: number;
  /** όταν ready = 0: τι λείπει από τα περισσότερα, ως μία πρόταση */
  top: { need: Need; items: number; text: string } | null;
}

export async function folderCounts(supplierId: string): Promise<FolderCounts> {
  const feeds = await sendableFeeds(supplierId);
  const ids = feeds.map((f) => f.id);
  const [lines, sent, problems] = await Promise.all([
    openLines(feeds),
    ids.length ? db.supplierFeedItem.count({ where: { feedId: { in: ids }, appliedAt: { not: null } } }) : Promise.resolve(0),
    ids.length ? db.supplierFeedItem.count({ where: { feedId: { in: ids }, problem: { not: null } } }) : Promise.resolve(0),
  ]);
  // Κάθε πηγή έχει δικές της στήλες, άρα μετριέται με τον δικό της χάρτη· τα αθροίσματα ενώνονται στο τέλος.
  const mine = (f: FolderFeed) => lines.filter((l) => l.feedId === f.id);
  const ready = feeds.reduce((n, f) => n + countReady(mine(f), f.cols), 0);
  const piles = { ready: 0, category: 0, price: 0, new: 0, problem: 0, busy: 0 } as Record<Pile, number>;
  for (const f of feeds) for (const l of mine(f)) piles[pileOf(rowState(l, f.cols))]++;
  const tally = new Map<Need, number>();
  if (!ready) for (const f of feeds) for (const [need, n] of missingTally(mine(f), f.cols)) tally.set(need, (tally.get(need) ?? 0) + n);
  const top = topOf(tally);
  return {
    piles,
    open: lines.length,
    ready,
    sent,
    problems,
    top: top ? { ...top, text: `Σε ${top.items.toLocaleString("el-GR")} προϊόντα λείπει ${NEED_LABEL[top.need]} — συμπλήρωσέ τη για να υπάρξει πρώτο έτοιμο.` } : null,
  };
}

/**
 * **Στείλε τα έτοιμα.** Βάζει στην ουρά μόνο τις έτοιμες γραμμές, ανά πηγή, με την υπάρχουσα `enqueue`. Ο φάκελος
 * μένει ανοιχτός: οι υπόλοιπες γραμμές κρατούν την κατάστασή τους και το κουμπί ξαναμετρά μόνο του.
 */
export async function sendReady(supplierId: string): Promise<{ queued: number; feeds: number; notChosen: number }> {
  const feeds = await sendableFeeds(supplierId);
  const lines = await openLines(feeds);
  const groups = pickSend(lines, Object.fromEntries(feeds.map((f) => [f.id, f.cols])));
  if (!groups.length) throw new UserError("Κανένα προϊόν δεν είναι έτοιμο ακόμη — συμπλήρωσε ό,τι λείπει και ξαναδοκίμασε.");
  let queued = 0, notChosen = 0;
  for (const g of groups) {
    const feed = feeds.find((f) => f.id === g.feedId)!;
    const r = await enqueue(g.feedId, { filter: {}, except: [], toSoftone: feed.toSoftone, only: g.skus });
    queued += r.queued;
    // Νέο είδος που ο έλεγχος βρήκε ότι δεν υπάρχει στο SoftOne περιμένει έγκριση: έτοιμο, αλλά δεν μπαίνει από εδώ.
    notChosen += r.notChosen;
  }
  return { queued, feeds: groups.length, notChosen };
}

/* ---------- Η οθόνη: παραδόσεις, γραμμές, μετρητές ---------- */

export interface FolderDelivery {
  fileName: string;
  at: Date;
  products: number | null;
  /** τι έφερε αυτό το αρχείο, από την προέλευση των στηλών (π.χ. «τιμές, φωτογραφίες») */
  brought: string[];
  /** είναι η τρέχουσα πηγή του feed (το τελευταίο που ανέβηκε) */
  current: boolean;
}

/** Μία ένδειξη της γραμμής: κουκκίδα + μία λέξη από κάτω. */
export interface Mark { ok: boolean; text: string }

export interface FolderRowDTO {
  id: string;
  feedId: string;
  sku: string;
  name: string;
  barcode: string;
  price: Mark;
  category: Mark;
  specs: Mark;
  photos: Mark;
  /** πότε πέρασε σε SoftOne / eshop */
  softone: Mark;
  state: { label: string; tone: "good" | "bad" | "warn" | "mute" };
  missing: Need[];
  /** σε ποιον σωρό ανήκει — ένας και μόνο ένας */
  pile: Pile;
  /** "problem" = ο έλεγχος SoftOne δεν το περνά· "new" = νέο είδος που περιμένει έγκριση. */
  s1: "problem" | "new" | null;
  /** τι ακριβώς είπε ο έλεγχος, με τα λόγια του */
  why: string | null;
  ready: boolean;
  /** οι τιμές των στηλών που αφορούν τον χειριστή, για τη διόρθωση επί τόπου */
  values: Record<string, string>;
  /** ΟΛΕΣ οι διορθώσεις και οι φωτογραφίες της γραμμής: η αποθήκευση τις ξαναγράφει ολόκληρες */
  edits: Record<string, string>;
  images: string[];
  /** από ποια παράδοση ήρθε η τιμή κάθε ανάγκης */
  from: Partial<Record<Need, { file: string; at: string }>>;
}

export interface FolderData {
  /** οι κατηγορίες του προμηθευτή που δεν ξέρουμε πού πάνε, και οι δικές μας επιλογές για να τις στείλει κάπου */
  cats: StuckCat[];
  catOptions: { id: string; path: string }[];
  supplier: { id: string; name: string; code: string | null };
  feeds: (Omit<FolderFeed, "cols"> & { cols: NeedCols; mapped: true })[];
  deliveries: FolderDelivery[];
  rows: FolderRowDTO[];
  counts: FolderCounts;
}

/** Πόσες γραμμές δείχνει η λίστα. shortcut: χωρίς σελιδοποίηση — ένα XML feed με χιλιάδες γραμμές δείχνει τις πρώτες. */
export const LIST_MAX = 200;

const TEXT: Record<Need, string> = { category: "κατηγορία", price: "τιμή", specs: "χαρακτηριστικά", photos: "φωτογραφίες" };
const el = (d: Date | string) => new Date(d).toLocaleDateString("el-GR", { day: "2-digit", month: "2-digit", timeZone: "Europe/Athens" });

/** Τα αρχεία που έχουν έρθει για αυτόν τον προμηθευτή, νεότερο πρώτο. */
async function deliveriesOf(supplierId: string, currentUrl: string | null): Promise<FolderDelivery[]> {
  const snaps = await db.feedSnapshot.findMany({
    where: { url: { startsWith: `file://${supplierId}/` } },
    orderBy: { fetchedAt: "desc" },
    take: 20,
    select: { url: true, products: true, fetchedAt: true },
  });
  return snaps.flatMap((s) => {
    const info = deliveryInfo(s.url);
    return info ? [{ fileName: info.fileName, at: s.fetchedAt, products: s.products, brought: [], current: s.url === currentUrl }] : [];
  });
}

/** Τι έφερε κάθε αρχείο: από την προέλευση των στηλών του feed, ανά ανάγκη. */
function brought(deliveries: FolderDelivery[], feeds: FolderFeed[], sources: Record<string, { file: string; at: string }>): void {
  for (const d of deliveries) {
    const needs = new Set<string>();
    for (const f of feeds) {
      for (const [need, headers] of Object.entries(f.cols) as [Need, string[]][]) {
        if (headers.some((h) => sources[h]?.file === d.fileName)) needs.add(TEXT[need]);
      }
    }
    d.brought = [...needs];
  }
}

/**
 * **Η μία κίνηση που ξεκολλά τα περισσότερα.** Οι κατηγορίες του προμηθευτή που δεν δείχνουν σε δική μας: κάθε μία
 * κρατά δεκάδες ή εκατοντάδες προϊόντα. Αντιστοιχίζεις μία φορά και φεύγουν όλα μαζί, τώρα και στα επόμενα τρεξίματα.
 */
export interface StuckCat { feedId: string; value: string; items: number; sample: string[] }
function stuckCats(lines: FolderLine[], feeds: FolderFeed[]): StuckCat[] {
  const by = new Map<string, StuckCat>();
  for (const l of lines) {
    if (l.catMapped !== false || l.has?.category) continue;
    const f = feeds.find((x) => x.id === l.feedId);
    if (!f?.catHeader) continue;
    const value = valueOf(l, f.catHeader);
    if (!value) continue;
    const key = `${l.feedId}|${value}`;
    const was = by.get(key) ?? { feedId: l.feedId, value, items: 0, sample: [] };
    was.items++;
    const name = (f.nameHeader ? valueOf(l, f.nameHeader) : "") || l.title || "";
    if (was.sample.length < 3 && name && name !== l.sku) was.sample.push(name);
    by.set(key, was);
  }
  return [...by.values()].sort((a, b) => b.items - a.items);
}

export async function loadFolder(supplierId: string): Promise<FolderData> {
  const supplier = await db.supplier.findUnique({ where: { id: supplierId }, select: { id: true, name: true, code: true } });
  if (!supplier) throw new UserError("Ο προμηθευτής δεν βρέθηκε.");
  const feeds = await sendableFeeds(supplierId);
  const [lines, counts, raw] = await Promise.all([
    openLines(feeds),
    folderCounts(supplierId),
    db.supplierFeed.findMany({ where: { supplierId }, select: { url: true, format: true, config: true } }),
  ]);
  const fileFeed = raw.find((f) => f.format === "file");
  const sources: Record<string, { file: string; at: string }> = Object.assign({}, ...raw.map((f) => cfgOf(f.config).sources ?? {}));
  const deliveries = await deliveriesOf(supplierId, fileFeed?.url ?? null);
  brought(deliveries, feeds, sources);

  const byId = new Map(feeds.map((f) => [f.id, f]));
  const all = lines.map((l) => dto(l, byId.get(l.feedId)!, sources)).sort((a, b) => Number(a.ready) - Number(b.ready) || a.name.localeCompare(b.name, "el"));
  // Το όριο ισχύει ανά ομάδα: αλλιώς το φίλτρο «Έτοιμα» έβγαζε άδεια λίστα όταν τα εκκρεμή ήταν πάνω από το όριο.
  const rows = [...all.filter((r) => !r.ready).slice(0, LIST_MAX), ...all.filter((r) => r.ready).slice(0, LIST_MAX)];
  const cats = stuckCats(lines, feeds);
  return { supplier, feeds: feeds as FolderData["feeds"], deliveries, rows, counts, cats, catOptions: cats.length ? (await groupedCategories()).map((o) => ({ id: o.id, path: o.path })) : [] };
}

/** Η ετικέτα κατάστασης: μία φράση που λέει τι περιμένει η γραμμή. Χρώμα πάντα μαζί με λέξη. */
const SHORT: Record<Need, string> = { category: "χωρίς κατηγορία", price: "χωρίς τιμή", specs: "χωρίς χαρακτηριστικά", photos: "χωρίς φωτογραφία" };
const STATE: Record<Need, { label: string; tone: "bad" | "warn" }> = {
  category: { label: "Θέλει κατηγορία", tone: "bad" },
  price: { label: "Θέλει τιμή", tone: "bad" },
  specs: { label: "Λείπουν χαρακτηριστικά", tone: "warn" },
  photos: { label: "Χωρίς φωτογραφία", tone: "warn" },
};

function dto(l: FolderLine, f: FolderFeed, sources: Record<string, { file: string; at: string }>): FolderRowDTO {
  const st = rowState(l, f.cols);
  const first = (hs: string[]) => hs.map((h) => valueOf(l, h)).find(Boolean) ?? "";
  const specs = f.cols.specs.filter((h) => valueOf(l, h)).length;
  const photos = (l.images ?? []).length;
  const mark = (need: Need, text: string): Mark => ({ ok: !st.missing.includes(need), text: st.missing.includes(need) ? "λείπει" : text || "✓" });
  const values: Record<string, string> = {};
  for (const h of [...f.cols.category, ...f.cols.price, ...f.cols.specs]) values[h] = valueOf(l, h);
  const from: FolderRowDTO["from"] = {};
  for (const need of ["category", "price", "specs"] as const) { const s = sourceFor(l, f.cols[need], sources); if (s) from[need] = s; }
  const sent = l.appliedAt ? el(l.appliedAt) : null;
  return {
    id: l.id ?? "",
    feedId: l.feedId,
    sku: l.sku,
    name: (f.nameHeader ? valueOf(l, f.nameHeader) : "") || l.title || l.sku,
    barcode: f.barcodeHeader ? valueOf(l, f.barcodeHeader) : "",
    price: mark("price", first(f.cols.price)),
    category: mark("category", ""),
    specs: mark("specs", specs ? String(specs) : ""),
    photos: mark("photos", photos ? String(photos) : ""),
    softone: { ok: !!sent, text: sent ?? "—" },
    // Μπλοκάρει μόνο η κατηγορία και η τιμή· τα υπόλοιπα είναι σημείωση πάνω σε ένα προϊόν που φεύγει κανονικά.
    state: st.s1 === "problem" ? { label: "Ο έλεγχος SoftOne δεν το περνά", tone: "bad" as const }
      : st.s1 === "new" ? { label: "Νέο είδος — θέλει έγκριση", tone: "warn" as const }
      : !st.ready && st.missing.length ? STATE[st.missing[0]]
      : !st.ready ? { label: sent ? `Στάλθηκε ${sent}` : "Στην ουρά", tone: "mute" as const }
      : st.missing.length ? { label: `Έτοιμο · ${st.missing.map((m) => SHORT[m]).join(", ")}`, tone: "warn" as const }
      : st.sent ? { label: `Αλλαγή από ${sent}`, tone: "good" as const }
      : { label: "Έτοιμο για αποστολή", tone: "good" as const },
    missing: st.missing,
    pile: pileOf(st),
    s1: st.s1 ?? null,
    why: st.s1 === "problem" ? l.s1Problem ?? null : null,
    ready: st.ready,
    values,
    edits: l.edits ?? {},
    images: (l.images ?? []) as string[],
    from,
  };
}
