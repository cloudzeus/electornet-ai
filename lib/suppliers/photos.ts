import "server-only";
import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import sharp from "sharp";
import { db } from "@/lib/db";
import { dHash } from "@/lib/catalog/image-hash";
import { plainEdge } from "@/lib/catalog/photo-candidates";
import { listProductImages, reorderImages, uploadProductImage } from "@/lib/catalog/product-images";
import { resetCatalogCache } from "@/lib/data/db-catalog";
import { audit } from "@/lib/rbac/audit";
import { modelKey } from "./check";
import { photosText, products } from "./core";
import { arrange, fileName, folderOf, GOOD_PX, isPhoto, matchPhoto, MAX_PHOTOS, MIN_PX, orderOfName, PHOTO_MB, photoFinder, PHOTOS_MB, type PhotoFinder, type Shot, type Tag } from "./photo-core";
import { CLOSED, GONE, scope, submitPortal, TAKES_FILES, touchLast, type Out, type Who } from "./portal";
import type { Actor } from "./requests";
import { refsOf } from "./trials";

/**
 * Φωτογραφίες προμηθευτή. Μένουν στη βάση, χωρίς δημόσια διεύθυνση, μέχρι να τις βάλει δικός μας άνθρωπος στο προϊόν: τότε
 * παίρνουν τον ίδιο δρόμο προς το CDN με κάθε άλλη. Ό,τι κάνει ο προμηθευτής περνά από το `scope`.
 */
const SIDE = 2500, THUMB = 360, PIXELS = 50_000_000;
const pic = (r: Prisma.SupplierRequestWhereInput, ids: string[], status: string): Prisma.SupplierPhotoWhereInput => ({ id: { in: ids }, status, request: r });

// ---------- Ανέβασμα ----------
let last: Promise<unknown> = Promise.resolve();
/** Μία μετατροπή τη φορά σε όλο τον server: πολλές μεγάλες εικόνες μαζί γεμίζουν τη μνήμη (πάγωμα 15/12). */
const oneByOne = <T>(fn: () => Promise<T>): Promise<T> => { const p = last.then(fn); last = p.catch(() => {}); return p; };

async function convert(bytes: Uint8Array) {
  const { format } = await sharp(bytes, { limitInputPixels: PIXELS }).metadata();
  if (!["jpeg", "png", "webp"].includes(format ?? "")) throw new Error("format");
  const { data, info } = await sharp(bytes, { limitInputPixels: PIXELS }).rotate().resize(SIDE, SIDE, { fit: "inside", withoutEnlargement: true }).webp({ quality: 90 }).toBuffer({ resolveWithObject: true });
  const thumb = await sharp(data).resize(THUMB, THUMB, { fit: "inside", withoutEnlargement: true }).webp({ quality: 78 }).toBuffer();
  return { data, thumb, width: info.width, height: info.height, phash: await dHash(data), plainEdge: await plainEdge(data) };
}

