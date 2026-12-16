/**
 * Φωτογραφίες προμηθευτή, χωρίς βάση και δίκτυο: από το όνομα του αρχείου (ή του φακέλου του) σε ποιο προϊόν πάει, με ποια
 * σειρά, και τι λέμε για την καθεμία. Η αντιστοίχιση βγαίνει κάθε φορά από το όνομα· στη βάση μένει μόνο ό,τι όρισε άνθρωπος.
 */
import { dedupeShots } from "@/lib/catalog/image-same";
import { MAX_ASPECT, MIN_PLAIN_EDGE, nonPhotoName } from "@/lib/catalog/photo-fill-core";
import { gtin14 } from "@/lib/data-import/values";
import { modelKey, type Ref } from "./check";

export const PHOTO_MB = 10, MAX_PHOTOS = 800, PHOTOS_MB = 300, MIN_PX = 400, GOOD_PX = 800;
export const PHOTO_ACCEPT = "image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp,.zip";

const parts = (path: string) => path.normalize("NFC").split("/").filter(Boolean);
export const fileName = (path: string) => parts(path).at(-1) ?? path;
export const folderOf = (path: string) => parts(path).slice(0, -1).join("/");
/** Ό,τι αφήνει πίσω του ένας υπολογιστής σε κάθε φάκελο: δεν το αναφέρουμε καν. */
export const isJunk = (path: string) => /(^|\/)(__MACOSX|\.[^/]*|Thumbs\.db|desktop\.ini)(\/|$)/i.test(path);
export const isPhoto = (path: string) => /\.(jpe?g|png|webp)$/i.test(path);

export type PhotoRef = Pick<Ref, "id" | "code" | "barcode" | "model">;
export type Match = { id: string; by: "barcode" | "model" | "code"; order: number } | { ask: string[] };
type Key = { id: string; by: "model" | "code" };
export interface PhotoFinder { ean: Map<string, string[]>; key: Map<string, Key[]> }

/** Λέξη που δεν είναι τυχαίο νούμερο από φωτογραφική μηχανή (IMG_2043): γράμματα μαζί με ψηφία, ή αρκετά μεγάλη. */
const telling = (k: string) => (/^\d+$/.test(k) ? k.length >= 6 : k.length >= (/\d/.test(k) ? 4 : 6));
export function photoFinder(refs: PhotoRef[]): PhotoFinder {
  const ean = new Map<string, string[]>(), key = new Map<string, Key[]>();
  for (const r of refs) {
    if (!r.id) continue;
    const id = r.id, g = gtin14(r.barcode);
    if (g) ean.set(g, [...(ean.get(g) ?? []), id]);
    for (const [k, by] of [[modelKey(r.model), "model"], [modelKey(r.code), "code"]] as const) if (telling(k) && !key.get(k)?.some((x) => x.id === id)) key.set(k, [...(key.get(k) ?? []), { id, by }]);
  }
  return { ean, key };
}

const WORD = /[\p{L}\p{N}]+/gu;
/** Σειρά μέσα στο προϊόν: το πρώτο μικρό νούμερο μετά το μοντέλο, αλλιώς λέξη που λέει τι δείχνει, αλλιώς στη μέση. */
function orderOf(rest: string[]): number {
  const n = rest.find((w) => /^\d{1,4}$/.test(w));
  if (n) return Number(n);
  return rest.some((w) => /^(main|front|hero|kyria|κυρια|κύρια)$/i.test(w)) ? 0 : 500;
}
/** Η σειρά όταν το προϊόν δεν βγήκε από το όνομα: ό,τι νούμερο έχει μέσα του. */
export const orderOfName = (path: string) => orderOf(fileName(path).replace(/\.[^.]+$/, "").match(WORD) ?? []);
function look(text: string, f: PhotoFinder): Match | null {
  const words = text.match(WORD) ?? [];
  for (const [i, w] of words.entries()) {
    const g = /^(\d{8}|\d{12,14})$/.test(w) ? gtin14(w) : null, ids = g ? f.ean.get(g) : undefined;
    if (ids) return ids.length === 1 ? { id: ids[0], by: "barcode", order: orderOf(words.slice(i + 1)) } : { ask: ids };
  }
  // «RB-645/N4» στο όνομα είναι τρεις λέξεις: δοκιμάζουμε κάθε σειρά από διπλανές, κερδίζει η μακρύτερη
  const hits: { keys: Key[]; len: number; end: number; at: number }[] = [];
  for (let i = 0; i < words.length; i++) for (let j = i + 1, k = ""; j <= words.length && j - i <= 6; j++) { k += modelKey(words[j - 1]); const keys = f.key.get(k); if (keys) hits.push({ keys, len: k.length, end: j, at: i }); }
  if (!hits.length) return null;
  const best = hits.reduce((a, b) => (b.len > a.len ? b : a));
  // «WM-70-1»: το WM701 ή η πρώτη του WM70; Δεν το ξέρουμε
  const inside = hits.find((h) => h !== best && h.at === best.at && h.end === best.end - 1 && /^\d{1,2}$/.test(words[best.end - 1]));
  const other = hits.filter((h) => h.end <= best.at || h.at >= best.end); // δύο μοντέλα στο ίδιο όνομα, π.χ. φωτογραφία σετ
  const ids = [...new Set([best, ...(inside ? [inside] : []), ...other].flatMap((h) => h.keys.map((x) => x.id)))];
  return ids.length === 1 ? { id: ids[0], by: best.keys[0].by, order: orderOf(words.slice(best.end)) } : { ask: ids };
}

