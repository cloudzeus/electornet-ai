/**
 * Blog: τύποι και καθαροί κανόνες (χωρίς βάση), κοινοί για διαχείριση και site.
 * Το άρθρο είναι μια σειρά από ενότητες: κείμενο, φωτογραφίες, video, προϊόντα, παράθεμα.
 */

/** Κόμβος κειμένου όπως τον δίνει ο κειμενογράφος (Tiptap JSON). Στο site αποδίδεται σε React, ποτέ ως HTML. */
export type RichNode = { type: string; text?: string; attrs?: Record<string, unknown>; marks?: { type: string; attrs?: Record<string, unknown> }[]; content?: RichNode[] };
export type BlogImage = { src: string; alt: string; caption?: string };
export type BlogVideo = { source: "library" | "youtube"; src: string; poster?: string; caption?: string };
export type PhotoLayout = "single" | "pair" | "grid" | "mosaic" | "aside";
export type BlogBlock =
  | { id: string; type: "text"; doc: RichNode }
  | { id: string; type: "photos"; layout: PhotoLayout; images: BlogImage[] }
  | ({ id: string; type: "video" } & BlogVideo)
  | { id: string; type: "products"; title?: string; productIds: string[] }
  | { id: string; type: "quote"; text: string; by?: string };
export type BlogHeader = { kind: "photo" | "gallery" | "video"; images: BlogImage[]; video?: BlogVideo };
export type BlogTemplate = "magazine" | "sidebar";

export const TEMPLATES: Record<BlogTemplate, { label: string; help: string }> = {
  magazine: { label: "Περιοδικό", help: "Μεγάλη εικόνα, κείμενο στο κέντρο. Για ιστορίες και νέα." },
  sidebar: { label: "Με στήλη", help: "Περιεχόμενα, συγγραφέας και banner στο πλάι. Για οδηγούς." },
};
export const PHOTO_LAYOUTS: Record<PhotoLayout, { label: string; help: string }> = {
  single: { label: "Μία μεγάλη", help: "Κάθε φωτογραφία σε όλο το πλάτος, η μία κάτω από την άλλη." },
  pair: { label: "Δίπλα δίπλα", help: "Δύο φωτογραφίες ανά σειρά." },
  grid: { label: "Πλέγμα", help: "Τρεις ανά σειρά, ίδιο μέγεθος." },
  mosaic: { label: "Μωσαϊκό", help: "Η πρώτη μεγάλη, οι υπόλοιπες μικρές δίπλα της." },
  aside: { label: "Δίπλα στο κείμενο", help: "Η φωτογραφία μπαίνει δεξιά από την ενότητα κειμένου που ακολουθεί." },
};
export const BLOCK_LABEL: Record<BlogBlock["type"], string> = { text: "Κείμενο", photos: "Φωτογραφίες", video: "Video", products: "Προϊόντα", quote: "Παράθεμα" };
export const HEADER_LABEL: Record<BlogHeader["kind"], string> = { photo: "Μία φωτογραφία", gallery: "Gallery", video: "Video" };
export const MAX_DEPTH = 3;
/** διευθύνσεις που είναι ήδη σελίδες κάτω από το /blog */
export const RESERVED_SLUGS = ["k", "syggrafeas"];
/** Οι κατηγορίες που τροφοδοτούν τις ζώνες της αρχικής («Οδηγοί αγοράς», «Νέα & ανακοινώσεις») και το component «Οδηγοί αγοράς». */
export const HOME_CATS = { guides: "odigoi-agoras", news: "nea" } as const;
/** Component «Άρθρα Blog»: από πού παίρνει άρθρα — "*" = όλο το Blog (και για τα διαλεγμένα με το χέρι), αλλιώς η κατηγορία (χωρίς επιλογή: οι οδηγοί αγοράς). */
export const BLOG_ALL = "*";
export const blogBlockKey = (b: { mode: "auto" | "manual"; slugs?: string[]; category?: string }) => (b.mode === "manual" && b.slugs?.length ? BLOG_ALL : b.category || HOME_CATS.guides);

const str = (v: unknown, max = 2000) => (typeof v === "string" ? v.slice(0, max) : "");
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

