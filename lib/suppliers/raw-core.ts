/**
 * **Το αρχείο όπως μας ήρθε, σε μορφή που διαβάζεται.** Excel, CSV, XML και Keyvoto καταλήγουν όλα στον ίδιο εικονικό
 * πίνακα (επικεφαλίδες + μία γραμμή ανά προϊόν). Εδώ κόβεται σε ό,τι χωρά σε μία οθόνη και κρίνεται πώς διαβάζεται
 * ευκολότερα: σαν πίνακας όταν οι στήλες είναι λίγες, ένα προϊόν τη φορά όταν είναι δεκάδες — το συνηθισμένο στο XML.
 */
export type RawVia = "xlsx" | "csv" | "xml" | "pim";
/** πόσα προϊόντα δείχνει η προεπισκόπηση */
export const RAW_ROWS = 6;
/** πόσες στήλες χωρούν στον πίνακα χωρίς οριζόντια κύλιση */
export const RAW_COLS = 12;
/** πόσα πεδία κρατάμε για την προβολή «ένα-ένα», όπου ο χώρος είναι κάθετος: ένα XML με 74 ετικέτες χωρά ολόκληρο */
export const RAW_FIELDS = 60;
/** από τόσες στήλες και πάνω, ο πίνακας γίνεται δυσανάγνωστος και ξεκινάμε με «ένα-ένα» */
export const WIDE = 8;
const CELL = 140;

export interface RawCol { ref: string; head: string }
export interface RawView {
  via: RawVia;
  /** Α, Β, Γ… για φύλλα· το όνομα της ετικέτας για XML και Keyvoto */
  cols: RawCol[];
  rows: string[][];
  /** πόσα προϊόντα έχει συνολικά το αρχείο */
  total: number;
  /** στήλες που δεν χωρούν ούτε στο «ένα-ένα» */
  moreCols: number;
  /** ξεκίνα με «ένα-ένα» αντί για πίνακα */
  wide: boolean;
  note: string;
}

/** Η στήλη όπως τη λέει το Excel: A, B, … Z, AA. Ο χειριστής βλέπει το ίδιο γράμμα στο δικό του αρχείο. */
export function colRef(i: number): string {
  let s = "", n = i;
  do { s = String.fromCharCode(65 + (n % 26)) + s; n = Math.floor(n / 26) - 1; } while (n >= 0);
  return s;
}

const NOTE: Record<RawVia, string> = {
  xlsx: "Οι πρώτες γραμμές του αρχείου, όπως ακριβώς τις έστειλε ο προμηθευτής. Κάθε γραμμή είναι ένα προϊόν.",
  csv: "Οι πρώτες γραμμές του αρχείου, όπως ακριβώς τις έστειλε ο προμηθευτής. Κάθε γραμμή είναι ένα προϊόν.",
  xml: "Το XML δεν είναι πίνακας: κάθε προϊόν είναι μια λίστα από ετικέτες. Εδώ το βλέπεις σε γραμμές, μία ανά προϊόν, και οι στήλες είναι οι ετικέτες του.",
  pim: "Το Keyvoto δεν στέλνει αρχείο: τα προϊόντα έρχονται από το API του. Κάθε γραμμή είναι ένα προϊόν, όπως ακριβώς μας το δίνει.",
};
/** Τι βλέπει ο χειριστής, σε μία πρόταση — ο server το συμπληρώνει με ό,τι αφορά το συγκεκριμένο αρχείο. */
export const noteFor = (via: RawVia) => NOTE[via];
/**
 * Οι πηγές γράφουν τα κείμενά τους για φυλλομετρητή: `&nbsp;` και `&amp;` είναι συνηθισμένα στο Keyvoto και στο XML.
 * Άλυτα, μια περιγραφή διαβάζεται σαν χαλασμένη ενώ δεν είναι. Λύνονται μόνο για τα μάτια — η εισαγωγή έχει τα δικά της.
 */
const ENT: Record<string, string> = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", "#39": "'", "#8217": "’", "#8211": "–", "#8230": "…" };
const unent = (s: string) => s.replace(/&(#?\w+);/g, (m, k: string) => ENT[k.toLowerCase()] ?? ENT[k] ?? m);
const clip = (v: unknown) => { const s = unent(String(v ?? "")).replace(/\s+/g, " ").trim(); return s.length > CELL ? `${s.slice(0, CELL)}…` : s; };

/**
 * `body`: οι γραμμές χωρίς την επικεφαλίδα. `heads` όπως τις διάβασε ο αναγνώστης — κενή επικεφαλίδα κρατά τη θέση της,
 * γιατί μια άδεια στήλη στη μέση είναι κι αυτή πληροφορία για τον χειριστή.
 */
export function rawView(via: RawVia, heads: string[], body: string[][], total: number, note?: string): RawView {
  const keep = heads.slice(0, RAW_FIELDS);
  return {
    via,
    cols: keep.map((h, i) => ({ ref: via === "xlsx" || via === "csv" ? colRef(i) : "", head: clip(h) || `Στήλη ${i + 1}` })),
    rows: body.slice(0, RAW_ROWS).map((r) => keep.map((_, i) => clip(r[i]))),
    total,
    moreCols: Math.max(0, heads.length - keep.length),
    wide: heads.length > WIDE,
    note: note ?? NOTE[via],
  };
}
