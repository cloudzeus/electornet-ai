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

export interface RawCol {
  ref: string;
  head: string;
  /** σε πόσα από όλα τα προϊόντα της πηγής αυτό το πεδίο ήρθε άδειο */
  empty: number;
}
/** Ένα πεδίο που λείπει, όπως θα το πεις στον προμηθευτή. */
export interface RawGap { head: string; empty: number; of: number; all: boolean; /** από τα βασικά που χρειάζεται κάθε προϊόν */ must: boolean; /** τι είναι με τα δικά μας λόγια, π.χ. «Gallery URL» → φωτογραφία */ role: string | null }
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
  /** πεδία που λείπουν ΚΑΙ μας χρειάζονται, τα βασικά πρώτα — η βάση για το τι θα ζητηθεί από τον προμηθευτή */
  gaps: RawGap[];
  /** άδεια πεδία που δεν ζητάμε, γιατί δεν τα χρησιμοποιούμε πουθενά */
  skipped: number;
  /** δείγμα διευθύνσεων φωτογραφιών, για να δοκιμαστεί αν ανοίγουν */
  photos: string[];
  /** πόσα πεδία έχει η πηγή συνολικά */
  fields: number;
}

/** πόσα κενά πεδία αναφέρονται· παραπάνω δεν διαβάζονται και δεν ζητιούνται σε ένα email */
export const GAPS_MAX = 8;
/** Πόσες φωτογραφίες δοκιμάζουμε. Δείγμα, όχι όλες: 270 προϊόντα × 4 φωτογραφίες είναι χίλιες κλήσεις για το ίδιο συμπέρασμα. */
export const LINKS_SAMPLE = 20;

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
/**
 * **Τι έχει νόημα να ζητηθεί.** Ένα αρχείο προμηθευτή κουβαλά δεκάδες στήλες εργοστασίου («IEC 61591 p=0»,
 * «Capac_IEC_inten») που δεν μπαίνουν πουθενά στο site μας. Αν τις ζητήσουμε επειδή είναι κενές, ο προμηθευτής
 * διαβάζει έναν κατάλογο ακαταλαβίστικων και δεν στέλνει τίποτα. Ζητάμε μόνο τα βασικά κάθε προϊόντος και όσα
 * ταιριάζουν με χαρακτηριστικά που όντως χρησιμοποιούμε· τα υπόλοιπα μετριούνται και σιωπούν.
 */
const MUST: { label: string; re: RegExp }[] = [
  { label: "κωδικός", re: /^(code|sku|κωδικ|part\s*no|item\s*code|αρ\.?\s*είδους)/i },
  { label: "κωδικός κατασκευαστή", re: /^(mpn|model|μοντέλο|manufacturer\s*code|κωδικός\s*κατασκευ)/i },
  { label: "barcode", re: /^(ean|gtin|barcode|γραμμωτ)/i },
  { label: "όνομα", re: /^(name|title|όνομα|τίτλος|περιγραφή\s*είδους)/i },
  { label: "μάρκα", re: /^(brand|μάρκα|κατασκευαστ|manufacturer)/i },
  { label: "κατηγορία", re: /^(categor|κατηγορ|ομάδα|group)/i },
  { label: "τιμή", re: /^(price|τιμή|λιανικ|retail|rrp|κόστος|wholesale|χονδρικ)/i },
  { label: "φωτογραφία", re: /^(image|photo|picture|gallery|φωτογραφ|εικόν)/i },
  { label: "περιγραφή", re: /^(desc|summary|περιγραφ|κείμενο)/i },
  { label: "διαστάσεις", re: /^(width|height|length|depth|πλάτος|ύψος|μήκος|βάθος|διαστάσ|dimension)/i },
  { label: "βάρος", re: /^(weight|βάρος|μικτό|καθαρό\s*βάρος)/i },
  { label: "ενεργειακή κλάση", re: /^(energy|ενεργειακ|eprel)/i },
  { label: "εγγύηση", re: /^(warrant|εγγύηση)/i },
];
/** Τι είναι αυτή η στήλη για εμάς. Ο προμηθευτής τη λέει «Gallery URL»· εμείς ζητάμε φωτογραφίες, και έτσι πρέπει να το διαβάσει. */
export const roleOf = (head: string) => MUST.find((m) => m.re.test(head.trim()))?.label ?? null;
/** Ίδια σύγκριση ετικετών με την εισαγωγή: τόνοι, κεφαλαία και διπλά κενά δεν χωρίζουν το «Χρώμα» από το «ΧΡΩΜΑ ». */
/** Πολλές διευθύνσεις σε ένα κελί (τυπικό στις φωτογραφίες): μία ανά γραμμή, αλλιώς κόβονται στη μέση και μοιάζουν χαλασμένες. */
const URLS = /^\s*https?:\/\/\S+([,;\s]+https?:\/\/\S+)+\s*$/i;
const LINKS_MAX = 6;
const key = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/ς/g, "σ").replace(/\s+/g, " ").trim();

const clip = (v: unknown) => {
  const s = unent(String(v ?? "")).replace(/\s+/g, " ").trim();
  if (URLS.test(s)) { const u = s.split(/[,;\s]+/).filter(Boolean); return u.slice(0, LINKS_MAX).join("\n") + (u.length > LINKS_MAX ? `\n…και ${u.length - LINKS_MAX} ακόμη` : ""); }
  return s.length > CELL ? `${s.slice(0, CELL)}…` : s;
};

/**
 * `body`: οι γραμμές χωρίς την επικεφαλίδα. `heads` όπως τις διάβασε ο αναγνώστης — κενή επικεφαλίδα κρατά τη θέση της,
 * γιατί μια άδεια στήλη στη μέση είναι κι αυτή πληροφορία για τον χειριστή.
 */
