import { BANNER_ELEMENTS, type BannerDesign } from "./banner-design";

/** Τα σταθερά στοιχεία κάθε διάταξης, μπροστά → πίσω. Τα ελεύθερα στοιχεία (canvas) έχουν δική τους λίστα στη «Σχεδίαση». */
const FIXED: Record<BannerDesign["layout"], string[]> = {
  strip: ["sticker", "text", "products", "logo"],
  posts: ["sticker", "logo", "price", "title", "brand", "image", "energy"],
};

export interface Layer { id: string; label: string; hidden: boolean }

export const layersOf = (d: BannerDesign): Layer[] => (FIXED[d.layout] ?? FIXED.strip).map((id) => ({ id, label: BANNER_ELEMENTS[id] ?? id, hidden: !!d.hide?.includes(id) }));

/** Κρύβει ή επαναφέρει ένα σταθερό στοιχείο· δεν το σβήνει ποτέ. */
export function setHidden(d: BannerDesign, id: string, hidden: boolean): BannerDesign {
  if (!(id in BANNER_ELEMENTS)) return d;
  const hide = [...new Set([...(d.hide ?? []).filter((k) => k !== id), ...(hidden ? [id] : [])])];
  const { hide: _, ...rest } = d;
  return hide.length ? { ...rest, hide } : rest;
}

export interface History<T> { past: T[]; now: T; future: T[] }
const LIMIT = 50;
export const history = <T>(now: T): History<T> => ({ past: [], now, future: [] });
/** Νέο βήμα. `merge` = συνέχεια της ίδιας αλλαγής (πληκτρολόγηση, ρυθμιστής): αλλάζει το τωρινό χωρίς νέο βήμα αναίρεσης. */
export function commit<T>(h: History<T>, next: T, merge = false): History<T> {
  if (next === h.now || JSON.stringify(next) === JSON.stringify(h.now)) return h;
  return merge && h.past.length ? { past: h.past, now: next, future: [] } : { past: [...h.past, h.now].slice(-LIMIT), now: next, future: [] };
}
export const undo = <T>(h: History<T>): History<T> => (h.past.length ? { past: h.past.slice(0, -1), now: h.past[h.past.length - 1], future: [h.now, ...h.future] } : h);
export const redo = <T>(h: History<T>): History<T> => (h.future.length ? { past: [...h.past, h.now], now: h.future[0], future: h.future.slice(1) } : h);
