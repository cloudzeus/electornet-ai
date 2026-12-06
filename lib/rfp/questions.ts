import type { CategoryClarify } from "@/lib/advisor/clarify";
import { rid, type RfpSpaceDoc } from "./types";

/**
 * Οι ερωτήσεις του αιτήματος, ως ΔΕΔΟΜΕΝΑ. Μία πηγή για τους δύο δρόμους: η οθόνη τις δείχνει ως πεδία και ο
 * Ερμής τις λέει μία-μία. Τρία επίπεδα, με αυτή τη σειρά:
 *   1. χώρος  — τετραγωνικά, άτομα… ρωτιούνται ΜΙΑ φορά και ισχύουν για όλα τα είδη του χώρου (εδώ είναι το κέρδος)
 *   2. είδος  — οι ήδη γραμμένες ερωτήσεις ανά κατηγορία του Ερμή (advisor-clarify στο RAG)· δεν ξαναγράφονται εδώ
 *   3. έργο   — πότε το θέλει, τοποθέτηση, προϋπολογισμός· στο τέλος, ποτέ ως φόρμα στην αρχή
 * Κάθε ερώτηση κουβαλά το «γιατί» της: ο επαγγελματίας απαντά πρόθυμα όταν ξέρει τι κερδίζει.
 */

export interface RfpQuestion {
  scope: "space" | "item" | "project";
  spaceId?: string;
  itemId?: string;
  key: string;
  q: string;
  why: string;
  options: string[];
  /** δέχεται και ελεύθερη απάντηση πέρα από τα κουμπιά */
  free: boolean;
}

interface Q { key: string; q: string; why: string; options: string[]; free?: boolean }

const SQM: Q = { key: "τετραγωνικά", q: "Πόσα τετραγωνικά είναι ο χώρος;", why: "Από τα τετραγωνικά βγάζουμε το σωστό μέγεθος — μικρότερο κλιματιστικό δουλεύει συνέχεια στο φουλ και καίει.", options: ["Έως 15", "15–25", "25–35", "35–50", "Πάνω από 50"], free: true };
const PEOPLE: Q = { key: "άτομα", q: "Πόσα άτομα το χρησιμοποιούν;", why: "Ορίζει χωρητικότητες — πλυντήριο, ψυγείο, βραστήρας.", options: ["1–2", "3–4", "5 και πάνω"], free: true };
const SUN: Q = { key: "προσανατολισμός", q: "Ο χώρος έχει πολύ ήλιο;", why: "Νότιος, ρετιρέ ή μεγάλα τζάμια θέλουν μεγαλύτερη μονάδα κατά ένα σκαλί.", options: ["Ναι, πολύ ήλιο", "Κανονικά", "Σκιερός"] };
const FLOOR: Q = { key: "όροφος", q: "Σε ποιον όροφο είναι;", why: "Μετράει για τη μεταφορά και την τοποθέτηση.", options: ["Ισόγειο", "1ος–2ος", "3ος και πάνω", "Δεν ξέρω ακόμη"], free: true };
const COVERS: Q = { key: "καλύμματα", q: "Πόσα καλύμματα την ημέρα;", why: "Από αυτό εξαρτάται αν προτείνουμε οικιακό ή επαγγελματικό μηχάνημα.", options: ["Έως 50", "50–150", "Πάνω από 150"], free: true };
const HOURS: Q = { key: "ώρες", q: "Πόσες ώρες την ημέρα λειτουργεί;", why: "Στις πολλές ώρες η κατανάλωση μετράει περισσότερο από την τιμή αγοράς.", options: ["Έως 6", "6–12", "Όλο το 24ωρο"], free: true };
const WINDOW: Q = { key: "βιτρίνα", q: "Η βιτρίνα παίρνει ήλιο;", why: "Ορίζει φωτεινότητα οθονών και ψυκτική ικανότητα.", options: ["Ναι", "Λίγο", "Όχι"] };
const USE: Q = { key: "χρήση", q: "Πώς χρησιμοποιείται ο χώρος;", why: "Μας λέει τι αντοχή χρειάζονται οι συσκευές.", options: ["Ελαφριά χρήση", "Καθημερινή χρήση", "Βαριά επαγγελματική"], free: true };

