/**
 * **Ανάλυση όλου του αρχείου με AI** (βήμα 2, κατηγορία ανά διαδρομή): ΜΙΑ κλήση για όλο το αρχείο — όλες οι διαδρομές με 3 ονόματα
 * η καθεμία και το δέντρο κατηγοριών μας. Το AI λέει (α) τι αρχείο είναι (τομέας: ποιοι αρχικοί φάκελοί μας, π.χ. «Computing») και
 * (β) μία κατηγορία ανά διαδρομή. Ο τομέας κόβει τις αδύναμες προτάσεις εκτός τομέα (λέξεις / χαρακτηριστικά: «CPU Cooler» →
 * «Κλιματισμός › Air Cooler»)· η κατηγορία του AI είναι πάντα πρόταση για έλεγχο — ποτέ βέβαιη, ποτέ μνήμη χωρίς «Σωστό».
 * Καθαρές συναρτήσεις — χωρίς βάση και δίκτυο, για tests.
 */
import type { CatHow, PathScore } from "@/lib/data-import";

export interface PathAiOption { id: string; path: string }
export interface PathAiAsk { key: string; path: string; rows: number; names: string[] }
export interface PathAiPick { key: string; categoryId: string | null; why: string }
export interface FileProfile { summary: string; roots: string[] }

/** Πάνω από τόσες διαδρομές σε μία κλήση δεν στέλνουμε (οι υπόλοιπες μένουν με τα κανονικά τεκμήρια). */
export const PATH_AI_MAX = 150;

export const PATH_AI_SYSTEM =
  "Είσαι υπεύθυνος καταλόγου σε e-shop ηλεκτρικών και ηλεκτρονικών ειδών. Σου δίνω τον τιμοκατάλογο ενός προμηθευτή: τις διαδρομές " +
  "κατηγοριών του (φάκελος › υποφάκελος) με πόσα είδη έχει η καθεμία και παραδείγματα ονομάτων, και τις κατηγορίες του καταστήματος αριθμημένες. " +
  "Πρώτα κατάλαβε τι αρχείο είναι συνολικά (π.χ. πληροφορική, λευκές συσκευές, κινητά). Μετά διάλεξε για κάθε διαδρομή την πιο ειδική κατηγορία " +
  "του καταστήματος που περιγράφει τι ΕΙΝΑΙ τα είδη της, μέσα στον τομέα του αρχείου. Ανταλλακτικά ή εξαρτήματα χωρίς δική τους κατηγορία " +
  "(π.χ. μνήμες RAM, επεξεργαστές, μητρικές, τροφοδοτικά) → n=null· μην τα βάζεις σε άσχετη κατηγορία με παρόμοια λέξη. " +
  "Απαντάς ΜΟΝΟ με JSON: {\"summary\":string (μία πρόταση στα ελληνικά: τι είδη έχει το αρχείο),\"roots\":[string] (οι αρχικοί φάκελοι του " +
  "καταστήματος όπου ανήκει το αρχείο, όπως γράφονται πριν από το πρώτο «›»),\"paths\":[{\"k\":number,\"n\":number|null,\"why\":string (έως 12 λέξεις στα ελληνικά)}]}. " +
  "Μία γραμμή ανά διαδρομή, με το k που σου δόθηκε.";

/** Το μήνυμα: κατηγορίες αριθμημένες (φθηνότερο και ασφαλέστερο από τα id) και διαδρομές με αριθμό. */
export const pathAiUser = (options: PathAiOption[], asks: PathAiAsk[]) => ({
  categories: options.map((o, i) => `${i + 1}. ${o.path}`),
  paths: asks.slice(0, PATH_AI_MAX).map((a, i) => ({ k: i + 1, path: a.path, items: a.rows, names: a.names.slice(0, 3).map((n) => n.slice(0, 120)) })),
});

/** Ο αρχικός φάκελος μιας διαδρομής μας («Computing › Networking › Modems» → «Computing»). */
export const rootOf = (path: string) => path.split("›")[0].trim();

