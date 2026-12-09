import "server-only";
import { db } from "@/lib/db";
import { engine, engineConfigured } from "@/lib/b2b-engine/client";
import { foldGreek } from "@/lib/geo/regions";
import { portalLog } from "./log";
import { projectPartnerStock } from "./projection";

/**
 * Συσχέτιση κωδικών συνεργάτη ↔ καταλόγου Euronics (PartnerProductLink). Ο κατάλογος του eshop (Product/Variant,
 * από το SoftOne) είναι η πηγή αλήθειας. Σειρά: EAN → κωδικός μας → MPN+μάρκα. Ό,τι δεν είναι σίγουρο μένει
 * «pending» (με πρόταση όπου υπάρχει) και το εγκρίνει άνθρωπος στο /admin/synergates/antistoixisi.
 * Οι αποφάσεις ανθρώπου (approved / rejected / manual) δεν ξαναγράφονται ποτέ από το αυτόματο.
 */

export type MatchSummary = { scanned: number; auto: number; pending: number; suggested: number; kept: number };
type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

const MAX_ROWS = 5000;
const norm = (s: string | null | undefined) => foldGreek((s ?? "").trim().toLowerCase());

/** Όλες οι γραμμές αποθέματος του συνεργάτη από τη μηχανή, μία ανά κωδικό. */
async function partnerFeedSkus(partnerId: string) {
  const conns = await db.partnerConnection.findMany({ where: { partnerId }, select: { id: true } });
  const bySku = new Map<string, { externalSku: string; ean: string | null; mpn: string | null; brand: string | null; title: string | null }>();
  for (const c of conns) {
    for (let offset = 0; offset < MAX_ROWS; offset += 200) {
      const r = await engine.stock(c.id, { limit: 200, offset });
      if (!r.ok) {
        if (offset === 0) break; // σύνδεση χωρίς δεδομένα/επικοινωνία — προχώρα στην επόμενη
        throw new Error(r.error);
      }
      for (const row of r.data.rows) {
        const cur = bySku.get(row.externalSku);
        if (!cur || (!cur.ean && row.ean)) bySku.set(row.externalSku, { externalSku: row.externalSku, ean: row.ean, mpn: row.mpn, brand: row.brand, title: row.title });
      }
      if (r.data.rows.length < 200) break;
    }
  }
  return [...bySku.values()];
}

/** Τρέχει την αντιστοίχιση για έναν συνεργάτη και ενημερώνει τα PartnerProductLink. */
export async function runMatching(partnerId: string, staffId: string): Promise<Result<{ summary: MatchSummary }>> {
  if (!engineConfigured()) return { ok: false, error: "Η μηχανή αποθέματος δεν είναι ρυθμισμένη." };
  let feed;
  try { feed = await partnerFeedSkus(partnerId); } catch (e) { return { ok: false, error: e instanceof Error ? e.message : "Σφάλμα ανάγνωσης από τη μηχανή" }; }
  if (!feed.length) return { ok: false, error: "Η μηχανή δεν έχει διαβάσει ακόμη προϊόντα από τις συνδέσεις του συνεργάτη." };

  const existing = await db.partnerProductLink.findMany({ where: { partnerId } });
  const byKey = new Map(existing.map((l) => [l.externalSku, l]));
  const todo = feed.filter((f) => { const l = byKey.get(f.externalSku); return !l || l.status === "pending"; });

  // μαζικές αναζητήσεις στον κατάλογο
  const eans = [...new Set(todo.map((f) => f.ean).filter((x): x is string => !!x))];
  const codes = [...new Set(todo.map((f) => f.externalSku))];
  const mpns = [...new Set(todo.map((f) => f.mpn).filter((x): x is string => !!x))];
  const [byEanRows, byCodeRows, byMpnRows] = await Promise.all([
    eans.length ? db.product.findMany({ where: { ean: { in: eans } }, select: { ean: true, variants: { select: { id: true } } } }) : [],
    codes.length ? db.variant.findMany({ where: { erpCode: { in: codes } }, select: { id: true, erpCode: true } }) : [],
    mpns.length ? db.product.findMany({ where: { modelCode: { in: [...new Set(mpns.flatMap((m) => [m, m.toUpperCase(), m.toLowerCase()]))] } }, select: { modelCode: true, brand: { select: { name: true } }, variants: { select: { id: true } } } }) : [],
  ]);
  const eanMap = new Map(byEanRows.filter((p) => p.variants.length === 1).map((p) => [p.ean!, p.variants[0].id]));
  const codeMap = new Map(byCodeRows.map((v) => [v.erpCode, v.id]));
  const mpnMap = new Map<string, { variantId: string; brand: string }>();
  for (const p of byMpnRows) if (p.modelCode && p.variants.length === 1 && !mpnMap.has(norm(p.modelCode))) mpnMap.set(norm(p.modelCode), { variantId: p.variants[0].id, brand: norm(p.brand.name) });

  const s: MatchSummary = { scanned: feed.length, auto: 0, pending: 0, suggested: 0, kept: existing.filter((l) => l.status !== "pending").length };
  const now = new Date();
  const ops = [];
  for (const f of todo) {
    let variantId: string | null = null, method: string | null = null, status = "pending";
    if (f.ean && eanMap.has(f.ean)) { variantId = eanMap.get(f.ean)!; method = "ean"; status = "auto"; }
    else if (codeMap.has(f.externalSku)) { variantId = codeMap.get(f.externalSku)!; method = "code"; status = "auto"; }
    else if (f.mpn && mpnMap.has(norm(f.mpn))) {
      const m = mpnMap.get(norm(f.mpn))!;
      variantId = m.variantId; method = "mpn";
      status = f.brand && norm(f.brand) === m.brand ? "auto" : "pending"; // χωρίς μάρκα που ταιριάζει, μόνο πρόταση
    }
    if (status === "auto") s.auto++; else { s.pending++; if (variantId) s.suggested++; }
    const data = { ean: f.ean, mpn: f.mpn, brand: f.brand, title: f.title, variantId, status, method, decidedBy: status === "auto" ? null : undefined, decidedAt: status === "auto" ? now : undefined };
    ops.push(db.partnerProductLink.upsert({
      where: { partnerId_externalSku: { partnerId, externalSku: f.externalSku } },
      create: { partnerId, externalSku: f.externalSku, ...data, decidedBy: null, decidedAt: status === "auto" ? now : null },
      update: data,
    }));
  }
  for (let i = 0; i < ops.length; i += 50) await db.$transaction(ops.slice(i, i + 50));
  await portalLog(partnerId, "import", true, `Αντιστοίχιση κωδικών: ${s.scanned} κωδικοί, ${s.auto} αυτόματα, ${s.pending} για έλεγχο`, { staffId });
  // αμέσως μετά, ανανέωση της σκιώδους διαθεσιμότητας στο eshop από τις νέες συσχετίσεις (αόρατη στους πελάτες)
  await projectPartnerStock(partnerId, staffId).catch(() => {});
  return { ok: true, summary: s };
}
