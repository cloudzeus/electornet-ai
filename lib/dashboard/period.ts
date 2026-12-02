/**
 * Περίοδος ανάλυσης του dashboard (ώρα Αθήνας): ?p=today|7|30|month|90 ή ?from=YYYY-MM-DD&to=YYYY-MM-DD.
 * Κάθε περίοδος συγκρίνεται με την αμέσως προηγούμενη ίδιας διάρκειας (σήμερα → χθες την ίδια ώρα).
 */
export const TZ = "Europe/Athens";
const DAY = 86_400_000;
const tzOffset = (d: Date) => new Date(d.toLocaleString("en-US", { timeZone: TZ })).getTime() - new Date(d.toLocaleString("en-US", { timeZone: "UTC" })).getTime();
const ymdParts = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d).split("-").map(Number);
/** μεσάνυχτα Αθήνας για y/m/d (ο μήνας από 1· οι υπερχειλίσεις διορθώνονται από το Date.UTC) */
const athensMidnight = (y: number, m: number, d: number) => { const utc = Date.UTC(y, m - 1, d); return new Date(utc - tzOffset(new Date(utc))); };

/** μεσάνυχτα Αθήνας, `daysAgo` ημέρες πριν (αρνητικό = μελλοντικά) */
export function dayStart(daysAgo = 0, now = new Date()): Date {
  const [y, m, d] = ymdParts(now);
  return athensMidnight(y, m, d - daysAgo);
}
export const dayKey = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
/** πόσες ημερολογιακές ημέρες (Αθήνα) από το a στο b */
export const dayDiff = (a: Date, b: Date) => { const [y1, m1, d1] = ymdParts(a), [y2, m2, d2] = ymdParts(b); return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / DAY); };
export const athensHour = (d: Date) => Number(new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", hourCycle: "h23" }).format(d));
/** 0 = Δευτέρα … 6 = Κυριακή */
export const athensWeekday = (d: Date) => ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(new Intl.DateTimeFormat("en-GB", { timeZone: TZ, weekday: "short" }).format(d));
const dm = (d: Date) => d.toLocaleDateString("el-GR", { timeZone: TZ, day: "numeric", month: "numeric" });
const hm = (d: Date) => d.toLocaleTimeString("el-GR", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });

export type PeriodKey = "today" | "7" | "30" | "month" | "90" | "custom";
export const PERIODS: { key: Exclude<PeriodKey, "custom">; label: string }[] = [
  { key: "today", label: "Σήμερα" }, { key: "7", label: "7 ημέρες" }, { key: "30", label: "30 ημέρες" }, { key: "month", label: "Αυτός ο μήνας" }, { key: "90", label: "90 ημέρες" },
];

export interface Period {
  key: PeriodKey;
  from: Date; to: Date; prevFrom: Date; prevTo: Date;
  bucket: "hour" | "day" | "week";
  /** «26/11 – 2/12» */
  label: string; prevLabel: string;
  fromYmd: string; toYmd: string;
  /** για την κρυφή μνήμη: αλλάζει μόνο του όταν αλλάζει η ημέρα */
  id: string;
}
/** Ό,τι χρειάζεται ο browser (χωρίς Date) */
export type PeriodInfo = Pick<Period, "key" | "label" | "prevLabel" | "fromYmd" | "toYmd">;
export const periodInfo = (p: Period): PeriodInfo => ({ key: p.key, label: p.label, prevLabel: p.prevLabel, fromYmd: p.fromYmd, toYmd: p.toYmd });

const parseYmd = (s?: string) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s ?? ""); return m ? athensMidnight(+m[1], +m[2], +m[3]) : null; };
const range = (a: Date, b: Date) => { const last = new Date(b.getTime() - 1); return dayKey(a) === dayKey(last) ? dm(a) : `${dm(a)} – ${dm(last)}`; };