/**
 * **Ποιες φωτογραφίες θα δοκιμάσουμε.** Μία διεύθυνση ανά προϊόν, απλωμένες σε όλο το αρχείο και όχι οι πρώτες στη
 * σειρά: οι πρώτες γραμμές ενός καταλόγου είναι συνήθως οι πιο φροντισμένες, και θα έδειχναν τα πάντα εντάξει.
 */
function photoSample(heads: string[], body: string[][]): string[] {
  const cols = heads.map((h, i) => (roleOf(h) === "φωτογραφία" ? i : -1)).filter((i) => i >= 0);
  if (!cols.length) return [];
  const all: string[] = [];
  for (const r of body) for (const i of cols) { const u = String(r[i] ?? "").split(/[,;\s]+/).find((x) => /^https?:\/\//i.test(x)); if (u) { all.push(u); break; } }
  if (all.length <= LINKS_SAMPLE) return all;
  const step = all.length / LINKS_SAMPLE;
  return Array.from({ length: LINKS_SAMPLE }, (_, k) => all[Math.floor(k * step)]);
}

/** `ours`: τα χαρακτηριστικά που χρησιμοποιούμε πραγματικά, σε μορφή labelKey. Άδειο σύνολο: μόνο τα βασικά μετρούν. */
export function rawView(via: RawVia, heads: string[], body: string[][], total: number, note?: string, ours: ReadonlySet<string> = new Set()): RawView {
  const keep = heads.slice(0, RAW_FIELDS);
  const name = (h: string, i: number) => clip(h) || `Στήλη ${i + 1}`;
  // Τα κενά μετριούνται σε ΟΛΕΣ τις γραμμές της πηγής, όχι στις έξι που δείχνουμε: αλλιώς ένα «λείπει από 3 προϊόντα»
  // και ένα «λείπει από 2.900» φαίνονται ίδια, και ο προμηθευτής ακούει λάθος πράγμα.
  const of = body.length;
  const empties = heads.map((_, i) => body.reduce((n, r) => n + (String(r[i] ?? "").trim() ? 0 : 1), 0));
  const wanted = heads
    .map((h, i) => { const head = name(h, i), role = roleOf(head); return { head, empty: empties[i], of, all: of > 0 && empties[i] === of, must: !!role, role, ours: ours.has(key(head)) }; })
    .filter((g) => g.empty > 0 && (g.must || g.ours));
  // τα βασικά πρώτα, και μέσα σε κάθε ομάδα τα πιο άδεια: αυτά αλλάζουν πραγματικά το προϊόν στο site
  const gaps: RawGap[] = wanted
    .sort((a, b) => Number(b.must) - Number(a.must) || b.empty - a.empty)
    .slice(0, GAPS_MAX)
    .map(({ head, empty, of: n, all, must, role }) => ({ head, empty, of: n, all, must, role }));
  const skipped = heads.filter((h, i) => empties[i] > 0).length - wanted.length;
  const photos = photoSample(heads.map((h, i) => name(h, i)), body);
  return {
    via,
    cols: keep.map((h, i) => ({ ref: via === "xlsx" || via === "csv" ? colRef(i) : "", head: name(h, i), empty: empties[i] })),
    rows: body.slice(0, RAW_ROWS).map((r) => keep.map((_, i) => clip(r[i]))),
    total,
    moreCols: Math.max(0, heads.length - keep.length),
    wide: heads.length > WIDE,
    note: note ?? NOTE[via],
    gaps,
    skipped,
    photos,
    fields: heads.length,
  };
}

/**
 * **Το μήνυμα προς τον προμηθευτή.** Ο χειριστής δεν ξέρει να γράψει «η στήλη Noiselevel min είναι κενή σε 270 από 270
 * προϊόντα» — και δεν πρέπει να χρειάζεται. Το κείμενο βγαίνει έτοιμο, με τα δικά του ονόματα στηλών, ώστε να
 * αναγνωρίσει το αρχείο του, και χωρίς κατηγορίες: λέει τι λείπει, όχι ποιος φταίει.
 */
export function askText(fileName: string, v: RawView, extra: string[] = []): string {
  const n = (x: number) => x.toLocaleString("el-GR");
  const what = v.via === "xml" ? "στο XML που μας στέλνετε" : v.via === "pim" ? "στα στοιχεία που μας δίνετε από το Keyvoto" : `στο αρχείο «${fileName}» που μας στείλατε`;
  // Το όνομα της στήλης είναι το δικό του, για να την αναγνωρίσει· σε παρένθεση τι είναι για εμάς, για να ξέρει τι να βάλει μέσα.
  const lines = [...extra, ...v.gaps.map((g) => { const what = `«${g.head}»${g.role && key(g.head) !== key(g.role) ? ` (${g.role})` : ""}`;
    return g.all ? `· ${what}: ήρθε κενό σε όλα τα προϊόντα (${n(g.of)}).` : `· ${what}: λείπει από ${n(g.empty)} από τα ${n(g.of)} προϊόντα.`; })];
  return [
    `Καλημέρα σας,`,
    ``,
    `${what.charAt(0).toUpperCase()}${what.slice(1)} βρήκαμε ${n(v.total)} ${v.total === 1 ? "προϊόν" : "προϊόντα"}, ${v.gaps.length ? "αλλά κάποια στοιχεία λείπουν:" : "αλλά υπάρχει ένα πρόβλημα:"}`,
    ``,
    ...lines,
    ``,
    `Χωρίς αυτά τα στοιχεία τα προϊόντα δεν μπορούν να παρουσιαστούν σωστά στο eshop μας. Μπορείτε να τα συμπληρώσετε και να μας στείλετε ξανά το αρχείο;`,
    ``,
    `Ευχαριστούμε.`,
  ].join("\n");
}