/** Σύνδεσμος μέσα σε κείμενο: σελίδα του site, https, email ή τηλέφωνο. Ό,τι άλλο (javascript:, data:) απορρίπτεται. */
export const safeHref = (h: unknown): string | null => {
  const s = str(h, 500).trim();
  return /^\/(?!\/)\S*$/.test(s) || /^https:\/\/\S+$/i.test(s) || /^(mailto|tel):[^\s<>"']+$/i.test(s) ? s : null;
};
/** Αρχείο εικόνας ή video: δικό μας (/…) ή https. */
export const safeMedia = (u: unknown): string => {
  const s = str(u, 1000).trim();
  return /^\/(?!\/)\S*$/.test(s) || /^https:\/\/\S+$/i.test(s) ? s : "";
};

const BLOCK_NODES = new Set(["doc", "paragraph", "heading", "bulletList", "orderedList", "listItem", "blockquote"]);
/** Κρατά μόνο ό,τι ξέρει να αποδώσει το site: παραγράφους, τίτλους 2–3, λίστες, παράθεμα, έντονα, πλάγια, συνδέσμους. */
export function cleanDoc(input: unknown, depth = 0): RichNode {
  const empty: RichNode = { type: "doc", content: [{ type: "paragraph" }] };
  if (!isObj(input) || depth > 12) return empty;
  const walk = (n: unknown, d: number): RichNode | null => {
    if (!isObj(n) || d > 12) return null;
    const type = str(n.type, 20);
    if (type === "text") {
      const text = str(n.text, 20_000);
      if (!text) return null;
      const marks = (Array.isArray(n.marks) ? n.marks : []).flatMap((m): NonNullable<RichNode["marks"]> => {
        if (!isObj(m)) return [];
        if (m.type === "bold" || m.type === "italic") return [{ type: m.type }];
        const href = m.type === "link" && isObj(m.attrs) ? safeHref(m.attrs.href) : null;
        return href ? [{ type: "link", attrs: { href } }] : [];
      });
      return marks.length ? { type, text, marks } : { type, text };
    }
    if (type === "hardBreak") return { type };
    if (!BLOCK_NODES.has(type)) return null;
    const content = (Array.isArray(n.content) ? n.content : []).map((c) => walk(c, d + 1)).filter((c): c is RichNode => !!c);
    if (type === "heading") return { type, attrs: { level: isObj(n.attrs) && n.attrs.level === 3 ? 3 : 2 }, content };
    return content.length ? { type, content } : { type };
  };
  const out = walk({ ...input, type: "doc" }, depth);
  return out?.content?.length ? out : empty;
}

export const docText = (n: RichNode | undefined): string => (!n ? "" : n.type === "text" ? n.text ?? "" : (n.content ?? []).map(docText).join(n.type === "doc" || n.type === "bulletList" || n.type === "orderedList" ? "\n" : ""));
export const docEmpty = (n: RichNode | undefined) => !docText(n).trim();

const cleanImages = (v: unknown, max: number): BlogImage[] =>
  (Array.isArray(v) ? v : []).slice(0, max).flatMap((i): BlogImage[] => {
    const src = isObj(i) ? safeMedia(i.src) : "";
    return src && isObj(i) ? [{ src, alt: str(i.alt, 200), ...(str(i.caption, 300) ? { caption: str(i.caption, 300) } : {}) }] : [];
  });

/** Το 11ψήφιο αναγνωριστικό ενός video YouTube από οποιαδήποτε μορφή διεύθυνσης (watch, youtu.be, shorts, embed). */
export const youtubeId = (url: string): string | null => /(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/))([\w-]{11})/.exec(url)?.[1] ?? null;

function cleanVideo(v: unknown): BlogVideo | null {
  if (!isObj(v)) return null;
  const source = v.source === "youtube" ? "youtube" : "library";
  const src = source === "youtube" ? str(v.src, 300).trim() : safeMedia(v.src);
  if (!src || (source === "youtube" && !youtubeId(src))) return null;
  const poster = safeMedia(v.poster), caption = str(v.caption, 300);
  return { source, src, ...(poster ? { poster } : {}), ...(caption ? { caption } : {}) };
}