export type Added = { ok: true; /** την είχαμε ήδη */ dup?: boolean } | { ok: false; error: string };
export async function addPhoto(u: Who, f: { requestId: string; path: string; data: Uint8Array }): Promise<Added> {
  const r = await db.supplierRequest.findFirst({ where: scope(u, f.requestId), select: { status: true } });
  if (!r) return GONE;
  if (!TAKES_FILES.includes(r.status)) return CLOSED;
  const path = f.path.normalize("NFC").replace(/\\/g, "/").replace(/[\u0000-\u001f]/g, " ").trim().slice(-300);
  if (!isPhoto(path)) return { ok: false, error: "Δεχόμαστε JPG, PNG και WebP." };
  if (f.data.length > PHOTO_MB * 1024 * 1024) return { ok: false, error: `Ξεπερνά τα ${PHOTO_MB} MB.` };
  const hash = createHash("sha256").update(f.data).digest("hex"), same = { requestId_hash: { requestId: f.requestId, hash } };
  const old = await db.supplierPhoto.findUnique({ where: same, select: { status: true, why: true } });
  if (old) return old.status === "rejected" ? { ok: false, error: `Την έχουμε δει και δεν μπήκε${old.why ? `: ${old.why}` : ""}.` } : { ok: true, dup: true };
  const used = await db.supplierPhoto.aggregate({ where: { requestId: f.requestId }, _sum: { size: true }, _count: { _all: true } });
  if (used._count._all >= MAX_PHOTOS || (used._sum.size ?? 0) > PHOTOS_MB * 1024 * 1024) return { ok: false, error: `Έως ${MAX_PHOTOS} φωτογραφίες σε ένα αίτημα. Στείλτε μας μήνυμα για να ανοίξουμε δεύτερο.` };
  let c: Awaited<ReturnType<typeof convert>>;
  try { c = await oneByOne(() => convert(f.data)); }
  catch (e) { return { ok: false, error: /pixel limit/i.test((e as Error).message) ? "Έχει πάνω από 50 εκατομμύρια pixel. Μικρύνετέ την στα 2500." : "Δεν ανοίγει ως εικόνα. Αποθηκεύστε την ξανά ως JPG." }; }
  if (Math.max(c.width, c.height) < MIN_PX) return { ok: false, error: `Είναι πολύ μικρή, ${c.width} x ${c.height} pixel. Χρειάζεται τουλάχιστον ${GOOD_PX}.` };
  try {
    await db.$transaction([
      db.supplierPhoto.create({ data: { requestId: f.requestId, path, hash, width: c.width, height: c.height, size: c.data.length, data: new Uint8Array(c.data), thumb: new Uint8Array(c.thumb), phash: c.phash, plainEdge: c.plainEdge, byName: u.name }, select: { id: true } }),
      db.supplierRequest.update({ where: { id: f.requestId }, data: { lastFileAt: new Date() } }),
    ]);
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return { ok: true, dup: true };
    throw e;
  }
  return { ok: true };
}

// ---------- Σε ποιο προϊόν πάει καθεμία ----------
type Row = Prisma.SupplierPhotoGetPayload<{ omit: { data: true; thumb: true } }>;
type Place = { item: string; order: number } | { model: string; order: number } | { ask: string[] };
function place(p: Pick<Row, "path" | "itemId" | "model">, f: PhotoFinder): Place {
  const order = orderOfName(p.path);
  if (p.itemId) return { item: p.itemId, order };
  if (p.model) { const known = f.key.get(modelKey(p.model)); return known?.length === 1 ? { item: known[0].id, order } : { model: p.model, order }; } // το νέο προϊόν μπορεί να ανοίχτηκε στο μεταξύ
  const m = matchPhoto(p.path, f);
  return !m ? { ask: [] } : "ask" in m ? m : { item: m.id, order: m.order };
}

export interface PhotoView { id: string; name: string; folder: string; tag: Tag; twinOf?: string; hand: boolean; status: string; width: number; height: number }
export interface PhotoGroup { key: string; /** MTRL, ή null για προϊόν που δεν έχουμε */ item: string | null; title: string; model: string; /** φωτογραφίες που έχει σήμερα στο κατάστημα */ shop: string[]; inShop: boolean; noMain: boolean; photos: PhotoView[] }
export interface PhotoAsk { id: string; name: string; folder: string; maybe: string[] }
export interface PhotoItem { id: string; title: string; model: string; /** έχει λιγότερες από 3 ή μόνο μικρές */ needs: boolean }

