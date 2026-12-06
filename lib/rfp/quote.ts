import { rid } from "./types";

/**
 * Οι γραμμές της προσφοράς: κάθε γραμμή έχει έως τρεις επιλογές και ο πελάτης διαλέγει μία. Οι τιμές είναι
 * ΠΑΝΤΑ χωρίς ΦΠΑ — ο επαγγελματίας συγκρίνει καθαρές τιμές και ο ΦΠΑ μπαίνει μία φορά στο τέλος.
 */

export const VAT_PERCENT = 24;
export const MAX_OPTIONS = 3;
export const TIERS = ["value", "best", "premium"] as const;
export const TIER_LABEL: Record<string, string> = { value: "Οικονομική", best: "Η πρότασή μας", premium: "Κορυφαία" };

export interface QuoteOption { tier: string; variantId: string | null; title: string; listPrice: number; offerPrice: number; note: string | null }
export interface QuoteLineDoc { id: string; label: string; qty: number; chosen: number | null; options: QuoteOption[] }

export const eur = (n: number) => `${n.toLocaleString("el-GR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;

const num = (v: unknown, fallback = 0) => {
  const n = typeof v === "number" ? v : Number(String(v ?? "").replace(/\s|€/g, "").replace(",", "."));
  return Number.isFinite(n) ? n : fallback;
};
const str = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : String(v));

export function parseOptions(v: unknown): QuoteOption[] {
  if (!Array.isArray(v)) return [];
  return v.map((o): QuoteOption => {
    const r = (o ?? {}) as Record<string, unknown>;
    const list = Math.max(0, num(r.listPrice));
    const offer = r.offerPrice == null || r.offerPrice === "" ? list : Math.max(0, num(r.offerPrice, list));
    return { tier: TIERS.includes(str(r.tier) as (typeof TIERS)[number]) ? str(r.tier) : "best", variantId: r.variantId ? str(r.variantId) : null, title: str(r.title) || "Επιλογή", listPrice: list, offerPrice: offer, note: r.note ? str(r.note) : null };
  });
}

export function parseLines(v: unknown): QuoteLineDoc[] {
  if (!Array.isArray(v)) return [];
  return v.map((l): QuoteLineDoc => {
    const r = (l ?? {}) as Record<string, unknown>;
    const chosen = r.chosen == null || r.chosen === "" ? null : Math.trunc(num(r.chosen, -1));
    return { id: str(r.id) || rid(), label: str(r.label) || "Γραμμή", qty: Math.min(9999, Math.max(1, Math.round(num(r.qty, 1)) || 1)), chosen: chosen != null && chosen >= 0 ? chosen : null, options: parseOptions(r.options).slice(0, MAX_OPTIONS) };
  });
}

/** Η επιλογή που μετράει: αυτή που διάλεξε ο πελάτης, αλλιώς η πρώτη. */
export const activeOption = (l: QuoteLineDoc): QuoteOption | null => l.options[l.chosen ?? 0] ?? l.options[0] ?? null;

/** Σύνολα χωρίς ΦΠΑ· `pending` = γραμμές που περιμένουν ακόμη επιλογή, `list` = η λιανική για σύγκριση. */
export function quoteTotals(lines: QuoteLineDoc[], vatPercent = VAT_PERCENT) {
  let net = 0, list = 0, pending = 0;
  for (const l of lines) {
    const o = activeOption(l);
    if (!o) continue;
    net += o.offerPrice * l.qty;
    list += o.listPrice * l.qty;
    if (l.chosen == null || !l.options[l.chosen]) pending++;
  }
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const vat = r2((net * vatPercent) / 100);
  return { net: r2(net), list: r2(list), vat, gross: r2(net + vat), pending };
}

/** Γιατί ΔΕΝ μπορεί να φύγει η προσφορά· null = μπορεί. Μία προσφορά με 0,00 € είναι λάθος, όχι έκπτωση. */
export function quoteBlocker(lines: QuoteLineDoc[]): string | null {
  if (!lines.length) return "Η προσφορά δεν έχει καμία γραμμή.";
  for (const l of lines) {
    const o = activeOption(l);
    if (!o) return `Η γραμμή «${l.label}» δεν έχει καμία επιλογή.`;
    if (!(o.offerPrice > 0)) return `Η γραμμή «${l.label}» δεν έχει τιμή.`;
    if (!o.title.trim()) return `Η γραμμή «${l.label}» δεν έχει περιγραφή προϊόντος.`;
  }
  return null;
}