const LAYOUTS = Object.keys(PHOTO_LAYOUTS) as PhotoLayout[];
/** Όριο εμπιστοσύνης: ό,τι στέλνει ο browser γίνεται εδώ γνωστές ενότητες, αλλιώς πετιέται. */
export function cleanBody(input: unknown): BlogBlock[] {
  return (Array.isArray(input) ? input : []).slice(0, 80).flatMap((b, i): BlogBlock[] => {
    if (!isObj(b)) return [];
    const id = str(b.id, 40) || `b${i}`;
    switch (b.type) {
      case "text": return [{ id, type: "text", doc: cleanDoc(b.doc) }];
      case "photos": return [{ id, type: "photos", layout: LAYOUTS.includes(b.layout as PhotoLayout) ? (b.layout as PhotoLayout) : "single", images: cleanImages(b.images, 24) }];
      case "video": { const v = cleanVideo(b); return [{ id, type: "video", ...(v ?? { source: b.source === "youtube" ? "youtube" : "library", src: "" }) }]; }
      case "products": return [{ id, type: "products", ...(str(b.title, 120) ? { title: str(b.title, 120) } : {}), productIds: (Array.isArray(b.productIds) ? b.productIds : []).filter((x): x is string => typeof x === "string").slice(0, 12) }];
      case "quote": return [{ id, type: "quote", text: str(b.text, 600), ...(str(b.by, 120) ? { by: str(b.by, 120) } : {}) }];
      default: return [];
    }
  });
}

export function cleanHeader(input: unknown): BlogHeader {
  const h = isObj(input) ? input : {};
  const kind = h.kind === "gallery" || h.kind === "video" ? h.kind : "photo";
  const video = cleanVideo(h.video);
  return { kind, images: cleanImages(h.images, 12), ...(video ? { video } : {}) };
}

/** Η εικόνα του άρθρου στη λίστα και στην κοινοποίηση: η πρώτη φωτογραφία της κεφαλίδας, αλλιώς το poster του video. */
export const coverOf = (h: BlogHeader): string | null => h.images[0]?.src ?? h.video?.poster ?? null;

/** Λεπτά ανάγνωσης: 200 λέξεις το λεπτό, τουλάχιστον 1. */
export function readMinutes(body: BlogBlock[]): number {
  const words = body.map((b) => (b.type === "text" ? docText(b.doc) : b.type === "quote" ? b.text : "")).join(" ").split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}

/** Οι τίτλοι (επίπεδο 2) του άρθρου με τη σειρά τους, για τα «Περιεχόμενα» του προτύπου «Με στήλη». */
export function headings(body: BlogBlock[]): { id: string; text: string }[] {
  const out: { id: string; text: string }[] = [];
  for (const b of body) if (b.type === "text") for (const n of b.doc.content ?? []) if (n.type === "heading" && n.attrs?.level !== 3 && docText(n).trim()) out.push({ id: `enotita-${out.length + 1}`, text: docText(n).trim() });
  return out;
}

export type PostState = "live" | "scheduled" | "draft";
/** Τι βλέπει ο επισκέπτης: «live» μόνο όταν είναι δημοσιευμένο ΚΑΙ έχει φτάσει η ημερομηνία προβολής. */
export const postState = (p: { status: string; publishAt: Date | string | null }, now = new Date()): PostState =>
  p.status !== "published" ? "draft" : p.publishAt && new Date(p.publishAt) > now ? "scheduled" : "live";

export type Issue = { level: "error" | "warn"; text: string };
/** Έλεγχος πριν τη δημοσίευση. «error» την εμποδίζει, «warn» είναι σύσταση. */
export function checkPost(p: { title: string; excerpt: string; header: BlogHeader; body: BlogBlock[]; categoryId: string | null; authorId: string | null; seoDescription?: string | null }): Issue[] {
  const out: Issue[] = [];
  if (!p.title.trim()) out.push({ level: "error", text: "Λείπει ο τίτλος." });
  if (!p.excerpt.trim()) out.push({ level: "error", text: "Λείπει η περίληψη: φαίνεται στη λίστα του blog και στη Google." });
  if (!coverOf(p.header)) out.push({ level: "error", text: p.header.kind === "video" ? "Το video της κεφαλίδας θέλει εικόνα προεπισκόπησης: γίνεται η εικόνα του άρθρου στη λίστα." : "Λείπει η φωτογραφία της κεφαλίδας: είναι και η εικόνα του άρθρου στη λίστα." });
  if (p.header.kind === "video" && !p.header.video) out.push({ level: "error", text: "Η κεφαλίδα είναι «Video» αλλά δεν έχει οριστεί video." });
  if (!p.body.some((b) => (b.type === "text" ? !docEmpty(b.doc) : b.type === "photos" ? b.images.length : b.type === "video" ? b.src : b.type === "products" ? b.productIds.length : b.text.trim()))) out.push({ level: "error", text: "Το άρθρο δεν έχει περιεχόμενο." });
  for (const b of p.body) if (b.type === "video" && !b.src) out.push({ level: "error", text: "Μια ενότητα «Video» δεν έχει video." });
  if (!p.categoryId) out.push({ level: "warn", text: "Χωρίς κατηγορία το άρθρο δεν φαίνεται στα φίλτρα του blog." });
  if (!p.authorId) out.push({ level: "warn", text: "Δεν έχει συγγραφέα." });
  const noAlt = [...p.header.images, ...p.body.flatMap((b) => (b.type === "photos" ? b.images : []))].filter((i) => !i.alt.trim()).length;
  if (noAlt) out.push({ level: "warn", text: `${noAlt} ${noAlt === 1 ? "φωτογραφία δεν έχει" : "φωτογραφίες δεν έχουν"} περιγραφή για αναγνώστες οθόνης.` });
  if (!p.seoDescription?.trim()) out.push({ level: "warn", text: "Η περιγραφή για τη Google λείπει, θα χρησιμοποιηθεί η περίληψη." });
  return out;
}