export function parsePeriod(sp: { p?: string; from?: string; to?: string }, now = new Date()): Period {
  const make = (key: PeriodKey, from: Date, to: Date, prevFrom: Date, prevTo: Date, label?: string, prevLabel?: string): Period => {
    const days = dayDiff(from, new Date(to.getTime() - 1)) + 1;
    return {
      key, from, to, prevFrom, prevTo,
      bucket: key === "today" ? "hour" : days > 92 ? "week" : "day",
      label: label ?? range(from, to), prevLabel: prevLabel ?? range(prevFrom, prevTo),
      fromYmd: dayKey(from), toYmd: dayKey(new Date(to.getTime() - 1)),
      id: `${key}:${dayKey(from)}:${dayKey(now)}`,
    };
  };
  const f = parseYmd(sp.from), t = parseYmd(sp.to);
  if (f && t && f <= t && dayDiff(f, t) <= 366) {
    const to = new Date(Math.min(now.getTime(), athensMidnight(...(ymdParts(t) as [number, number, number])).getTime() + DAY));
    // η προηγούμενη περίοδος ξεκινά σε μεσάνυχτα (ίδιες ημέρες) ώστε οι κάδοι των δύο γραμμών να συμπίπτουν
    const [fy, fm, fd] = ymdParts(f);
    const prevFrom = athensMidnight(fy, fm, fd - (dayDiff(f, t) + 1));
    return { ...make("custom", f, to, prevFrom, new Date(Math.min(f.getTime(), prevFrom.getTime() + (to.getTime() - f.getTime())))), id: `custom:${dayKey(f)}:${dayKey(t)}:${dayKey(now)}` };
  }
  switch (sp.p) {
    case "today": return make("today", dayStart(0, now), now, dayStart(1, now), new Date(now.getTime() - DAY), `Σήμερα έως ${hm(now)}`, `χθες έως ${hm(now)}`);
    case "30": case "90": {
      const n = Number(sp.p);
      return make(sp.p, dayStart(n - 1, now), now, dayStart(2 * n - 1, now), new Date(now.getTime() - n * DAY));
    }
    case "month": {
      const [y, m, d] = ymdParts(now);
      const from = athensMidnight(y, m, 1), prevFrom = athensMidnight(y, m - 1, 1);
      // ίδιες ημέρες του προηγούμενου μήνα (έως την ίδια ώρα)· ποτέ πέρα από την αρχή του τρέχοντος
      const prevTo = new Date(Math.min(from.getTime(), prevFrom.getTime() + (now.getTime() - from.getTime())));
      return make("month", from, now, prevFrom, prevTo, `${now.toLocaleDateString("el-GR", { timeZone: TZ, month: "long" })} έως ${d}/${m}`);
    }
    default: return make("7", dayStart(6, now), now, dayStart(13, now), new Date(now.getTime() - 7 * DAY));
  }
}

/** Οι κάδοι του γραφήματος (ώρες, ημέρες ή εβδομάδες) και σε ποιον πέφτει μια στιγμή της περιόδου ή της προηγούμενης. */
export function buckets(p: Period) {
  if (p.bucket === "hour") {
    const n = 24;
    const labels = Array.from({ length: n }, (_, h) => `${String(h).padStart(2, "0")}:00`);
    return { n, labels, full: labels, index: (t: Date) => athensHour(t) };
  }
  const days = dayDiff(p.from, new Date(p.to.getTime() - 1)) + 1;
  const step = p.bucket === "week" ? 7 : 1;
  const n = Math.ceil(days / step);
  const starts = Array.from({ length: n }, (_, i) => new Date(p.from.getTime() + i * step * DAY + 3_600_000 * 3)); // +3ω: μακριά από αλλαγή ώρας
  const wd = (d: Date) => d.toLocaleDateString("el-GR", { timeZone: TZ, weekday: "short" });
  const labels = starts.map((d) => dm(d));
  const full = starts.map((d) => (step === 1 ? `${wd(d)} ${dm(d)}` : `Εβδομάδα από ${dm(d)}`));
  return {
    n, labels, full,
    index: (t: Date, prev = false) => Math.floor(dayDiff(prev ? p.prevFrom : p.from, t) / step),
  };
}
