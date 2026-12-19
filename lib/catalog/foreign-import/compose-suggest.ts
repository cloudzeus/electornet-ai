import { composeValue, saysAlready, type ComposeField, type ComposePart } from "./core";

/**
 * **Πρόταση σύνθετου πεδίου από το ίδιο το σύστημα** (βήμα «Στήλες»): κοιτά τις πρώτες γραμμές του αρχείου και, όταν το όνομα
 * βγαίνει φτωχό, προτείνει το σύνθετο που το διορθώνει, με το γιατί και το πριν → μετά του πρώτου είδους. Καθαρό κομμάτι, χωρίς
 * βάση/δίκτυο. Μόνο πρόταση: ο χρήστης τη δέχεται με ένα κλικ, τίποτα δεν αλλάζει μόνο του.
 */
export interface ComposeProposal { field: ComposeField; why: string; before: string; after: string }

export function proposeNameCompose(a: {
  /** στήλη «Όνομα» (null = το αρχείο δεν έχει) */ nameCol: number | null;
  /** στήλη σύντομης περιγραφής: βάση για όνομα όταν λείπει η στήλη «Όνομα» */ descCol: number | null;
  /** στήλη μοντέλου (κωδικός εργοστασίου) */ modelCol: number | null;
  /** οι πρώτες γραμμές δεδομένων: τα κελιά και η μάρκα κάθε είδους */ rows: { line: string[]; brand: string }[];
}): ComposeProposal | null {
  const base = a.nameCol ?? a.descCol;
  if (base == null) return null; // μάρκα + μοντέλο μόνα τους δεν είναι όνομα προϊόντος
  const cell = (r: { line: string[] }, i: number | null) => (i == null ? "" : (r.line[i] ?? "").trim());
  const rows = a.rows.filter((r) => cell(r, base));
  if (!rows.length) return null;
  // ίδιος έλεγχος με τη μηχανή του σύνθετου ονόματος (saysAlready): ό,τι «λείπει» εδώ είναι ό,τι θα προστεθεί εκεί
  const lacks = (r: { line: string[] }, v: string) => !!v.trim() && !saysAlready(cell(r, base), v);
  const nb = rows.filter((r) => lacks(r, r.brand)).length, nm = rows.filter((r) => lacks(r, cell(r, a.modelCol))).length;
  // στα μισά είδη και πάνω: κενό του αρχείου, όχι εξαίρεση ενός είδους
  const addB = nb > 0 && nb * 2 >= rows.length, addM = nm > 0 && nm * 2 >= rows.length;
  if (a.nameCol != null && !addB && !addM) return null;
  const parts: ComposePart[] = [{ kind: "col", col: base }, ...(addB ? [{ kind: "brand" as const }] : []), ...(addM ? [{ kind: "col" as const, col: a.modelCol! }] : [])];
  const of = `από ${rows.length}`, miss = [...(addB ? [`τη μάρκα σε ${nb} ${of}`] : []), ...(addM ? [`το μοντέλο σε ${nm} ${of}`] : [])];
  const first = rows.find((r) => composeValue(parts, r.line, r.brand, true) !== cell(r, a.nameCol)) ?? rows[0];
  return {
    field: { target: { kind: "field", key: "name" }, parts },
    why: a.nameCol == null
      ? `Το αρχείο δεν έχει στήλη για το όνομα: το παίρνουμε από τη σύντομη περιγραφή${miss.length ? `, που δεν γράφει ${miss.join(" και ")} είδη` : ""}.`
      : `Στις πρώτες γραμμές το όνομα δεν γράφει ${miss.join(" και ")} είδη.`,
    before: cell(first, a.nameCol), after: composeValue(parts, first.line, first.brand, true),
  };
}
