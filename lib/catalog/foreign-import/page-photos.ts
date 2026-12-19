import "server-only";
import { fetchPublicBytes } from "@/lib/net/safe-fetch";
import { readProductPage } from "@/lib/catalog/enrich-page";
import { blockedHost, isHomePage } from "@/lib/catalog/enrich-core";
import { pagesOf, pageIsAbout, readPages, withPagePhotos, withoutLabels, type PageAsk, type PageHit } from "./page-photos-core";
import type { ForeignRow } from "./core";

/**
 * Προμηθευτές που δίνουν τη σελίδα του προϊόντος αντί για φωτογραφίες: ανοίγουμε τη σελίδα και παίρνουμε τις φωτογραφίες που
 * δηλώνει η ίδια. Ίδιοι κανόνες με τον εμπλουτισμό (`readProductPage`): όχι συγκριτικά / marketplaces, σεβασμός του robots.txt,
 * καμία παράκαμψη προστασίας bot, μόνο δημόσιες διευθύνσεις.
 * Η σελίδα γίνεται δεκτή για μια γραμμή μόνο αν αναφέρει το μοντέλο, τον κωδικό ή το barcode της: λάθος σύνδεσμος = καμία φωτογραφία,
 * ποτέ φωτογραφία άλλου προϊόντος.
 * Γίνεται ΜΟΝΟ στην προεπισκόπηση: ο χρήστης εγκρίνει τις φωτογραφίες που είδε· η εκτέλεση δεν ξαναδιαβάζει σελίδες.
 */
// shortcut: μνήμη της διεργασίας (30′) και ~45″ ανά προεπισκόπηση (μερικές εκατοντάδες σελίδες), οι υπόλοιπες με νέα προεπισκόπηση·
// αν τα αρχεία με σελίδες φτάσουν τις χιλιάδες γραμμές, διάβασμα σε παρτίδες από τον οδηγό με πρόοδο
const cache = new Map<string, { at: number; hit: PageHit }>();
const TTL = 30 * 60_000;

async function look(url: string, ask: PageAsk): Promise<PageHit> {
  if (blockedHost(url)) return { reason: "είναι συγκριτικό / marketplace" };
  if (isHomePage(url)) return { reason: "είναι η αρχική σελίδα του site, όχι σελίδα προϊόντος" };
  // τι είναι η διεύθυνση: αρκεί η αρχή της απάντησης (διεύθυνση φωτογραφίας χωρίς κατάληξη μένει όπως είναι)
  let mime: string;
  try { mime = (await fetchPublicBytes(url, { max: 5 * 1024 * 1024, peek: 1, accept: "text/html,image/*;q=0.9", timeoutMs: 10_000 })).mime; }
  catch (e) { return { reason: ((e as Error).message || "δεν απαντά").replace(/\.$/, "").slice(0, 120) }; }
  if (mime.startsWith("image/")) return { keep: true };
  if (!mime.includes("html")) return { reason: `δεν είναι σελίδα ούτε φωτογραφία (${mime || "άγνωστος τύπος"})` };
  const p = await readProductPage(url, ask.hints);
  if (!p.ok) return { reason: p.reason };
  const images = withoutLabels(p.images);
  if (!images.length) return { reason: "η σελίδα δεν δηλώνει φωτογραφίες προϊόντος" };
  const notFor = ask.rows.filter((r) => !pageIsAbout(p.html, p.url, r.ids)).map((r) => r.rowNo);
  return { images, ...(notFor.length ? { notFor } : {}) };
}

/** Τι είναι μια διεύθυνση που δεν μοιάζει με φωτογραφία: σελίδα (με τις φωτογραφίες της), φωτογραφία χωρίς κατάληξη, ή γιατί δεν διαβάζεται. */
export async function pagePhotos(url: string, ask: PageAsk): Promise<PageHit> {
  // η απάντηση εξαρτάται και από τις γραμμές που ρωτούν (ποιες αναφέρει η σελίδα)
  const key = `${url}\n${ask.rows.map((r) => `${r.rowNo}:${r.ids.join(",")}`).join("|")}`, c = cache.get(key);
  if (c && Date.now() - c.at < TTL) return c.hit;
  const hit = await look(url, ask);
  // μόνο ό,τι βρέθηκε: μια αποτυχία (timeout, 5xx) ξαναδοκιμάζεται στην επόμενη προεπισκόπηση
  if (!("reason" in hit)) { if (cache.size > 5000) cache.clear(); cache.set(key, { at: Date.now(), hit }); }
  return hit;
}

/** Οι γραμμές, με κάθε σελίδα προϊόντος αντικατεστημένη από τις φωτογραφίες της (επί τόπου). Χωρίς σελίδες δεν κάνει καμία κλήση. */
export async function pagesToImages(rows: ForeignRow[], budgetMs = 45_000): Promise<void> {
  const pages = pagesOf(rows);
  if (!pages.size) return;
  const hits = await readPages(pages, pagePhotos, { budgetMs });
  for (const r of rows) { const n = withPagePhotos(r, hits); if (n !== r) { r.media = n.media; r.warnings = n.warnings; } }
}