async function view(requestId: string, trdr: number, where: Prisma.SupplierPhotoWhereInput) {
  const [rows, refs] = await Promise.all([db.supplierPhoto.findMany({ where: { AND: [where, { requestId }] }, omit: { data: true, thumb: true }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] }), refsOf(trdr)]);
  const shop = new Map((await db.product.findMany({ where: { erpCode: { in: refs.map((r) => r.id!) } }, select: { erpCode: true, active: true, media: { where: { kind: "image", hidden: false }, orderBy: [{ sortNo: "asc" }, { id: "asc" }], select: { url: true, thumbUrl: true, width: true, height: true } } } })).map((p) => [p.erpCode, p]));
  const f = photoFinder(refs), byId = new Map(refs.map((r) => [r.id!, r])), ask: PhotoAsk[] = [], rejected: { id: string; name: string; why: string }[] = [], groups = new Map<string, { item: string | null; title: string; model: string; shots: (Shot & { row: Row })[] }>();
  for (const row of rows) {
    const name = fileName(row.path), to = place(row, f);
    if (row.status === "rejected") { rejected.push({ id: row.id, name, why: row.why ?? "" }); continue; }
    if ("ask" in to) { ask.push({ id: row.id, name, folder: folderOf(row.path), maybe: to.ask.slice(0, 6) }); continue; }
    const item = "item" in to ? to.item : null, model = "model" in to ? to.model : "", key = item ?? `νέο:${modelKey(model)}`, ref = item ? byId.get(item) : undefined;
    const g = groups.get(key) ?? { item, title: ref?.title ?? (item ? `Προϊόν ${item}` : "Νέο προϊόν"), model: ref?.model ?? model, shots: [] };
    g.shots.push({ id: row.id, path: row.path, order: to.order, width: row.width, height: row.height, plainEdge: row.plainEdge, phash: row.phash, row });
    groups.set(key, g);
  }
  const list: PhotoGroup[] = [...groups].map(([key, g]) => {
    const p = g.item ? shop.get(g.item) : undefined, photos = arrange(g.shots);
    return { key, item: g.item, title: g.title, model: g.model, shop: p?.media.map((m) => m.thumbUrl ?? m.url) ?? [], inShop: !!p, noMain: !p?.media.length && !photos.some((x) => x.tag === "main"), photos: photos.map(({ shot, tag, twinOf }) => ({ id: shot.id, name: fileName(shot.path), folder: folderOf(shot.path), tag, twinOf, hand: !!(shot.row.itemId || shot.row.model), status: shot.row.status, width: shot.width, height: shot.height })) };
  }).sort((a, b) => Number(!a.item) - Number(!b.item) || a.title.localeCompare(b.title, "el"));
  // ίδιο όριο με το gaps.ts: κάτω από 3, ή καμία με μεγάλη πλευρά 800
  const weak = (id: string) => { const p = shop.get(id); if (!p?.active) return false; const sides = p.media.filter((m) => m.width && m.height).map((m) => Math.max(m.width!, m.height!)); return p.media.length < 3 || (sides.length > 0 && Math.max(...sides) < GOOD_PX); };
  const items: PhotoItem[] = refs.map((r) => ({ id: r.id!, title: r.title, model: r.model ?? "", needs: weak(r.id!) })).sort((a, b) => Number(b.needs) - Number(a.needs) || a.title.localeCompare(b.title, "el"));
  return { groups: list, ask, rejected, items };
}
export type PhotoBoard = Awaited<ReturnType<typeof view>>;

// ---------- Προμηθευτής ----------
export async function portalPhotos(u: Who, requestId: string) {
  const r = await db.supplierRequest.findFirst({ where: scope(u, requestId), select: { id: true, number: true, status: true, supplier: { select: { s1Trdr: true } } } });
  return r && { number: r.number, canUpload: TAKES_FILES.includes(r.status), ...(await view(r.id, r.supplier.s1Trdr, {})) };
}

/** Πόσες έχει ανεβάσει και πόσες μας έχει στείλει, για τη σελίδα του αιτήματος. */
export async function photoCounts(requestId: string) {
  const by = new Map((await db.supplierPhoto.groupBy({ by: ["status"], where: { requestId }, _count: { _all: true } })).map((x) => [x.status, x._count._all])), n = (s: string) => by.get(s) ?? 0;
  return { new: n("new"), sent: n("sent"), used: n("used"), rejected: n("rejected") };
}
export type PhotoCounts = Awaited<ReturnType<typeof photoCounts>>;

const belongs = (trdr: number, item: string) => db.s1Item.count({ where: { mtrl: Number(item) || -1, supplierTrdr: trdr } });
export async function placePhotos(u: Who, requestId: string, ids: string[], to: { item?: string; model?: string }): Promise<Out> {
  const r = await db.supplierRequest.findFirst({ where: scope(u, requestId), select: { status: true, supplier: { select: { s1Trdr: true } } } });
  if (!r) return GONE;
  if (!TAKES_FILES.includes(r.status)) return CLOSED;
  const model = to.model?.normalize("NFC").replace(/\s+/g, " ").trim().slice(0, 80);
  if (to.item ? !(await belongs(r.supplier.s1Trdr, to.item)) : !model || modelKey(model).length < 3) return { ok: false, error: to.item ? "Διαλέξτε προϊόν από τη λίστα." : "Γράψτε το μοντέλο του νέου προϊόντος." };
  const took = await db.supplierPhoto.updateMany({ where: pic(scope(u, requestId), ids.slice(0, MAX_PHOTOS), "new"), data: to.item ? { itemId: to.item, model: null } : { itemId: null, model } });
  return took.count ? { ok: true } : { ok: false, error: "Η φωτογραφία έχει ήδη σταλεί." };
}