/** Πρώτα το όνομα του αρχείου, μετά οι φάκελοι από τον πιο κοντινό. Ό,τι δεν είναι σίγουρο επιστρέφει τις πιθανότητες. */
export function matchPhoto(path: string, f: PhotoFinder): Match | null {
  const p = parts(path), name = fileName(path).replace(/\.[^.]+$/, "");
  const own = look(name, f);
  if (own && "id" in own) return own;
  for (const folder of p.slice(0, -1).reverse()) {
    const m = look(folder, f);
    // όνομα με δύο πιθανά προϊόντα: ο φάκελος αποφασίζει, αν δείχνει ένα από αυτά
    if (m && "id" in m && (!own || own.ask.includes(m.id))) return { ...m, order: orderOfName(path) };
    if (m && !own) return m;
  }
  return own;
}

export interface Shot { id: string; path: string; order: number; width: number; height: number; plainEdge: number | null; phash: string }
/** main: κύρια · ok · scene: σκηνικό ή χρωματιστό φόντο · small · drawing: σχέδιο ή ετικέτα · strip: λωρίδα · twin: ίδια με άλλη, μικρότερη */
export type Tag = "main" | "ok" | "scene" | "small" | "drawing" | "strip" | "twin";
export interface Placed<T> { shot: T; tag: Tag; twinOf?: string }

const byName = new Intl.Collator("el", { numeric: true });
const side = (s: Shot) => Math.max(s.width, s.height);
const tagOf = (s: Shot): Tag => nonPhotoName(`https://x/${encodeURIComponent(fileName(s.path))}`) ? "drawing" : side(s) / Math.max(1, Math.min(s.width, s.height)) > MAX_ASPECT ? "strip" : side(s) < GOOD_PX ? "small" : s.plainEdge != null && s.plainEdge < MIN_PLAIN_EDGE ? "scene" : "ok";
const LAST: Tag[] = ["drawing", "strip", "twin"];

/** Οι φωτογραφίες ενός προϊόντος με τη σειρά που θα μπουν: πρώτη η κύρια, στο τέλος σχέδια και διπλές. */
export function arrange<T extends Shot>(shots: T[]): Placed<T>[] {
  const sorted = [...shots].sort((a, b) => a.order - b.order || byName.compare(fileName(a.path), fileName(b.path)));
  const twins = dedupeShots(sorted.map((s, seq) => ({ sourceFile: s.id, seq, phash: s.phash, width: s.width, height: s.height, srcBytes: 0 }))).dropped, name = new Map(sorted.map((s) => [s.id, fileName(s.path)]));
  const all = sorted.map((shot): Placed<T> => (twins.has(shot.id) ? { shot, tag: "twin", twinOf: name.get(twins.get(shot.id)!) } : { shot, tag: tagOf(shot) }));
  const main = all.find((x) => x.tag === "ok");
  if (main) main.tag = "main";
  const rank = (x: Placed<T>) => (x === main ? 0 : LAST.includes(x.tag) ? 2 : 1);
  return all.map((x, i) => ({ x, i })).sort((a, b) => rank(a.x) - rank(b.x) || a.i - b.i).map(({ x }) => x);
}
