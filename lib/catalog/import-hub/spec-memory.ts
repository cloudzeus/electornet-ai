import "server-only";
import { db } from "@/lib/db";
import { isTableMissing } from "./spec-memory-core";

let warned = false;
/** Λείπει ο πίνακας → null (και μία προειδοποίηση)· κάθε άλλο σφάλμα ξαναπετιέται. */
function swallowMissing(e: unknown): null {
  if (!isTableMissing(e)) throw e;
  if (!warned) { warned = true; console.warn("[spec-memory] ο πίνακας SpecLabelAlias δεν υπάρχει ακόμη — η μνήμη ετικετών είναι ανενεργή (prisma/sql/2026-12-02-import-hub.sql)"); }
  return null;
}

/** Ομάδα → labelNorm → όνομα χαρακτηριστικού | "ignore". Χωρίς πίνακα: {}. */
export async function loadLabelMemory(groupS1Ids: number[]): Promise<Record<number, Record<string, string | "ignore">>> {
  const ids = [...new Set(groupS1Ids.filter(Number.isInteger))];
  if (!ids.length) return {};
  try {
    const rows = await db.specLabelAlias.findMany({ where: { groupS1Id: { in: ids } }, select: { label: true, groupS1Id: true, specName: true } });
    const out: Record<number, Record<string, string | "ignore">> = {};
    for (const r of rows) (out[r.groupS1Id] ??= {})[r.label] = r.specName ?? "ignore";
    return out;
  } catch (e) { swallowMissing(e); return {}; }
}

/** Υπάρχει ο πίνακας της μνήμης ετικετών (SpecLabelAlias); */
export async function labelMemoryOn(): Promise<boolean> {
  try { await db.specLabelAlias.findFirst({ select: { groupS1Id: true } }); return true; } catch (e) { return swallowMissing(e) ?? false; }
}

/** Θυμάται τις αντιστοιχίσεις (upsert, uses++)· "ignore" αποθηκεύεται ως specName = null. Χωρίς πίνακα: no-op και false. */
export async function rememberLabels(groupS1Id: number, map: Record<string, string | "ignore">): Promise<boolean> {
  try {
    for (const [label, v] of Object.entries(map).slice(0, 2000)) {
      const specName = v === "ignore" ? null : v;
      await db.specLabelAlias.upsert({ where: { label_groupS1Id: { label, groupS1Id } }, create: { label, groupS1Id, specName }, update: { specName, uses: { increment: 1 } } });
    }
  } catch (e) { return swallowMissing(e) ?? false; }
  return true;
}

/** Οι αποδοχές ψευδο-ετικετών (ετικέτα που αρχίζει με `prefix`, π.χ. «λεξη του ονοματοσ») σε ΟΛΕΣ τις ομάδες — όχι οι απορρίψεις. */
export async function acceptedByPrefix(prefix: string): Promise<{ groupS1Id: number; specName: string }[]> {
  try {
    const rows = await db.specLabelAlias.findMany({ where: { label: { startsWith: prefix }, specName: { not: null } }, select: { groupS1Id: true, specName: true }, take: 5000 });
    return rows.flatMap((r) => (r.specName ? [{ groupS1Id: r.groupS1Id, specName: r.specName }] : []));
  } catch (e) { swallowMissing(e); return []; }
}
