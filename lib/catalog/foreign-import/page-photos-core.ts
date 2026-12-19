// Σελίδα προϊόντος αντί για φωτογραφία: τι μπαίνει στη θέση της. Καθαρή TS — η ανάγνωση της σελίδας δίνεται απέξω (`page-photos`).
import { isPageUrl } from "@/lib/data-import/columns";
import type { ForeignRow } from "./core";

/**
 * Τι βρέθηκε σε μια διεύθυνση: οι φωτογραφίες της σελίδας (`notFor`: γραμμές που η σελίδα ΔΕΝ αναφέρει το μοντέλο / barcode τους),
 * «είναι ήδη φωτογραφία» (μένει όπως είναι), ή γιατί δεν διαβάστηκε.
 */
export type PageHit = { images: string[]; notFor?: number[] } | { keep: true } | { reason: string };
/** Τι ρωτάμε για μια σελίδα: μοντέλο για τη σειρά των φωτογραφιών και, ανά γραμμή που τη δίνει, τα αναγνωριστικά της. */
export type PageAsk = { hints: string[]; rows: { rowNo: number; ids: string[] }[] };
export const NOT_ABOUT = "δεν αναφέρει το μοντέλο ή το barcode της γραμμής";
/** Όσες χωρά και το δικό μας αρχείο φωτογραφιών. */
export const PAGE_PHOTOS_MAX = 10;
/** Σελίδα που δίνεται σε τόσες γραμμές δεν είναι σελίδα ενός προϊόντος· εικόνα που τη δηλώνουν τόσες σελίδες δεν είναι φωτογραφία προϊόντος. */
const SHARED = 3;

const where = (url: string) => { try { const u = new URL(url); return `${u.hostname.replace(/^www\./, "")}${u.pathname}`.slice(0, 60); } catch { return url.slice(0, 60); } };
const squash = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
/** Αναγνωριστικό αρκετά ισχυρό για να μη βρίσκεται κατά τύχη σε μια σελίδα: 5+ χαρακτήρες με ψηφίο. */
const strong = (s: string | undefined) => { const k = squash(s ?? ""); return k.length >= 5 && /\d/.test(k) ? k : null; };

/**
 * Το μοντέλο της γραμμής ως ΕΝΑ κομμάτι («WM-800A» → «wm800a»), για να μπαίνουν πρώτες οι φωτογραφίες της σελίδας που το έχουν στο
 * όνομα αρχείου. Ολόκληρο: ένα κομμάτι όπως «200» ταιριάζει και σε μικρογραφίες άλλων προϊόντων της σελίδας.
 */
export const pageHints = (row: ForeignRow): string[] => [strong(row.fields.factoryCode)].filter((x): x is string => !!x);

/** Με τι αναγνωρίζεται το προϊόν της γραμμής σε μια σελίδα: μοντέλο, κωδικός, barcode. Κενό = δεν ελέγχεται (η γραμμή δεν έχει κανένα). */
export function pageIds(row: ForeignRow): string[] {
  const ean = (row.fields.barcode ?? "").replace(/\D/g, "");
  return [...new Set([strong(row.fields.factoryCode), strong(row.fields.code), ean.length >= 8 && ean.length <= 14 ? ean : null].filter((x): x is string => !!x))];
}