export const SPACE_QUESTIONS: Record<string, Q[]> = {
  hotel: [SQM, PEOPLE, SUN, FLOOR],
  food: [SQM, COVERS, HOURS],
  office: [SQM, PEOPLE, SUN],
  retail: [SQM, HOURS, WINDOW],
  other: [SQM, USE],
};

export const PROJECT_QUESTIONS: Q[] = [
  { key: "wantedBy", q: "Πότε το χρειάζεστε;", why: "Αν βιάζεστε, προτείνουμε ό,τι είναι ήδη στην αποθήκη.", options: ["Μέσα στον μήνα", "Σε 2–3 μήνες", "Αργότερα", "Δεν έχω ακόμη ημερομηνία"], free: true },
  { key: "installation", q: "Θέλετε τοποθέτηση;", why: "Την κοστολογούμε μαζί, να μη σας έρθει έκπληξη μετά.", options: ["Ναι, με απόσυρση των παλιών", "Ναι", "Όχι, το αναλαμβάνω"] },
  { key: "budget", q: "Έχετε προϋπολογισμό για το έργο;", why: "Μας βοηθά να μη σας στείλουμε προσφορά εκτός πραγματικότητας. Δεν φαίνεται πουθενά αλλού.", options: ["Προτιμώ να μην πω"], free: true },
];

export interface SpaceTemplate { name: string; items: { title: string; /** όρος αναζήτησης κατηγορίας στον κατάλογο */ match: string }[] }

export const SPACE_TEMPLATES: Record<string, SpaceTemplate[]> = {
  hotel: [
    { name: "Δωμάτιο standard", items: [{ title: "Κλιματιστικό", match: "κλιματιστικά" }, { title: "Ψυγείο minibar", match: "ψυγεία" }, { title: "Τηλεόραση", match: "τηλεοράσεις" }] },
    { name: "Σουίτα", items: [{ title: "Κλιματιστικό", match: "κλιματιστικά" }, { title: "Τηλεόραση", match: "τηλεοράσεις" }] },
    { name: "Κουζίνα", items: [{ title: "Πλυντήριο πιάτων", match: "πλυντήρια πιάτων" }, { title: "Ψυγείο", match: "ψυγεία" }] },
    { name: "Lobby", items: [{ title: "Κλιματιστικό", match: "κλιματιστικά" }, { title: "Τηλεόραση", match: "τηλεοράσεις" }] },
    { name: "Πλυντήρια", items: [{ title: "Πλυντήριο ρούχων", match: "πλυντήρια ρούχων" }, { title: "Στεγνωτήριο", match: "στεγνωτήρια" }] },
  ],
  food: [
    { name: "Κουζίνα", items: [{ title: "Πλυντήριο πιάτων", match: "πλυντήρια πιάτων" }, { title: "Ψυγείο", match: "ψυγεία" }, { title: "Απορροφητήρας", match: "απορροφητήρες" }] },
    { name: "Αίθουσα", items: [{ title: "Κλιματιστικό", match: "κλιματιστικά" }, { title: "Τηλεόραση", match: "τηλεοράσεις" }] },
    { name: "Μπαρ", items: [{ title: "Ψυγείο αναψυκτικών", match: "ψυγεία" }, { title: "Μηχανή καφέ", match: "καφετιέρες" }] },
    { name: "Αποθήκη", items: [{ title: "Καταψύκτης", match: "καταψύκτες" }] },
  ],
  office: [
    { name: "Γραφείο", items: [{ title: "Κλιματιστικό", match: "κλιματιστικά" }, { title: "Οθόνη", match: "οθόνες" }] },
    { name: "Αίθουσα σύσκεψης", items: [{ title: "Τηλεόραση", match: "τηλεοράσεις" }, { title: "Κλιματιστικό", match: "κλιματιστικά" }] },
    { name: "Κουζίνα", items: [{ title: "Ψυγείο", match: "ψυγεία" }, { title: "Μηχανή καφέ", match: "καφετιέρες" }, { title: "Φούρνος μικροκυμάτων", match: "φούρνοι μικροκυμάτων" }] },
    { name: "Υποδοχή", items: [{ title: "Τηλεόραση", match: "τηλεοράσεις" }] },
  ],
  retail: [
    { name: "Χώρος πώλησης", items: [{ title: "Κλιματιστικό", match: "κλιματιστικά" }, { title: "Τηλεόραση", match: "τηλεοράσεις" }] },
    { name: "Αποθήκη", items: [{ title: "Ανεμιστήρας", match: "ανεμιστήρες" }] },
    { name: "Βιτρίνα", items: [{ title: "Οθόνη", match: "οθόνες" }] },
  ],
  other: [{ name: "Γενικά", items: [] }],
};

