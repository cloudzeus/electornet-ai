import { roleOf, type RawGap } from "./raw-core";

/**
 * **Το φύλλο που στέλνουμε πίσω στον προμηθευτή.** Όχι αναφορά για εμάς: ένα αρχείο που γεμίζει και μας το ξαναστέλνει.
 * Κρατά τον κωδικό και το όνομά του για να αναγνωρίσει τη γραμμή, βάζει μία στήλη για κάθε στοιχείο που ζητάμε, και
 * δείχνει μόνο τα προϊόντα που λείπει κάτι: 270 γραμμές όπου οι 262 είναι εντάξει δεν τις διαβάζει κανείς.
 */
export interface PlanCol { idx: number; head: string; role: string | null; ask: boolean }
export interface PlanRow { cells: string[]; missing: number }
export interface Plan { cols: PlanCol[]; rows: PlanRow[]; of: number }

const find = (heads: string[], role: string) => heads.findIndex((h) => roleOf(h) === role);

export function fillPlan(heads: string[], body: string[][], gaps: RawGap[]): Plan {
  const gapIdx = gaps.map((g) => heads.indexOf(g.head)).filter((i) => i >= 0);
  // ο κωδικός πρώτος, μετά το όνομα· αν λείπουν από το αρχείο, ο προμηθευτής θα αναγνωρίσει τη γραμμή από ό,τι μένει
  const keys = [find(heads, "κωδικός"), find(heads, "κωδικός κατασκευαστή"), find(heads, "barcode"), find(heads, "όνομα")].filter((i) => i >= 0 && !gapIdx.includes(i));
  const cols: PlanCol[] = [
    ...[...new Set(keys)].map((idx) => ({ idx, head: heads[idx], role: roleOf(heads[idx]), ask: false })),
    ...gapIdx.map((idx) => ({ idx, head: heads[idx], role: roleOf(heads[idx]), ask: true })),
  ];
  const rows: PlanRow[] = [];
  for (const r of body) {
    const cells = cols.map((c) => String(r[c.idx] ?? "").trim());
    const missing = cols.filter((c, i) => c.ask && !cells[i]).length;
    if (missing) rows.push({ cells, missing });
  }
  return { cols, rows, of: body.length };
}
