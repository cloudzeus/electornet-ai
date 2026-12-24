import "server-only";
import { db } from "@/lib/db";
import { configForHeaders, UserError } from "@/lib/catalog/foreign-import/core";
import { NO_WEB_CATEGORY, guessCategory } from "@/lib/catalog/foreign-import/plan-core";
import { pathCategoryCandidates, type PathCategory } from "@/lib/catalog/foreign-import/server";
import { aiAsks, cleanPicks, groupStuck, type CatGroup } from "@/lib/catalog/xml-import/fix-core";
import { groupedCategories, suggestProductCategories } from "@/lib/catalog/category-ai";
import { categoryOptions } from "@/lib/catalog/foreign-import/options";
import { mergeEdits } from "@/lib/catalog/xml-import/diff-core";
import { loadFeed } from "@/lib/catalog/xml-import/feed";

/**
 * Επίλυση σφαλμάτων από τη λίστα, χωρίς να γυρίσει ο χρήστης στα βήματα της αντιστοίχισης. Το συχνότερο: η κατηγορία
 * του προμηθευτή δείχνει σε δική μας κατηγορία χωρίς ομάδα χαρακτηριστικών, άρα το είδος δεν μπορεί να πάρει web
 * κατηγορία στο SoftOne. Η διόρθωση αλλάζει την αντιστοίχιση **της τιμής του προμηθευτή** (ισχύει για όλα τα προϊόντα
 * με αυτή την τιμή, και για τα επόμενα τρεξίματα) και ξαναβάζει στην ουρά όσα είχαν κολλήσει εκεί.
 */
async function categoryHeader(feedId: string) {
  const feed = await loadFeed(feedId);
  const headers = feed.cfg.headers ?? [];
  const cols = Object.entries(configForHeaders(feed.cfg.saved, headers).columns);
  const hit = cols.find(([, t]) => t.kind === "category"), name = cols.find(([, t]) => t.kind === "field" && t.key === "name");
  if (!hit) throw new UserError("Το feed δεν έχει στήλη κατηγορίας — όρισέ την στην «Αλλαγή αντιστοίχισης».");
  return { feed, header: headers[Number(hit[0])], nameHeader: name ? headers[Number(name[0])] : "" };
}

/** Οι γραμμές με σφάλμα κατηγορίας, μαζί με την τιμή κατηγορίας του προμηθευτή που έχει η καθεμία. */
async function stuck(feedId: string, header: string, nameHeader = "") {
  // Και οι δύο μορφές: γραμμή που απέτυχε στην εισαγωγή (`error`) και γραμμή που βγήκε από την ουρά πριν δοκιμάσει
  // (`problem`, από τον έλεγχο με το SoftOne) — αλλιώς η διόρθωση δεν βρίσκει ό,τι έχει ήδη αποκλειστεί.
  const rows = await db.supplierFeedItem.findMany({ where: { feedId, status: { in: ["error", "review"] }, OR: [{ error: { contains: NO_WEB_CATEGORY } }, { problem: { contains: NO_WEB_CATEGORY } }] }, select: { id: true, sku: true, payload: true, edits: true } });
  return rows.map((r) => {
    const m = mergeEdits((r.payload ?? {}) as Record<string, string>, (r.edits ?? null) as Record<string, string> | null).merged;
    return { id: r.id, sku: r.sku, value: (m[header] ?? "").trim(), name: nameHeader ? m[nameHeader] ?? "" : "", merged: m };
  });
}

export async function categoryFixInfo(feedId: string, sku: string): Promise<{ value: string; same: number; /** πρόταση από τα ονόματα των προϊόντων — ο χρήστης την αλλάζει αν δεν ταιριάζει */ suggested: string | null; options: { id: string; name: string }[] }> {
  const { feed, header, nameHeader } = await categoryHeader(feedId);
  const rows = await stuck(feedId, header, nameHeader);
  const me = rows.find((r) => r.sku === sku);
  if (!me) throw new UserError("Το προϊόν δεν έχει πια αυτό το σφάλμα — ανανέωσε τη λίστα.");
  if (!me.value) throw new UserError("Το προϊόν δεν έχει κατηγορία στο feed — άνοιξέ το και συμπλήρωσέ την.");
  const same = rows.filter((r) => r.value === me.value);
  const [options, paths] = await Promise.all([groupedCategories(), categoryOptions()]);
  const now = feed.cfg.saved.categoryMap?.[me.value];
  const suggested = guessCategory(same.map((r) => r.name), options, (now && paths.find((p) => p.id === now)?.path) || "");
  return { value: me.value, same: same.length, suggested, options: options.map((o) => ({ id: o.id, name: o.path })) };
}