export async function removePhotos(u: Who, requestId: string, ids: string[]): Promise<Out> {
  const gone = await db.supplierPhoto.deleteMany({ where: pic({ AND: [scope(u, requestId), { status: { in: TAKES_FILES } }] }, ids.slice(0, MAX_PHOTOS), "new") });
  if (!gone.count) return GONE;
  await touchLast(requestId);
  return { ok: true };
}

/** Στέλνει όσες βρήκαν προϊόν. Οι υπόλοιπες μένουν στη σελίδα του μέχρι να απαντήσει. */
export async function submitPhotos(u: Who, requestId: string, note: string): Promise<Out> {
  const v = await portalPhotos(u, requestId);
  if (!v) return GONE;
  if (!v.canUpload) return CLOSED;
  const ready = v.groups.map((g) => ({ ...g, photos: g.photos.filter((p) => p.status === "new") })).filter((g) => g.photos.length), ids = ready.flatMap((g) => g.photos.map((p) => p.id)), sentAt = new Date();
  const took = ids.length ? await db.supplierPhoto.updateMany({ where: pic(scope(u, requestId), ids, "new"), data: { status: "sent", sentAt } }) : { count: 0 };
  if (!took.count) return { ok: false, error: "Δεν υπάρχουν νέες φωτογραφίες για αποστολή." };
  const out = await submitPortal(u, requestId, note, `Υπέβαλε ${photosText(took.count)} για ${products(ready.length)}`);
  if (!out.ok) await db.supplierPhoto.updateMany({ where: { id: { in: ids }, requestId, status: "sent", sentAt }, data: { status: "new", sentAt: null } });
  return out;
}

const bytesOf = async (where: Prisma.SupplierPhotoWhereInput, big: boolean) => {
  const p = await db.supplierPhoto.findFirst({ where, select: big ? { data: true, thumb: true } : { thumb: true } });
  return p ? ((p as { data?: Uint8Array | null }).data ?? p.thumb) : null;
};
export const portalPhotoBytes = (u: Who, id: string, big: boolean) => bytesOf({ id, request: scope(u) }, big);
export const staffPhotoBytes = (id: string, big: boolean) => bytesOf({ id }, big);
/** Εικόνα μέσα στη σελίδα, μόνο για όποιον είναι συνδεδεμένος. Το ίδιο id δίνει πάντα την ίδια εικόνα. */
export const photoResponse = (b: Uint8Array | null) => (b ? new Response(new Uint8Array(b), { headers: { "Content-Type": "image/webp", "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'" } }) : new Response("Η φωτογραφία δεν βρέθηκε.", { status: 404 }));

// ---------- Εμείς ----------
/** Ό,τι μας έχει στείλει. Όσες δεν έχει υποβάλει ακόμη φαίνονται μόνο ως πλήθος. */
export async function staffPhotos(requestId: string, trdr: number) {
  // ο server σταμάτησε ανάμεσα στο «την παίρνω» και στο CDN: ξαναγυρνά προς έγκριση
  await db.supplierPhoto.updateMany({ where: { requestId, status: "used", data: { not: null }, decidedAt: { lt: new Date(Date.now() - 600_000) } }, data: { status: "sent", decidedAt: null, decidedBy: null } });
  const counts = await photoCounts(requestId);
  if (!counts.sent && !counts.used && !counts.rejected) return { counts, board: null };
  return { counts, board: await view(requestId, trdr, { status: { not: "new" } }) };
}