// ---------- δέντρο κατηγοριών ----------
export type CatRow = { id: string; parentId: string | null; sortNo: number; name: string };
export type CatNode<T extends CatRow = CatRow> = T & { children: CatNode<T>[]; depth: number };

export function buildTree<T extends CatRow>(rows: T[]): CatNode<T>[] {
  const by = new Map<string | null, T[]>();
  for (const r of rows) by.set(r.parentId, [...(by.get(r.parentId) ?? []), r]);
  const make = (parent: string | null, depth: number): CatNode<T>[] =>
    (by.get(parent) ?? []).sort((a, b) => a.sortNo - b.sortNo || a.name.localeCompare(b.name, "el")).map((r) => ({ ...r, depth, children: make(r.id, depth + 1) }));
  return make(null, 1);
}

/** Το δέντρο σε λίστα, γονιός πριν από τα παιδιά του (για λίστες επιλογής). */
export const flatTree = <T extends CatRow>(nodes: CatNode<T>[]): CatNode<T>[] => nodes.flatMap((n) => [n, ...flatTree(n.children)]);

/** Μια κατηγορία και όλοι οι απόγονοί της (ids). */
export function subtreeIds(rows: CatRow[], id: string): string[] {
  const out = [id];
  for (let i = 0; i < out.length; i++) for (const r of rows) if (r.parentId === out[i]) out.push(r.id);
  return out;
}

/** Επιτρέπεται η μετακίνηση της `id` κάτω από τη `parentId` (null = πρώτο επίπεδο); */
export function canMove(rows: CatRow[], id: string, parentId: string | null): { ok: true } | { ok: false; why: string } {
  const sub = subtreeIds(rows, id);
  if (parentId && sub.includes(parentId)) return { ok: false, why: "Μια κατηγορία δεν μπαίνει μέσα στον εαυτό της ή σε υποκατηγορία της." };
  const byId = new Map(rows.map((r) => [r.id, r]));
  if (parentId && !byId.has(parentId)) return { ok: false, why: "Η κατηγορία προορισμού δεν υπάρχει πια." };
  let parentDepth = 0;
  for (let p = parentId; p; p = byId.get(p)?.parentId ?? null) parentDepth++;
  const depthOf = (x: string): number => 1 + Math.max(0, ...rows.filter((r) => r.parentId === x).map((r) => depthOf(r.id)));
  if (parentDepth + depthOf(id) > MAX_DEPTH) return { ok: false, why: `Έως ${MAX_DEPTH} επίπεδα: εδώ θα γίνονταν ${parentDepth + depthOf(id)}.` };
  return { ok: true };
}

/** Διαδρομή «Οδηγοί αγοράς › Κλιματισμός» από τη ρίζα ως την κατηγορία. */
export function pathOf<T extends CatRow>(rows: T[], id: string | null): T[] {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const out: T[] = [];
  for (let c = id ? byId.get(id) : undefined, n = 0; c && n < 10; c = c.parentId ? byId.get(c.parentId) : undefined, n++) out.unshift(c);
  return out;
}

/** Ό,τι στέλνει ο editor άρθρου στην αποθήκευση. */
export type PostInput = {
  title: string; slug: string; excerpt: string; template: BlogTemplate; header: BlogHeader; body: BlogBlock[];
  categoryId: string | null; authorId: string | null; publishAt: string | null; seoTitle: string; seoDescription: string;
  /** θέση στη λίστα του blog (1 = πρώτο)· μόνο όταν την άλλαξε ο χρήστης */
  position?: number;
};