export async function fixCategory(feedId: string, value: string, categoryId: string): Promise<{ queued: number }> {
  const { feed, header } = await categoryHeader(feedId);
  if (!(await groupedCategories()).some((o) => o.id === categoryId)) throw new UserError("Αυτή η κατηγορία δεν έχει ομάδα χαρακτηριστικών — διάλεξε άλλη.");
  const raw = await db.supplierFeed.findUniqueOrThrow({ where: { id: feedId }, select: { config: true } });
  const config = (raw.config ?? {}) as { saved?: { categoryMap?: Record<string, string | null> } };
  await db.supplierFeed.update({ where: { id: feedId }, data: { config: { ...config, saved: { ...feed.cfg.saved, ...config.saved, categoryMap: { ...config.saved?.categoryMap, [value]: categoryId } } } as object } });
  const ids = (await stuck(feedId, header)).filter((r) => r.value === value).map((r) => r.id);
  return { queued: await requeue(ids) };
}

/** Οι διορθωμένες γραμμές ξαναμπαίνουν στην ουρά — και όσες είχαν βγει από αυτήν με `problem`. */
async function requeue(ids: string[]): Promise<number> {
  if (!ids.length) return 0;
  const r = await db.supplierFeedItem.updateMany({ where: { id: { in: ids }, status: { in: ["error", "review"] } }, data: { status: "queued", error: null, problem: null } });
  return r.count;
}

/** «Πρότεινε με AI» για μία γραμμή: το AI διαβάζει το όνομα και την κατηγορία του προμηθευτή και διαλέγει από τις ίδιες επιλογές. */
export async function categoryFixAi(feedId: string, sku: string): Promise<{ categoryId: string | null; sure: boolean }> {
  const { header, nameHeader } = await categoryHeader(feedId);
  const me = (await stuck(feedId, header, nameHeader)).find((r) => r.sku === sku);
  if (!me) throw new UserError("Το προϊόν δεν έχει πια αυτό το σφάλμα — ανανέωσε τη λίστα.");
  if (!me.name.trim()) throw new UserError("Το προϊόν δεν έχει όνομα για να προταθεί κατηγορία — διάλεξέ τη με το χέρι.");
  const g = (await suggestProductCategories([{ key: sku, name: me.name, extra: me.value ? `Κατηγορία προμηθευτή: ${me.value}` : undefined }])).guesses[0];
  return { categoryId: g?.categoryId ?? null, sure: !!g?.sure };
}

/**
 * **Μαζική αντιστοίχιση**: όλες οι κατηγορίες του προμηθευτή που μπλοκάρουν, με τα τεκμήρια κάθε υποψήφιας — μνήμη,
 * ίδιο όνομα/συνώνυμο, παρόμοια είδη, **κάλυψη χαρακτηριστικών** («Χαρακτηριστικά 7/12»: πόσες από τις ετικέτες των
 * ειδών της διαδρομής υπάρχουν στην ομάδα χαρακτηριστικών της κατηγορίας) και παρόμοια προηγούμενη απόφαση (RAG).
 * Μόνο ανάγνωση, και μόνο πάνω στις μπλοκαρισμένες γραμμές — όχι σε όλο το feed.
 *
 * Υποψήφιες και επιλογές είναι ΜΟΝΟ κατηγορίες με ομάδα χαρακτηριστικών: χωρίς ομάδα το είδος θα ξανακολλούσε.
 */