/** Απάντηση του AI → προφίλ αρχείου + μία πρόταση ανά διαδρομή. Ό,τι δεν ρωτήθηκε ή δεν είναι δική μας κατηγορία πετιέται. */
export function readPathAi(json: unknown, options: PathAiOption[], asks: PathAiAsk[]): { profile: FileProfile | null; picks: PathAiPick[] } {
  const j = (json && typeof json === "object" ? json : {}) as { summary?: unknown; roots?: unknown; paths?: unknown };
  const ourRoots = new Set(options.map((o) => rootOf(o.path)));
  const roots = Array.isArray(j.roots) ? [...new Set(j.roots.map((r) => String(r).trim()).filter((r) => ourRoots.has(r)))] : [];
  const summary = typeof j.summary === "string" ? j.summary.trim().slice(0, 240) : "";
  const asked = asks.slice(0, PATH_AI_MAX);
  const out = new Map<string, PathAiPick>();
  for (const it of (Array.isArray(j.paths) ? j.paths : []) as { k?: unknown; n?: unknown; why?: unknown }[]) {
    const k = Number(it?.k), a = asked[k - 1];
    if (!Number.isInteger(k) || !a || out.has(a.key)) continue;
    const n = it?.n == null ? null : Number(it.n);
    if (n !== null && (!Number.isInteger(n) || n < 1 || n > options.length)) continue;
    out.set(a.key, { key: a.key, categoryId: n === null ? null : options[n - 1].id, why: typeof it.why === "string" ? it.why.trim().slice(0, 140) : "" });
  }
  return { profile: summary || roots.length ? { summary, roots } : null, picks: [...out.values()] };
}

/** Τεκμήρια που δεν αρκούν μόνα τους έξω από τον τομέα του αρχείου (λέξεις, χαρακτηριστικά, γειτονικοί φάκελοι, συνώνυμα). */
const WEAK: ReadonlySet<CatHow> = new Set<CatHow>(["keywords", "specs", "folder", "synonym"]);

/**
 * Εφαρμογή στις διαδρομές (χωρίς να αγγίζει μνήμη και βέβαιες):
 * - υποψήφιες εκτός τομέα μόνο με αδύναμα τεκμήρια φεύγουν (όχι αν ο τομέας είναι άγνωστος)·
 * - η κατηγορία του AI μπαίνει υποψήφια με τεκμήριο «ai» (ή προστίθεται στην ίδια) και γίνεται πρώτη όπου δεν υπάρχει βέβαιη·
 * - `sure` δεν αλλάζει ποτέ από το AI. Το `pick` γίνεται η πρώτη υποψήφια (ή null).
 */
export function applyPathAi<P extends Pick<PathScore, "key" | "rows" | "candidates" | "pick" | "sure" | "memory">>(paths: P[], profile: FileProfile | null, picks: PathAiPick[], pathOf: (id: string) => string | undefined): P[] {
  const roots = new Set(profile?.roots ?? []);
  const byKey = new Map(picks.map((p) => [p.key, p]));
  return paths.map((p) => {
    if (p.memory) return p;
    const ai = byKey.get(p.key);
    let cands = p.candidates.filter((c) => {
      if (!roots.size || (p.sure && c.categoryId === p.pick)) return true;
      const path = pathOf(c.categoryId);
      return !path || roots.has(rootOf(path)) || !c.kinds.every((k) => WEAK.has(k)) || c.categoryId === ai?.categoryId;
    });
    if (ai?.categoryId && pathOf(ai.categoryId)) {
      const why = `Ανάλυση όλου του αρχείου (AI): ${ai.why || "ταιριάζει με τα είδη της διαδρομής"} — έλεγξέ το`;
      const had = cands.find((c) => c.categoryId === ai.categoryId);
      const mine = had ? { ...had, kinds: [...new Set([...had.kinds, "ai" as CatHow])], evidence: [why, ...had.evidence].slice(0, 3) } : { categoryId: ai.categoryId, score: 0, share: 0, rows: p.rows, kinds: ["ai" as CatHow], evidence: [why] };
      const rest = cands.filter((c) => c.categoryId !== ai.categoryId);
      // βέβαιη διαδρομή: η βέβαιη μένει πρώτη (αν το AI συμφωνεί, είναι η ίδια), η πρόταση του AI δεύτερη
      const sure = p.sure && p.pick !== ai.categoryId ? rest.find((c) => c.categoryId === p.pick) : undefined;
      cands = sure ? [sure, mine, ...rest.filter((c) => c !== sure)] : [mine, ...rest];
    }
    if (cands.length === p.candidates.length && cands.every((c, i) => c === p.candidates[i])) return p;
    return { ...p, candidates: cands, pick: p.sure ? p.pick : cands[0]?.categoryId ?? null };
  });
}
