/** Καθαρή μορφοποίηση της γραμμής υγείας του server (lib/health.ts). */
export interface HealthSample {
  rssMb: number;
  heapUsedMb: number;
  heapTotalMb: number;
  /** Buffers/ArrayBuffers (σε MB) — εδώ μετριούνται εικόνες, αρχεία, απαντήσεις δικτύου */
  externalMb: number;
  /** rss μείον heap και buffers: native μνήμη (libvips/sharp, Prisma engine, κατακερματισμός) */
  nativeMb: number;
  /** καθυστέρηση του event loop σε ms */
  lagP99: number;
  lagMax: number;
  jobs: { key: string; at: number }[];
}

const sec = (ms: number) => `${Math.round(ms / 1000)}″`;

export function healthLine(s: HealthSample, now: number): string {
  const jobs = s.jobs.length ? s.jobs.map((j) => `${j.key} ${sec(now - j.at)}`).join(", ") : "καμία";
  return `[health] rss ${s.rssMb}MB · heap ${s.heapUsedMb}/${s.heapTotalMb}MB · buffers ${s.externalMb}MB · native ${s.nativeMb}MB · καθυστέρηση p99 ${s.lagP99}ms max ${s.lagMax}ms · εργασίες: ${jobs}`;
}

/** Γραμμή όταν ο server «πάγωσε»: πόσο έμεινε χωρίς να απαντά και τι έτρεχε εκείνη την ώρα. */
export function stallLine(stallMs: number, s: Omit<HealthSample, "lagP99" | "lagMax" | "externalMb" | "nativeMb">, now: number): string {
  const jobs = s.jobs.length ? s.jobs.map((j) => `${j.key} ${sec(now - j.at)}`).join(", ") : "καμία";
  return `[health] ΠΑΓΩΣΕ για ${(stallMs / 1000).toFixed(1)}″ · rss ${s.rssMb}MB · heap ${s.heapUsedMb}/${s.heapTotalMb}MB · εργασίες: ${jobs}`;
}

/**
 * Δικλείδα μνήμης: όταν η μνήμη της διεργασίας περάσει το όριο, ο server κλείνει μόνος του και
 * το Docker τον ξαναξεκινά — προτού γεμίσει και παγώσει χωρίς να απαντά σε κανέναν.
 * Το όριο μετρά μόνο αν η διεργασία είναι ήδη λίγη ώρα ζωντανή (αλλιώς θα έκλεινε στο ξεκίνημα).
 */
export function overMemory(rssMb: number, limitMb: number, upMs: number): boolean {
  return limitMb > 0 && upMs > 120_000 && rssMb >= limitMb;
}

export function memGuardLine(rssMb: number, limitMb: number): string {
  return `[health] ΟΡΙΟ ΜΝΗΜΗΣ: rss ${rssMb}MB ≥ ${limitMb}MB — κλείνω για να με ξαναξεκινήσει το Docker`;
}