const requestOf = (id: string) => db.supplierRequest.findUnique({ where: { id }, select: { supplier: { select: { s1Trdr: true } } } });
/** Βάζει τις φωτογραφίες στο προϊόν, με τη σειρά που δίνονται. Δύο μαζί πάνω στην ίδια: μπαίνει μία φορά. */
export async function attachPhotos(requestId: string, item: string, ids: string[], first: boolean, actor: Actor): Promise<{ ok: true; text: string } | { ok: false; error: string }> {
  const r = await requestOf(requestId);
  if (!r || !(await belongs(r.supplier.s1Trdr, item))) return { ok: false, error: "Το προϊόν δεν είναι αυτού του προμηθευτή." };
  const p = await db.product.findUnique({ where: { erpCode: item }, select: { id: true, title: true } });
  if (!p) return { ok: false, error: "Το προϊόν δεν είναι ακόμη στο κατάστημα. Οι φωτογραφίες μένουν εδώ μέχρι να μπει." };
  const added: string[] = [], failed: string[] = [];
  for (const id of ids.slice(0, 40)) {
    const mine = { id, requestId, status: "sent", data: { not: null } };
    const row = await db.supplierPhoto.findFirst({ where: mine, select: { path: true, data: true } });
    if (!row?.data || !(await db.supplierPhoto.updateMany({ where: mine, data: { status: "used", itemId: item, decidedAt: new Date(), decidedBy: actor.id } })).count) continue;
    try {
      added.push((await uploadProductImage(p.id, { bytes: Buffer.from(row.data), filename: `${fileName(row.path).replace(/\.[^.]+$/, "")}.webp`, mime: "image/webp" }, actor.id)).id);
      await db.supplierPhoto.update({ where: { id }, data: { data: null } });
    } catch (e) {
      console.error("[suppliers] φωτογραφία προς το προϊόν", e);
      failed.push(fileName(row.path));
      await db.supplierPhoto.update({ where: { id }, data: { status: "sent", decidedAt: null, decidedBy: null } });
    }
  }
  if (added.length) {
    if (first) await reorderImages(p.id, [...added, ...(await listProductImages(p.id)).filter((m) => !m.hidden && !added.includes(m.id)).map((m) => m.id)]);
    resetCatalogCache();
    await audit(actor.id, "catalog.product.image.upload", "Product", p.id, undefined, { from: "supplier", requestId, added: added.length });
    await audit(actor.id, "suppliers.photos-used", "SupplierRequest", requestId, undefined, { by: actor.name, files: added.length, product: p.title });
  }
  if (failed.length) return { ok: false, error: `${added.length ? `Μπήκαν ${added.length}. ` : ""}Δεν ανέβηκαν: ${failed.join(", ")}. Δοκίμασε ξανά.` };
  return added.length ? { ok: true, text: `Μπήκαν ${photosText(added.length)} στο προϊόν.` } : { ok: false, error: "Τις πρόλαβε κάποιος άλλος. Ανανέωσε τη σελίδα." };
}

export async function movePhotos(requestId: string, item: string, ids: string[]): Promise<Out> {
  const r = await requestOf(requestId);
  if (!r || !(await belongs(r.supplier.s1Trdr, item))) return { ok: false, error: "Διάλεξε προϊόν από τη λίστα." };
  const took = await db.supplierPhoto.updateMany({ where: pic({ id: requestId }, ids, "sent"), data: { itemId: item, model: null } });
  return took.count ? { ok: true } : { ok: false, error: "Την πρόλαβε κάποιος άλλος. Ανανέωσε τη σελίδα." };
}

/** Με λόγο: δεν μπαίνει, και ο προμηθευτής βλέπει γιατί. Χωρίς λόγο: ξαναγυρνά προς έγκριση. */
export async function rejectPhotos(requestId: string, ids: string[], why: string | null, actor: Actor): Promise<Out> {
  const took = await db.supplierPhoto.updateMany({ where: pic({ id: requestId }, ids, why ? "sent" : "rejected"), data: why ? { status: "rejected", why: why.slice(0, 200), decidedAt: new Date(), decidedBy: actor.id } : { status: "sent", why: null, decidedAt: null, decidedBy: null } });
  if (!took.count) return { ok: false, error: "Την πρόλαβε κάποιος άλλος. Ανανέωσε τη σελίδα." };
  if (why) await audit(actor.id, "suppliers.photos-rejected", "SupplierRequest", requestId, undefined, { by: actor.name, files: took.count, why });
  return { ok: true };
}

/** Όσες δεν υποβλήθηκαν φεύγουν στις 90 ημέρες. Τα αρχεία όσων απορρίφθηκαν ή έμειναν σε κλειστό αίτημα επίσης· η μικρογραφία μένει 24 μήνες. */
export async function prunePhotos(now = new Date()) {
  const before = (days: number) => new Date(now.getTime() - days * 864e5), old = before(90);
  await db.supplierPhoto.deleteMany({ where: { OR: [{ status: "new", createdAt: { lt: old } }, { createdAt: { lt: before(730) } }] } });
  await db.supplierPhoto.updateMany({ where: { data: { not: null }, OR: [{ status: "rejected", decidedAt: { lt: old } }, { request: { closedAt: { lt: old } } }] }, data: { data: null } });
}
