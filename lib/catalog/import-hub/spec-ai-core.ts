import { UserError } from "@/lib/catalog/foreign-import/core";

/**
 * **Πρόταση AI ανά ομάδα χαρακτηριστικών** (βήμα «Χαρακτηριστικά»): για όσα δικά μας χαρακτηριστικά μένουν κενά ή θέλουν ματιά, ποια
 * αχρησιμοποίητη ετικέτα του αρχείου ταιριάζει. Καθαρά κομμάτια, χωρίς βάση/δίκτυο. Το AI ΜΟΝΟ προτείνει: ό,τι απαντά περνά από εδώ
 * (μόνο αριθμοί που δόθηκαν, ένα ζεύγος ανά στόχο και ανά ετικέτα) και φαίνεται ως «πρόταση AI» που θέλει «Δέξου» — ποτέ βέβαιο.
 */
/** `source: "icecat"`: ετικέτα του Icecat (μετά το «Ψάξε τώρα») — η πρότασή της γεμίζει μόνο όπου το αρχείο είναι κενό */
export interface SpecAiAsk { group: string; targets: { key: string; values: string[] }[]; labels: { key: string; label: string; samples: string[]; source?: "icecat" }[] }
/** `doubt`: δεύτερη γνώμη — το AI είδε μια δική μας αβέβαιη πρόταση (στόχος ← ετικέτα) και δεν την έδωσε. Σημάδι, όχι πρόταση. */
export interface SpecAiPick { target: string; label: string; reason: string; confidence: number; doubt?: true }

const MAX_TARGETS = 80, MAX_LABELS = 60 /* ανά πηγή */, MAX_VALUES = 8, MAX_SAMPLES = 5, MAX_TEXT = 120, MIN_CONF = 0.3, MAX_REASON = 160;

export const SPEC_AI_SYSTEM =
  "Αντιστοιχίζεις χαρακτηριστικά προϊόντων ενός ελληνικού e-shop ηλεκτρικών. Σου δίνονται τα ΔΙΚΑ ΜΑΣ χαρακτηριστικά μιας ομάδας " +
  "(με αριθμό, όνομα και τις τιμές που ήδη γράφουμε) και ετικέτες με αριθμό και δείγματα τιμών: του αρχείου ενός προμηθευτή και, " +
  "όπου γράφει source \"icecat\", του Icecat για τα ίδια προϊόντα. " +
  "Για κάθε δικό μας χαρακτηριστικό βρες την ετικέτα με το ΙΔΙΟ νόημα — όχι απλώς παρόμοια λέξη: οι τιμές της ετικέτας πρέπει να " +
  "μπορούν να γραφτούν ως τιμές του χαρακτηριστικού (π.χ. «Smart platform: QuuxOS» → «Smart TV: Ναι»). Αν καμία δεν ταιριάζει, μην το " +
  "βάλεις. Κάθε ετικέτα σε έναν στόχο το πολύ. Απαντάς ΜΟΝΟ με JSON: {\"pairs\":[{\"t\":αριθμός χαρακτηριστικού,\"l\":αριθμός ετικέτας," +
  "\"why\":σύντομος λόγος στα ελληνικά (έως 15 λέξεις),\"c\":εμπιστοσύνη 0–1}]}.";

/** Το μήνυμα: στόχοι και ετικέτες αριθμημένα (ο αριθμός είναι ασφαλέστερος από ελεύθερο κείμενο ως κλειδί). */
export const specAiUser = (a: SpecAiAsk) => ({
  group: a.group,
  targets: a.targets.map((t, i) => ({ n: i + 1, name: t.key, values: t.values })),
  labels: a.labels.map((l, i) => ({ n: i + 1, label: l.label, samples: l.samples, ...(l.source ? { source: l.source } : {}) })),
});