/** Νέος χώρος από πρότυπο — τα είδη μπαίνουν χωρίς κατηγορία· τη βρίσκει μετά ο κατάλογος (store.ts). */
export function spaceFromTemplate(projectKind: string, name: string): RfpSpaceDoc | null {
  const t = (SPACE_TEMPLATES[projectKind] ?? SPACE_TEMPLATES.other).find((x) => x.name === name);
  if (!t) return null;
  return { id: rid(), name: t.name, qty: 1, facts: {}, items: t.items.map((i) => ({ id: rid(), categoryId: null, title: i.title, qty: 1, answers: {}, derived: null })) };
}

export interface RfpLike {
  projectKind: string; spaces: RfpSpaceDoc[]; wantedBy: unknown; installation: unknown; budget: unknown;
  /** ό,τι απάντησε ο πελάτης με τα λόγια του, «Δεν ξέρω» και «Προτιμώ να μην πω» μέσα — αλλιώς η ερώτηση ξαναγύριζε */
  answers?: unknown;
}
export type ClarifyLookup = (categoryId: string) => Promise<CategoryClarify | null>;

const spaceQs = (kind: string) => SPACE_QUESTIONS[kind] ?? SPACE_QUESTIONS.other;
const answeredProject = (rfp: RfpLike, key: string) => {
  const said = (rfp.answers as Record<string, unknown> | null | undefined)?.[key];
  if (typeof said === "string" && said.trim()) return true;
  return (key === "wantedBy" ? rfp.wantedBy : key === "installation" ? rfp.installation : rfp.budget) != null;
};

/** Όλες οι ερωτήσεις του αιτήματος με τη σειρά τους, μαζί με το αν έχουν απαντηθεί. */
async function walk(rfp: RfpLike, clarify: ClarifyLookup): Promise<{ q: RfpQuestion; done: boolean }[]> {
  const out: { q: RfpQuestion; done: boolean }[] = [];
  for (const s of rfp.spaces) {
    for (const q of spaceQs(rfp.projectKind)) out.push({ q: { scope: "space", spaceId: s.id, key: q.key, q: q.q, why: q.why, options: q.options, free: q.free ?? false }, done: Boolean(s.facts[q.key]) });
    for (const it of s.items) {
      if (!it.categoryId) continue;
      const c = await clarify(it.categoryId);
      for (const cq of c?.qs ?? []) out.push({ q: { scope: "item", spaceId: s.id, itemId: it.id, key: cq.q, q: cq.q, why: `Ξεκαθαρίζει τι ${c!.noun} ταιριάζει στον χώρο «${s.name}».`, options: cq.options.map((o) => o.label), free: true }, done: Boolean(it.answers[cq.q]) });
    }
  }
  for (const q of PROJECT_QUESTIONS) out.push({ q: { scope: "project", key: q.key, q: q.q, why: q.why, options: q.options, free: q.free ?? false }, done: answeredProject(rfp, q.key) });
  return out;
}

/** Η πρώτη αναπάντητη, ντετερμινιστικά. null = δεν μένει τίποτα να ρωτήσουμε. */
export async function nextQuestion(rfp: RfpLike, clarify: ClarifyLookup): Promise<RfpQuestion | null> {
  return (await walk(rfp, clarify)).find((x) => !x.done)?.q ?? null;
}

export async function progress(rfp: RfpLike, clarify: ClarifyLookup): Promise<{ answered: number; total: number }> {
  const all = await walk(rfp, clarify);
  return { answered: all.filter((x) => x.done).length, total: all.length };
}
