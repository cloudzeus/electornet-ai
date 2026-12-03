import "server-only";
import { db } from "@/lib/db";
import type { Existing } from "@/lib/data-import";

/** Οι δικές μας τιμές ενός χαρακτηριστικού: έως 40 συχνότερες + πόσες διαφορετικές έχει συνολικά. */
export type SpecValues = { values: Existing; distinct: number };
const TOP = 40;

function tally(rows: { key: string; value: string; _count: { _all: number } }[]): Record<string, SpecValues> {
  const by = new Map<string, Existing>();
  for (const r of rows) { const v = r.value.trim(); if (v) by.set(r.key, [...(by.get(r.key) ?? []), { value: v, count: r._count._all }]); }
  return Object.fromEntries([...by].map(([k, vs]) => [k, { values: vs.sort((a, b) => b.count - a.count).slice(0, TOP), distinct: vs.length }]));
}

/**
 * Ομάδα → όνομα χαρακτηριστικού → οι τιμές που γράφουν ήδη τα προϊόντα της (κατηγορία `s1:g:<ομάδα>`). Μόνο ανάγνωση: ένα
 * groupBy ανά ομάδα, μόνο για τα ονόματα της ομάδας. Για τεκμήριο αντιστοίχισης και για ενιαίες τιμές στις νέες εγγραφές.
 */
export async function groupSpecValues(groups: { s1Id: number; names: string[] }[]): Promise<Record<number, Record<string, SpecValues>>> {
  const out: Record<number, Record<string, SpecValues>> = {};
  await Promise.all(groups.filter((g) => g.names.length).map(async (g) => {
    const rows = await db.spec.groupBy({ by: ["key", "value"], where: { key: { in: g.names }, product: { category: { erpCode: `s1:g:${g.s1Id}` } } }, _count: { _all: true } });
    out[g.s1Id] = tally(rows);
  }));
  return out;
}

/** «Μόνο στο site»: οι τιμές που έχουν ήδη τα κλειδιά αυτά σε όλα τα προϊόντα (έως 500 κλειδιά· ετικέτες προμηθευτή, λίγες γραμμές). Μόνο ανάγνωση. */
export async function siteSpecValues(keys: string[]): Promise<Record<string, SpecValues>> {
  const ks = [...new Set(keys)].slice(0, 500);
  if (!ks.length) return {};
  const rows = await db.spec.groupBy({ by: ["key", "value"], where: { key: { in: ks } }, _count: { _all: true } });
  return tally(rows);
}