export async function categoryGroups(feedId: string): Promise<{ paths: PathCategory[]; memoryOn: boolean; /** γραμμές χωρίς καμία κατηγορία στο feed — θέλουν άνοιγμα του προϊόντος */ noValue: number; items: number; options: { id: string; name: string }[] }> {
  const { feed, header, nameHeader } = await categoryHeader(feedId);
  const rows = await stuck(feedId, header, nameHeader);
  if (!rows.length) throw new UserError("Καμία γραμμή δεν μπλοκάρει για κατηγορία — ανανέωσε τη λίστα.");
  const headers = feed.cfg.headers ?? [];
  const matrix = [headers, ...rows.map((r) => headers.map((h) => r.merged[h] ?? ""))];
  const [res, allowed] = await Promise.all([
    pathCategoryCandidates(matrix, 0, configForHeaders(feed.cfg.saved, headers)),
    groupedCategories(),
  ]);
  const ok = new Set(allowed.map((o) => o.id));
  const { noValue } = groupStuck(rows);
  return {
    paths: res.paths.map((p) => ({ ...p, candidates: p.candidates.filter((c) => ok.has(c.categoryId)) })),
    memoryOn: res.memoryOn, noValue, items: rows.length,
    options: allowed.map((o) => ({ id: o.id, name: o.path })),
  };
}

/** Οι μπλοκαρισμένες κατηγορίες ανά γραφή του προμηθευτή (φθηνό: μόνο βάση). */
const stuckGroups = async (feedId: string): Promise<{ groups: CatGroup[]; header: string }> => {
  const { header, nameHeader } = await categoryHeader(feedId);
  return { groups: groupStuck(await stuck(feedId, header, nameHeader)).groups, header };
};

/**
 * «Πρότεινε με AI για όλες»: **μία ερώτηση ανά κατηγορία προμηθευτή**, όχι ανά προϊόν — το AI βλέπει τα ονόματα
 * λίγων ειδών της και διαλέγει από τις ίδιες κατηγορίες. Οι προτάσεις επιστρέφονται, δεν εφαρμόζονται.
 */
export async function categoryGroupsAi(feedId: string, decided: Record<string, string | null>): Promise<{ picks: Record<string, { categoryId: string | null; sure: boolean }>; asked: number; left: number }> {
  const { groups } = await stuckGroups(feedId);
  const asks = aiAsks(groups, decided);
  if (!asks.length) throw new UserError("Δεν έμεινε κατηγορία χωρίς απόφαση που να έχει ονόματα ειδών.");
  const r = await suggestProductCategories(asks);
  return { picks: Object.fromEntries(r.guesses.map((g) => [g.key, { categoryId: g.categoryId, sure: !!g.sure }])), asked: r.asked, left: r.left };
}

/**
 * Μαζική εφαρμογή: οι επιλογές (γραφή προμηθευτή → δική μας κατηγορία) σώζονται στον χάρτη του feed — άρα ισχύουν
 * και στα επόμενα τρεξίματα — και όλα τα μπλοκαρισμένα είδη τους ξαναμπαίνουν στην ουρά. Ό,τι δεν περνά τον έλεγχο
 * επιστρέφεται ως `dropped` αντί να σωθεί σιωπηλά.
 */
export async function fixCategories(feedId: string, picks: Record<string, string>): Promise<{ values: number; queued: number; dropped: string[] }> {
  const { groups } = await stuckGroups(feedId);
  const allowed = new Set((await groupedCategories()).map((o) => o.id));
  const { picks: use, dropped } = cleanPicks(picks, groups, allowed);
  const values = Object.keys(use);
  if (!values.length) return { values: 0, queued: 0, dropped };
  const feed = await loadFeed(feedId);
  const raw = await db.supplierFeed.findUniqueOrThrow({ where: { id: feedId }, select: { config: true } });
  const config = (raw.config ?? {}) as { saved?: { categoryMap?: Record<string, string | null> } };
  await db.supplierFeed.update({ where: { id: feedId }, data: { config: { ...config, saved: { ...feed.cfg.saved, ...config.saved, categoryMap: { ...config.saved?.categoryMap, ...use } } } as object } });
  const ids = groups.filter((g) => use[g.value]).flatMap((g) => g.ids);
  return { values: values.length, queued: await requeue(ids), dropped };
}
