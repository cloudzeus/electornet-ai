/**
 * Το αίτημα προσφοράς είναι έγγραφο: ο πελάτης το γράφει και το διαβάζει πάντα ολόκληρο, ποτέ ανά πεδίο.
 * Ζει στο `Rfp.spaces` ως JSON — γι' αυτό ό,τι έρχεται από τη βάση ή από το δίκτυο περνά από το `parseSpaces`.
 * Χώρος = «Δωμάτιο standard ×25»· μέσα του τα είδη. Ο χώρος «Γενικά» είναι η διέξοδος για σκέτη λίστα ειδών.
 */

export interface RfpItemDoc {
  id: string;
  /** κατηγορία καταλόγου — από αυτήν έρχονται οι ερωτήσεις (advisor-clarify) και οι προτάσεις· null = ελεύθερο κείμενο */
  categoryId: string | null;
  title: string;
  /** τεμάχια ΑΝΑ χώρο· το σύνολο είναι space.qty × item.qty */
  qty: number;
  answers: Record<string, string>;
  /** ό,τι υπολογίσαμε εμείς από τα facts του χώρου («9.000 BTU») — ο πελάτης το βλέπει και μπορεί να το αλλάξει */
  derived: string | null;
}

export interface RfpSpaceDoc {
  id: string;
  name: string;
  qty: number;
  /** τετραγωνικά, άτομα, προσανατολισμός… — ρωτιούνται μία φορά και ισχύουν για όλα τα είδη του χώρου */
  facts: Record<string, string>;
  items: RfpItemDoc[];
}

export const MAX_QTY = 9999;
/** Όρια ενός αιτήματος: κανένα αληθινό έργο δεν τα ξεπερνά, αλλά ένα χαλασμένο JSON μπορεί. */
export const MAX_SPACES = 50;
export const MAX_ITEMS = 50;

/**
 * Ποσό από ελληνικό κείμενο: «5.000» = πέντε χιλιάδες, «450,5» = τετρακόσια πενήντα και μισό.
 * Οι τελείες ανά τριάδα είναι χιλιάδες — αλλιώς «5.000 €» γινόταν 5 €.
 */
export function parseMoney(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v !== "string") return null;
  const raw = v.replace(/[^\d.,]/g, "");
  if (!raw) return null;
  const clean = raw.includes(",")
    ? raw.replace(/\./g, "").replace(",", ".")
    : raw.replace(/\.(?=\d{3}\b)/g, "");
  const n = Number(clean);
  return Number.isFinite(n) ? n : null;
}

export const rid = () => (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}${Math.random()}`).replace(/-/g, "").slice(0, 10);

const qty = (v: unknown) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= 1 ? Math.min(n, MAX_QTY) : 1;
};

const text = (v: unknown, max = 200) => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "").trim().slice(0, max);

/** Κείμενα μόνο, χωρίς κενά κλειδιά — ό,τι δεν καταλαβαίνουμε πέφτει έξω. */
const strings = (v: unknown): Record<string, string> => {
  if (!v || typeof v !== "object" || Array.isArray(v)) return {};
  const out: Record<string, string> = {};
  for (const [k, raw] of Object.entries(v as Record<string, unknown>)) {
    const val = text(raw, 300);
    if (k.trim() && val) out[k.trim().slice(0, 60)] = val;
  }
  return out;
};

const item = (v: unknown): RfpItemDoc | null => {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const title = text(o.title, 120);
  if (!title) return null;
  return {
    id: text(o.id, 40) || rid(),
    categoryId: text(o.categoryId, 40) || null,
    title,
    qty: qty(o.qty),
    answers: strings(o.answers),
    derived: text(o.derived, 120) || null,
  };
};

export function parseSpaces(v: unknown): RfpSpaceDoc[] {
  if (!Array.isArray(v)) return [];
  return v.slice(0, MAX_SPACES).flatMap((raw) => {
    if (!raw || typeof raw !== "object") return [];
    const o = raw as Record<string, unknown>;
    const name = text(o.name, 80);
    if (!name) return [];
    return [{
      id: text(o.id, 40) || rid(),
      name,
      qty: qty(o.qty),
      facts: strings(o.facts),
      items: Array.isArray(o.items) ? o.items.slice(0, MAX_ITEMS).flatMap((x) => { const i = item(x); return i ? [i] : []; }) : [],
    }];
  });
}

/** Πόσα τεμάχια ζητά συνολικά το αίτημα: κάθε χώρος επί τα είδη του. */
export const totalUnits = (spaces: RfpSpaceDoc[]): number =>
  spaces.reduce((sum, s) => {
    const n = Math.round(Number(s.qty));
    if (!Number.isFinite(n) || n < 1) return sum;
    return sum + n * s.items.reduce((a, i) => a + (Number.isFinite(i.qty) && i.qty > 0 ? Math.round(i.qty) : 0), 0);
  }, 0);
