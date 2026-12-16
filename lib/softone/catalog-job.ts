import { syncCatalog, syncPrices, type Trigger } from "@/lib/softone/catalog";
import { projectCatalog, projectOffers } from "@/lib/softone/project";
import { projectSetStock, syncSets } from "@/lib/softone/sets";
import { refreshProductDocs, embedStale } from "@/lib/vector/index";
import { refreshSalesText } from "@/lib/vector/sales-text";

const STEP: Record<string, string> = { "cat-webcat": "κατηγορίες web", "cat-specs": "ομάδες χαρακτηριστικών", "cat-items": "είδη", "cat-offers": "προσφορές / Εξαίρεση Web" };

/**
 * Ο πλήρης κύκλος καταλόγου: ανάγνωση από το SoftOne (μόνο ανάγνωση) → προβολή στο κατάστημα
 * (με την «Εξαίρεση Web») → ευρετήριο Ερμή → set ειδών. Τον καλούν το `/api/cron/softone-catalog`
 * και ο εσωτερικός scheduler. Επιστρέφει και ένα μήνυμα για άνθρωπο.
 */
export async function runCatalogJob(mode: "delta" | "full", trigger: Trigger) {
  const sync = await syncCatalog(mode, trigger);
  const failed = sync.filter((x) => !x.ok);
  if (failed.length) {
    return { ok: false, mode, sync, project: null, index: null, sets: null, message: `Ο συγχρονισμός σταμάτησε στο βήμα «${STEP[failed[0].kind] ?? failed[0].kind}»: ${failed[0].error ?? "άγνωστο σφάλμα"}. Το κατάστημα δεν άλλαξε.` };
  }
  // Χωρίς επιτυχή συγχρονισμό δεν αγγίζουμε ούτε το κατάστημα ούτε το ευρετήριο
  const project = await projectCatalog(trigger);
  // ADVISOR_INDEX=off: παραλείπει όλο το ευρετήριο του Ερμή (διάβασμα ειδών + embeddings).
  // Διακόπτης ανάγκης όταν τα embeddings σκάνε ή η μνήμη του server τρέχει — ο κατάλογος και το κατάστημα συνεχίζουν κανονικά.
  const skipIndex = process.env.ADVISOR_INDEX === "off";
  if (skipIndex) console.warn("[vector] ευρετήριο Ερμή κλειστό (ADVISOR_INDEX=off) — ο κατάλογος συνεχίζει χωρίς αυτό");
  // «Για ποιον είναι»: λίγα ανά πέρασμα, ώστε ένα τρέξιμο να μη γεμίσει ποτέ με κλήσεις AI. Το πρώτο
  // γέμισμα όλου του καταλόγου γίνεται χειροκίνητα (scripts/sales-text.ts) — εδώ μένουν τα αλλαγμένα.
  // ADVISOR_SALES_TEXT=off το κλείνει χωρίς να σταματήσει τίποτε άλλο.
  const sales = skipIndex || process.env.ADVISOR_SALES_TEXT === "off" ? null
    : await refreshSalesText(Number(process.env.ADVISOR_SALES_TEXT_LIMIT ?? 150)).catch((e) => ({ error: String(e) }) as const);
  const index = skipIndex
    ? { docs: null, emb: { embedded: 0, remaining: 0, tokens: 0, costUsd: 0, error: undefined as string | undefined }, skipped: true as const }
    : { docs: await refreshProductDocs(), emb: await embedStale(3000) };
  // «Set ειδών» (bundles): μέλη και απόθεμα → το απόθεμα του set στο προϊόν. Ανεξάρτητο — αποτυχία εδώ δεν σταματά τον κατάλογο.
  const sets = await syncSets(trigger).then(async (r) => ({ ...r, stockUpdated: r.ok ? await projectSetStock() : 0 })).catch((e) => ({ ok: false, error: String(e) }));
  const items = sync.find((x) => x.kind === "cat-items");
  const p = project.result?.products;
  const ok = project.ok !== false && !index.emb.error;
  const parts = [
    `${mode === "full" ? "Πλήρης" : "Σύντομος"} συγχρονισμός: ${items?.fetched ?? 0} είδη διαβάστηκαν (${items?.created ?? 0} νέα, ${items?.updated ?? 0} αλλαγμένα${items?.missing ? `, ${items.missing} λείπουν` : ""})`,
    project.ok ? `κατάστημα: ${p?.created ?? 0} νέα, ${p?.updated ?? 0} ενημερώθηκαν, ${p?.deactivated ?? 0} αποσύρθηκαν` : `η προβολή στο κατάστημα απέτυχε: ${project.error}`,
    "skipped" in index ? "ευρετήριο Ερμή: κλειστό" : index.emb.error ? `ευρετήριο Ερμή: ${index.emb.error}` : null,
    sales && "error" in sales ? `«για ποιον είναι»: ${sales.error}` : sales && sales.written ? `«για ποιον είναι»: ${sales.written} νέα${sales.remaining ? `, μένουν τουλάχιστον ${sales.remaining}` : ""}` : null,
    sets.ok === false ? `set ειδών: ${sets.error ?? "σφάλμα"}` : null,
  ].filter(Boolean);
  return { ok, mode, sync, project, index, sets, message: parts.join(" · ") };
}

/** Συχνό πέρασμα τιμών: «Τιμή Web» του SoftOne → καθρέφτης → τιμή προϊόντος, ιστορικό τιμών και προσφορές. Χωρίς αλλαγή δεν αγγίζει το κατάστημα. */
export async function runPriceJob(trigger: Trigger) {
  const r = await syncPrices(trigger);
  if (!r.ok) return { ok: false, message: `Η ανάγνωση τιμών απέτυχε: ${r.error ?? "άγνωστο σφάλμα"}. Το κατάστημα δεν άλλαξε.` };
  if (!r.updated) return { ok: true, idle: true, message: `${r.fetched} τιμές ελέγχθηκαν, καμία αλλαγή` };
  const o = await projectOffers();
  return { ok: true, message: `${r.fetched} τιμές ελέγχθηκαν · ${r.updated} άλλαξαν στο SoftOne · ${o.priceChanges} νέες τιμές στο κατάστημα` };
}
