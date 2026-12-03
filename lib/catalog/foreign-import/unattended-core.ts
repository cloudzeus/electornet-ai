// Η μηχανή όταν δεν τη βλέπει άνθρωπος (προγραμματισμένος έλεγχος / εισαγωγή XML, κάθε λεπτό): χωρίς τα βαριά βήματα που υπάρχουν
// μόνο για να τα δει / διορθώσει κάποιος στην οθόνη, στην κοινή βάση με pool 8. Καθαρή TS.

/**
 * Τι τρέχει: `cascade` = κατηγορία νέων ειδών από τεκμήρια (φορτώνει όλες τις κατηγορίες, τα προϊόντα των μαρκών, EPREL)· στο XML
 * μένει η αντιστοίχιση κατηγοριών του feed και τα νέα χωρίς κατηγορία πάνε σε αναμονή όπως πριν. `rememberCategories` = μνήμη
 * «διαδρομή → κατηγορία» (εγγραφές). `cachedValues` = οι δικές μας τιμές (ενιαία μορφή) από κρυφή μνήμη αντί για groupBy σε κάθε παρτίδα.
 */
export const engineSteps = (unattended?: boolean) => ({ cascade: !unattended, rememberCategories: !unattended, cachedValues: !!unattended });

/**
 * Φορτωτής «όνομα → τιμές» με κρυφή μνήμη ανά όνομα (`keyOf` = το κλειδί του αποτελέσματος): καλεί τον φορτωτή μόνο για όσα λείπουν ή
 * έληξαν· «καμία τιμή» μένει κι αυτό στη μνήμη. Ίδιο αποτέλεσμα με τον φορτωτή, μέσα στο `ttlMs`.
 */
// shortcut: δύο ονόματα με ίδιο κλειδί («Χρώμα» / «ΧΡΩΜΑ») σε διαφορετικές κλήσεις κρατούν τις τιμές της πρώτης· αν συμβεί, κλειδί = labelNorm στη βάση
export function cacheByName<V>(load: (names: string[]) => Promise<Record<string, V>>, keyOf: (n: string) => string, ttlMs: number, now: () => number = Date.now) {
  const m = new Map<string, { at: number; v?: V }>();
  return async (names: string[]): Promise<Record<string, V>> => {
    const t = now(), all = [...new Set(names)];
    const miss = all.filter((n) => { const e = m.get(keyOf(n)); return !e || t - e.at > ttlMs; });
    if (miss.length) {
      if (m.size > 20_000) m.clear(); // όριο μνήμης της διεργασίας
      const got = await load(miss);
      for (const n of miss) m.set(keyOf(n), { at: t, v: got[keyOf(n)] });
    }
    return Object.fromEntries(all.flatMap((n) => { const v = m.get(keyOf(n))?.v; return v ? [[keyOf(n), v]] : []; }));
  };
}