/** Η απάντηση → έγκυρες προτάσεις: μόνο αριθμοί της λίστας, ένα ζεύγος ανά στόχο και ανά ετικέτα, εμπιστοσύνη ≥ 0,3 (κόβεται στο 1). */
export function readSpecAi(json: unknown, a: SpecAiAsk): SpecAiPick[] {
  const pairs = json && typeof json === "object" && Array.isArray((json as { pairs?: unknown }).pairs) ? (json as { pairs: unknown[] }).pairs : [];
  const out: SpecAiPick[] = [], usedT = new Set<number>(), usedL = new Set<number>();
  for (const p of pairs) {
    if (!p || typeof p !== "object") continue;
    const { t, l, why, c } = p as { t?: unknown; l?: unknown; why?: unknown; c?: unknown };
    const ti = Number(t), li = Number(l), conf = Math.min(1, Number(c));
    if (!Number.isInteger(ti) || !Number.isInteger(li) || ti < 1 || li < 1 || ti > a.targets.length || li > a.labels.length) continue;
    if (usedT.has(ti) || usedL.has(li) || !(conf >= MIN_CONF) || typeof why !== "string" || !why.trim()) continue;
    usedT.add(ti); usedL.add(li);
    out.push({ target: a.targets[ti - 1].key, label: a.labels[li - 1].key, reason: why.trim().slice(0, MAX_REASON), confidence: conf });
  }
  return out;
}

/**
 * Δεύτερη γνώμη: από τις αβέβαιες προτάσεις των κανόνων που στάλθηκαν στο AI (και ο στόχος και η ετικέτα μέσα στο ερώτημα),
 * όσες ΔΕΝ γύρισαν ως ζεύγος του μπαίνουν δίπλα στις προτάσεις του ως `doubt`: «δες το πριν το δεχτείς».
 */
export const withDoubts = (picks: SpecAiPick[], checks: { target: string; label: string }[]): SpecAiPick[] => [
  ...picks,
  ...checks.filter((c) => !picks.some((p) => p.target === c.target && p.label === c.label)).map((c) => ({ ...c, reason: "", confidence: 0, doubt: true as const })),
];

const texts = (raw: unknown, max: number) => (Array.isArray(raw) ? raw.filter((x): x is string => typeof x === "string" && !!x.trim() && x.length <= MAX_TEXT).slice(0, max) : []);
const str = (raw: unknown) => (typeof raw === "string" && raw.trim() && raw.length <= 200 ? raw.trim() : null);
/** Το αίτημα του browser → ελεγμένο ερώτημα (όρια μεγέθους, μόνο κείμενα). Τίποτα να ρωτηθεί = σφάλμα χρήστη. */
export function parseSpecAiAsk(raw: unknown): SpecAiAsk {
  const bad = new UserError("Δεν υπάρχει τίποτα για πρόταση AI σε αυτή την ομάδα.");
  if (!raw || typeof raw !== "object") throw bad;
  const r = raw as Record<string, unknown>;
  const targets = (Array.isArray(r.targets) ? r.targets : []).slice(0, MAX_TARGETS).flatMap((t) => { const k = str((t as { key?: unknown })?.key); return k ? [{ key: k, values: texts((t as { values?: unknown }).values, MAX_VALUES) }] : []; });
  const all = (Array.isArray(r.labels) ? r.labels : []).flatMap((l) => {
    const k = str((l as { key?: unknown })?.key), n = str((l as { label?: unknown })?.label), ice = (l as { source?: unknown })?.source === "icecat";
    return k && n ? [{ key: k, label: n, samples: texts((l as { samples?: unknown }).samples, MAX_SAMPLES), ...(ice ? { source: "icecat" as const } : {}) }] : [];
  });
  // έως 60 ανά πηγή (ο browser τις στέλνει ήδη κατά πλήθος ειδών)
  const labels = [...all.filter((l) => !l.source).slice(0, MAX_LABELS), ...all.filter((l) => l.source).slice(0, MAX_LABELS)];
  if (!targets.length || !labels.length) throw bad;
  return { group: str(r.group) ?? "", targets, labels };
}
