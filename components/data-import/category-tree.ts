// Καθαρή λογική του δέντρου κατηγοριών (CategoryTreePicker). Εδώ και όχι στο lib/data-import: τα components εισαγωγής παίρνουν από εκεί μόνο τύπους.
/** χωρίς τόνους, πεζά, τελικό σίγμα */
const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/ς/g, "σ");

/** Κατηγορία που διαλέγεται, με τον φάκελό της ανάμεσα στη ρίζα και την ίδια («» = κατευθείαν κάτω από τη ρίζα). */
export interface TreeLeaf { key: string; name: string; under: string }
export interface TreeRoot { name: string; leaves: TreeLeaf[] }

/** Λίστα «Ρίζα › Φάκελος › Κατηγορία» → δέντρο ανά ρίζα, με τη σειρά της λίστας. */
export function categoryTree(choices: { key: string; label: string }[], sep = " › "): TreeRoot[] {
  const roots = new Map<string, TreeLeaf[]>();
  for (const c of choices) {
    const p = c.label.split(sep), list = roots.get(p[0]) ?? [];
    list.push({ key: c.key, name: p[p.length - 1], under: p.slice(1, -1).join(sep) });
    roots.set(p[0], list);
  }
  return [...roots].map(([name, leaves]) => ({ name, leaves }));
}

// ο χρήστης γράφει ενικό («πλυντήριο»), το δέντρο έχει πληθυντικό («Πλυντήρια»): συγκρίνουμε χωρίς την κατάληξη
const stem = (w: string) => (w.length > 4 ? w.slice(0, -2) : w);

/**
 * Οι κατηγορίες που έχουν κάθε λέξη της αναζήτησης στο όνομα, τον φάκελο ή τη ρίζα τους: χωρίς τόνους, πεζά/κεφαλαία και κατάληξη
 * («πλυντήριο» βρίσκει «Πλυντήρια Ρούχων»). Κενή αναζήτηση = όλο το δέντρο.
 */
export function searchTree(roots: TreeRoot[], q: string): TreeRoot[] {
  const words = plain(q).split(/[^\p{L}\p{N}]+/u).filter(Boolean).map(stem);
  if (!words.length) return roots;
  return roots.flatMap((r) => {
    const leaves = r.leaves.filter((l) => { const hay = plain(`${r.name} ${l.under} ${l.name}`); return words.every((w) => hay.includes(w)); });
    return leaves.length ? [{ name: r.name, leaves }] : [];
  });
}
