// Ιεραρχία στηλών: στήλη-παιδί = επόμενο επίπεδο της κατηγορίας (κάθε τιμή της κάτω από μία μόνο τιμή του γονιού). Καθαρή TS.

/** Στήλη `child` είναι υποκατηγορία της `parent`. `top`: η μεγαλύτερη τιμή του γονιού και πώς μοιράζεται στις τιμές του παιδιού. */
export interface HierLink {
  parent: number; child: number; parentValues: number; childValues: number;
  /** διαφορετικά ζεύγη (γονιός, παιδί) = διαδρομές με το παιδί */ paths: number;
  top: { parent: string; rows: number; parts: { value: string; rows: number }[] };
}

/**
 * Όλα τα ζεύγη γονιός → παιδί των γραμμών (χωρίς επικεφαλίδα). Κενά αγνοούνται. Παιδί όταν: ≥ 98% των διαφορετικών τιμών του βρίσκονται
 * κάτω από μία μόνο τιμή του γονιού, έχει περισσότερες τιμές από τον γονιό (που έχει ≥ 2) και λίγες (≤ max(50, 5% των γραμμών) και
 * κατά μέσο όρο ≥ 2 γραμμές ανά τιμή — όνομα ή κωδικός, μοναδικά σε κάθε γραμμή, δεν είναι επίπεδο κατηγορίας).
 */
export function hierarchyLinks(rows: string[][]): HierLink[] {
  const width = Math.max(0, ...rows.map((r) => r.length));
  const cap = Math.max(50, Math.floor(rows.length * 0.05));
  const cell = (r: string[], i: number) => String(r[i] ?? "").trim();
  const filled = Array.from({ length: width }, (_, i) => rows.filter((r) => cell(r, i)).length);
  const distinct = Array.from({ length: width }, (_, i) => { const s = new Set<string>(); for (const r of rows) { const v = cell(r, i); if (v) s.add(v); if (s.size > cap) break; } return s.size; });
  const out: HierLink[] = [];
  for (let c = 0; c < width; c++) {
    if (distinct[c] < 2 || distinct[c] > cap || distinct[c] > filled[c] / 2) continue;
    for (let p = 0; p < width; p++) {
      if (p === c || distinct[p] < 2 || distinct[p] >= distinct[c]) continue;
      const parentsOf = new Map<string, Set<string>>(), byParent = new Map<string, Map<string, number>>();
      for (const r of rows) {
        const cv = cell(r, c), pv = cell(r, p);
        if (!cv || !pv) continue;
        (parentsOf.get(cv) ?? parentsOf.set(cv, new Set()).get(cv)!).add(pv);
        const m = byParent.get(pv) ?? byParent.set(pv, new Map()).get(pv)!;
        m.set(cv, (m.get(cv) ?? 0) + 1);
      }
      const single = [...parentsOf.values()].filter((s) => s.size === 1).length;
      if (!parentsOf.size || single / parentsOf.size < 0.98) continue;
      const [tp, tm] = [...byParent].map(([v, m]) => [v, m, [...m.values()].reduce((a, b) => a + b, 0)] as const).sort((a, b) => b[2] - a[2])[0].slice(0, 2) as [string, Map<string, number>];
      const parts = [...tm].map(([value, n]) => ({ value, rows: n })).sort((a, b) => b.rows - a.rows);
      out.push({ parent: p, child: c, parentValues: byParent.size, childValues: parentsOf.size, paths: [...byParent.values()].reduce((a, m) => a + m.size, 0), top: { parent: tp, rows: parts.reduce((a, x) => a + x.rows, 0), parts } });
    }
  }
  return out;
}

/**
 * Η διαδρομή κατηγορίας μεγαλώνει από τις στήλες της (`path`, με τη σειρά τους): από την τελευταία, το παιδί με τις λιγότερες τιμές
 * (το κοντινότερο επίπεδο), μέχρι να μην υπάρχει άλλο. `locked`: στήλες που ο χρήστης ή η αποθηκευμένη αντιστοίχιση όρισαν ρητά.
 */
export function hierarchyChain(links: HierLink[], path: number[], locked: Set<number> = new Set()): { order: number[]; added: HierLink[] } {
  const order = [...path], added: HierLink[] = [];
  for (let last = order[order.length - 1]; last != null;) {
    const next = links.filter((l) => l.parent === last && !order.includes(l.child) && !locked.has(l.child)).sort((a, b) => a.childValues - b.childValues)[0];
    if (!next) break;
    order.push(next.child); added.push(next); last = next.child;
  }
  return { order, added };
}
