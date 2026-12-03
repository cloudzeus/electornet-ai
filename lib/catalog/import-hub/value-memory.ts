import "server-only";
import { db } from "@/lib/db";
import { isTableMissing } from "./spec-memory-core";

/** Ομάδα → κωδικός χαρακτηριστικού → valueNorm → επιλογή. */
export type ValueMemory = Record<number, Record<number, Record<string, string>>>;

const warn = (e: unknown) => console.warn(isTableMissing(e) ? "[value-memory] ο πίνακας SpecValueAlias δεν υπάρχει ακόμη — η μνήμη τιμών είναι ανενεργή (prisma/sql/2026-12-02-import-hub.sql)" : "[value-memory] αποτυχία", isTableMissing(e) ? "" : e);

/** Υπάρχει ο πίνακας της μνήμης τιμών; (μόνο ανάγνωση μίας γραμμής) */
export async function valueMemoryOn(): Promise<boolean> {
  try { await db.specValueAlias.findFirst({ select: { groupS1Id: true } }); return true; } catch (e) { if (!isTableMissing(e)) console.warn("[value-memory] αποτυχία", e); return false; }
}

/** Χωρίς πίνακα (ή σε σφάλμα): {}. */
export async function loadValueMemory(groupS1Ids: number[]): Promise<ValueMemory> {
  const ids = [...new Set(groupS1Ids.filter(Number.isInteger))];
  if (!ids.length) return {};
  try {
    const rows = await db.specValueAlias.findMany({ where: { groupS1Id: { in: ids } }, select: { groupS1Id: true, specCode: true, value: true, option: true } });
    const out: ValueMemory = {};
    for (const r of rows) ((out[r.groupS1Id] ??= {})[r.specCode] ??= {})[r.value] = r.option;
    return out;
  } catch (e) { warn(e); return {}; }
}

/** Θυμάται επιβεβαιωμένες τιμές (value = valueNorm)· upsert, uses++. Χωρίς πίνακα ή σε σφάλμα: no-op με warn και false. */
export async function rememberValues(groupS1Id: number, specCode: number, map: Record<string, string>): Promise<boolean> {
  try {
    for (const [value, option] of Object.entries(map).slice(0, 2000))
      await db.specValueAlias.upsert({ where: { groupS1Id_specCode_value: { groupS1Id, specCode, value } }, create: { groupS1Id, specCode, value, option }, update: { option, uses: { increment: 1 } } });
    return true;
  } catch (e) { warn(e); return false; }
}