/** Η ενεργειακή ετικέτα δεν είναι φωτογραφία προϊόντος (το site τη δείχνει χωριστά, από το EPREL): φεύγει από όσα δηλώνει η σελίδα. */
export const withoutLabels = (images: string[]) => images.filter((u) => !/eprel|energy[-_ ]?label|energielabel|energeiak/i.test(decodeURIComponent(u.split(/[?#]/)[0].split("/").pop() ?? "")));

/** Η σελίδα (κώδικας + διεύθυνση) αναφέρει κάποιο από τα αναγνωριστικά; Χωρίς αναγνωριστικά δεν μπορούμε να ξέρουμε → ναι. */
export function pageIsAbout(html: string, url: string, ids: string[]): boolean {
  if (!ids.length) return true;
  const hay = squash(`${url} ${html}`);
  return ids.some((k) => hay.includes(k));
}

/** Οι πιθανές σελίδες προϊόντων των γραμμών, μία φορά η καθεμία, με τις γραμμές που τη δίνουν. */
export function pagesOf(rows: ForeignRow[]): Map<string, PageAsk> {
  const out = new Map<string, PageAsk>();
  for (const r of rows) for (const u of new Set(r.media.image.filter(isPageUrl))) {
    const a = out.get(u) ?? { hints: pageHints(r), rows: [] };
    a.rows.push({ rowNo: r.rowNo, ids: pageIds(r) });
    out.set(u, a);
  }
  return out;
}

/** Εικόνα που τη δηλώνουν 3+ διαφορετικές σελίδες είναι λογότυπο ή γενική εικόνα του site, όχι φωτογραφία προϊόντος: φεύγει από όλες. */
export function dropShared(hits: Map<string, PageHit>): Map<string, PageHit> {
  const seen = new Map<string, number>();
  for (const h of hits.values()) if ("images" in h) for (const i of new Set(h.images)) seen.set(i, (seen.get(i) ?? 0) + 1);
  if (![...seen.values()].some((n) => n >= SHARED)) return hits;
  return new Map([...hits].map(([u, h]): [string, PageHit] => {
    if (!("images" in h)) return [u, h];
    const images = h.images.filter((i) => (seen.get(i) ?? 0) < SHARED);
    return [u, images.length ? { ...h, images } : { reason: "δείχνει μόνο εικόνες κοινές με άλλες σελίδες (λογότυπο ή γενική εικόνα του site)" }];
  }));
}

/**
 * Η γραμμή με τις σελίδες της αντικατεστημένες από τις φωτογραφίες τους (στην ίδια θέση, χωρίς διπλές). Σελίδα που δεν
 * διαβάστηκε, ή που δεν μιλά για το προϊόν της γραμμής, φεύγει από τις φωτογραφίες και το λέει προειδοποίηση· `hits` χωρίς τη
 * διεύθυνση = δεν πρόλαβε (όριο χρόνου). Γραμμή χωρίς σελίδες επιστρέφει η ίδια.
 */
export function withPagePhotos(row: ForeignRow, hits: Map<string, PageHit>): ForeignRow {
  if (!row.media.image.some(isPageUrl)) return row;
  const image: string[] = [], warnings = [...(row.warnings ?? [])];
  const no = (u: string, why: string) => warnings.push(`Σελίδα προϊόντος «${where(u)}»: ${why}`);
  for (const u of row.media.image) {
    const h = isPageUrl(u) ? hits.get(u) ?? null : undefined;
    if (h === undefined || (h && "keep" in h)) image.push(u);
    else if (!h) no(u, "δεν διαβάστηκε ακόμη (όριο χρόνου) — ξανακάνε προεπισκόπηση για να συνεχίσω από εκεί.");
    else if ("reason" in h) no(u, `${h.reason} — δεν πήραμε φωτογραφίες από εκεί.`);
    else if (h.notFor?.includes(row.rowNo)) no(u, `${NOT_ABOUT} — δεν πήραμε φωτογραφίες από εκεί, για να μη μπει φωτογραφία άλλου προϊόντος.`);
    else image.push(...h.images.slice(0, PAGE_PHOTOS_MAX));
  }
  return { ...row, media: { ...row.media, image: [...new Set(image)] }, ...(warnings.length ? { warnings } : {}) };
}

/**
 * Διαβάζει τις σελίδες λίγες μαζί (ευγένεια προς το site του προμηθευτή) μέχρι το όριο χρόνου· ό,τι δεν πρόλαβε λείπει από το
 * αποτέλεσμα. Σελίδα που δίνεται σε 3+ γραμμές δεν διαβάζεται καθόλου. Στο τέλος φεύγουν οι κοινές εικόνες (`dropShared`).
 */
export async function readPages(pages: Map<string, PageAsk>, read: (url: string, ask: PageAsk) => Promise<PageHit>, opts: { budgetMs: number; parallel?: number; now?: () => number }): Promise<Map<string, PageHit>> {
  const now = opts.now ?? Date.now, until = now() + opts.budgetMs, out = new Map<string, PageHit>(), queue: [string, PageAsk][] = [];
  for (const [u, a] of pages) {
    if (a.rows.length >= SHARED) out.set(u, { reason: `η ίδια σελίδα δίνεται σε ${a.rows.length} γραμμές του αρχείου, άρα δεν είναι η σελίδα ενός προϊόντος` });
    else queue.push([u, a]);
  }
  await Promise.all(Array.from({ length: Math.min(opts.parallel ?? 4, queue.length) }, async () => {
    for (let next = queue.shift(); next && now() < until; next = queue.shift()) out.set(next[0], await read(next[0], next[1]).catch((e: Error) => ({ reason: (e.message || "δεν διαβάστηκε").slice(0, 120) })));
  }));
  return dropShared(out);
}
