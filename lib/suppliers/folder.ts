import "server-only";
import { db } from "@/lib/db";
import { configForHeaders, UserError } from "@/lib/catalog/foreign-import/core";
import { cfgOf, isMapped } from "@/lib/catalog/xml-import/feed";
import { deliveryInfo, feedSourceLabel, type FeedFormat } from "@/lib/catalog/xml-import/source-core";
import { enqueue } from "@/lib/catalog/xml-import/queue";
import { countReady, missingTally, NEED_LABEL, needCols, pickSend, topOf, type FolderLine, type Need, type NeedCols } from "./folder-core";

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
    }];
  });
}

/** Τι έχει ήδη ο κατάλογός μας ανά κωδικό — ό,τι έχει, δεν λείπει από τη γραμμή. */
async function catalogHas(skus: string[]): Promise<Map<string, Partial<Record<Need, boolean>>>> {
  const out = new Map<string, Partial<Record<Need, boolean>>>();
  if (!skus.length) return out;
  const items: { mtrl: number; code: string; webCat1: number | null; webCat2: number | null; eshopPrice: number | null }[] = [];
  for (let i = 0; i < skus.length; i += CHUNK) {
    items.push(...await db.s1Item.findMany({ where: { code: { in: skus.slice(i, i + CHUNK) }, missing: false }, select: { mtrl: true, code: true, webCat1: true, webCat2: true, eshopPrice: true } }));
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
      category: !!(it.webCat2 ?? it.webCat1),
      price: (it.eshopPrice ?? 0) > 0,
      specs: !!r?.specs,
      photos: !!r?.photos,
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
    select: { id: true, feedId: true, sku: true, payload: true, edits: true, images: true, status: true, problem: true, appliedAt: true, pendingApply: true },
  });
  const has = await catalogHas([...new Set(rows.map((r) => r.sku.trim()).filter(Boolean))]);
  return rows.map((r) => ({
    feedId: r.feedId,
    sku: r.sku,
    payload: (r.payload ?? {}) as Record<string, string>,
    edits: (r.edits ?? null) as Record<string, string> | null,
    images: (r.images ?? []) as string[],
    status: r.status,
    problem: r.problem,
    appliedAt: r.appliedAt,
    pendingApply: r.pendingApply,
    has: has.get(r.sku.trim()) ?? null,
  }));
}

export interface FolderCounts {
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
  const tally = new Map<Need, number>();
  if (!ready) for (const f of feeds) for (const [need, n] of missingTally(mine(f), f.cols)) tally.set(need, (tally.get(need) ?? 0) + n);
  const top = topOf(tally);
  return {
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
