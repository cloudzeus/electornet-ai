import { BG_ZOOMS, type BgZoom } from "./banner-design";

/** Εικαστικό που ανέβηκε με μονόχρωμο (ή διάφανο) περιθώριο γύρω γύρω: πόση μεγέθυνση φόντου το κρύβει.
 * `data` = RGBA pixels (canvas getImageData). null = δεν έχει περιθώριο, ή δεν είναι περιθώριο (πάνω από 20 % της πλευράς). */
export function frameZoom(data: ArrayLike<number>, w: number, h: number): BgZoom | null {
  const same = (i: number) => (data[3] < 12 && data[i + 3] < 12) || (data[i + 3] >= 12 && Math.abs(data[i] - data[0]) <= 12 && Math.abs(data[i + 1] - data[1]) <= 12 && Math.abs(data[i + 2] - data[2]) <= 12);
  // μια γραμμή/στήλη είναι περιθώριο όταν σχεδόν όλα τα pixels της έχουν το χρώμα της γωνίας
  const line = (n: number, at: (k: number) => number) => { let ok = 0; for (let k = 0; k < n; k++) if (same(at(k) * 4)) ok++; return ok >= n * 0.98; };
  const run = (len: number, isEdge: (j: number) => boolean) => { let a = 0, b = 0; while (a < len && isEdge(a)) a++; while (b < len && isEdge(len - 1 - b)) b++; return a || b ? (Math.max(a, b) + 1) / len : 0; }; // +1: η μισή γραμμή της σμίκρυνσης
  const fy = run(h, (y) => line(w, (x) => y * w + x)), fx = run(w, (x) => line(h, (y) => y * w + x));
  const f = Math.max(fx, fy);
  if (f < 0.01 || f > 0.2) return null;
  const need = 100 / (1 - 2 * f) + 0.5;
  return BG_ZOOMS.find((z) => z >= need) ?? BG_ZOOMS[BG_ZOOMS.length - 1];
}
