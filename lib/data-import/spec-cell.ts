// Κελί με πολλά χαρακτηριστικά («Ετικέτα: τιμή; …», λίστες/πίνακες HTML, «|») → ζεύγη ετικέτα–τιμή. Καθαρή TS.
import { decodeEntities, looksLikeSpecLabel, toPlainText } from "./html";
import { norm } from "./values";

export interface SpecPair { label: string; value: string }

const EMPTY = new Set(["", "n/a", "n/a.", "na", "n.a.", "-", "--", "–", "—"]);
// «;» σπάει μόνο πριν από κάτι που μοιάζει με ετικέτα («λέξεις:»)· «|», «•», «·» και νέα γραμμή πάντα
const SPLIT = /\n|\||[•·]|;(?=\s*[^;:=\n]*\p{L}[^;:=\n]*[:=])/u;
const PAIR = /^(.*?)\s*[:=\t]\s*(.*)$/;

// Διαχωριστές μέσα σε τιμή td/th/li: προστατεύονται (private-use χαρακτήρες) και επανέρχονται μετά το σπάσιμο.
const SEPS = ["|", ";", "•", "·"];
const protect = (s: string) => s.replace(/(&#?\w+;)|([|;•·])/g, (m, ent: string) => ent ?? String.fromCharCode(0xe000 + SEPS.indexOf(m)));
const restore = (s: string) => s.replace(/[\ue000-\ue003]/g, (c) => SEPS[c.charCodeAt(0) - 0xe000]);

export function parseSpecCell(text: string): { pairs: SpecPair[]; skipped: number } {
  let t = text ?? "";
  if (/<[a-z!/][^>]*>/i.test(t)) {
    // κάθε <tr> με δύο κελιά → «ετικέτα: τιμή»
    t = t.replace(/<tr\b[^>]*>([\s\S]*?)<\/tr\s*>/gi, (m, row: string) => {
      const c = [...row.matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]\s*>/gi)].map((x) => protect(toPlainText(x[1]).replace(/\s+/g, " ").trim()));
      return c.length === 2 ? `\n${c[0].replace(/:$/, "")}: ${c[1]}\n` : m;
    });
    t = t.replace(/<li\b[^>]*>([\s\S]*?)<\/li\s*>/gi, (m, inner: string) => m.replace(inner, () => protect(inner)));
    t = toPlainText(t);
  } else t = decodeEntities(t);
  const pairs: SpecPair[] = [], seen = new Set<string>();
  let skipped = 0;
  for (const raw of t.split(SPLIT)) {
    const line = raw.replace(/^[\s\-–*]+/, "").trim();
    if (!line) continue;
    const m = PAIR.exec(line);
    const label = restore(m?.[1] ?? "").replace(/\s+/g, " ").replace(/\s*:$/, "").trim();
    const value = restore(m?.[2] ?? "").replace(/\s+/g, " ").trim();
    if (!m || !label || EMPTY.has(value.toLowerCase()) || !looksLikeSpecLabel(label, value)) { skipped++; continue; }
    const k = norm(label);
    if (seen.has(k)) { skipped++; continue; } // ίδια ετικέτα ξανά: κρατά την πρώτη
    seen.add(k);
    pairs.push({ label, value });
  }
  return { pairs, skipped };
}
