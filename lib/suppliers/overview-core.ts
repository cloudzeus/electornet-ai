/**
 * Ένας προμηθευτής σε μία γραμμή, χωρίς βάση και δίκτυο: σε ποιο στάδιο κολλάει η εισαγωγή του, ποια προβλήματα έχει και
 * ποιο είναι το επόμενο βήμα. Η σειρά των κανόνων στο `decide` είναι η σειρά που πιέζει εμάς.
 */
export type Kind = "done" | "now" | "stuck" | "todo";
export interface Stage { label: string; value: string; kind: Kind }
/** `href: null` = ανοίγει η γραμμή του προμηθευτή (η δουλειά γίνεται εκεί) */
export interface Act { label: string; href: string | null }
/** `rows`: έως τρία δείγματα, [πού, τι, γιατί] */
export interface Problem { key: string; n: number; text: string; act?: Act; rows: [string, string, string][] }
export interface FeedCounts { total: number; review: number; problems: number; queued: number; done: number; skipped: number }
export interface Req {
  id: string; number: string; status: string; why: string | null; turn: "us" | "supplier" | "none";
  sentAt: Date | null; openedAt: Date | null; submittedAt: Date | null; closedAt: Date | null; askedAt: Date | null; dueAt: Date;
  files: number; /** ευρήματα του ελέγχου που περιμένουν απάντηση */ open: number; /** βήμα στο Κέντρο εισαγωγής, αν άνοιξε εκεί */ hubStep: number | null; lateDays: number;
}
export interface Facts {
  id: string; mail: boolean; /** προϊόντα στο site με κενά· null = κανένα προϊόν στο site */ gaps: number | null;
  feed: FeedCounts | null; feedName: "XML" | "PIM"; mapped: boolean; noPrice: number; feedAt: Date | null;
  /** το ανοιχτό αίτημα, αλλιώς το πιο πρόσφατο κλειστό */ req: Req | null;
}
export interface Verdict { state: "us" | "them" | "ok"; tone?: "late" | "bad"; now: string; act: Act | null }

const n = (x: number) => x.toLocaleString("el-GR");
const days = (d: number) => `${d} ${d === 1 ? "μέρα" : "μέρες"}`;
export const XML_PAGE = "/admin/catalog/templates/xml";
export const HUB_STEPS = 5;
const OPEN = ["draft", "sent", "opened", "submitted", "needs-fix"];

/** Τα πλήθη ανά κατάσταση είδους → πέντε στάδια. Είδος με λόγο που το μπλοκάρει δεν μετρά στο «για πέρασμα». */
export function feedCounts(byStatus: Record<string, number>, blockedInReview: number): FeedCounts {
  const s = (k: string) => byStatus[k] ?? 0;
  return { total: Object.values(byStatus).reduce((a, b) => a + b, 0), review: Math.max(0, s("review") - blockedInReview), problems: blockedInReview + s("error"), queued: s("queued") + s("importing") + s("waiting"), done: s("done"), skipped: s("skipped") };
}

export function feedFlow(c: FeedCounts, name: "XML" | "PIM"): { flow: Stage[]; split: [number, Kind][] } {
  const st = (label: string, v: number, kind: Kind): Stage => ({ label, value: n(v), kind: v ? kind : "todo" });
  return {
    flow: [st(`Στο ${name}`, c.total, "done"), st("Τα αφήσαμε εκτός", c.skipped, "todo"), st("Για πέρασμα", c.review, "now"), st("Με πρόβλημα", c.problems, "stuck"), st("Περιμένουν SoftOne", c.queued, "now"), st("Στο site", c.done, "done")],
    split: ([[c.done, "done"], [c.review + c.queued, "now"], [c.problems, "stuck"], [c.skipped, "todo"]] as [number, Kind][]).filter(([v]) => v > 0),
  };
}

/** Τα έξι βήματα ενός αιτήματος με αρχεία. Σταματά στο πρώτο που δεν έχει γίνει: εκεί είναι ή εκεί κολλάει. */
export function requestFlow(r: Req | null, mail: boolean, day: (d: Date) => string): Stage[] {
  const L = ["Αίτημα", "Το άνοιξε", "Έστειλε αρχεία", "Έλεγχος αρχείων", "Κέντρο εισαγωγής", "Στο site"], out: Stage[] = L.map((label) => ({ label, value: "", kind: "todo" }));
  const set = (i: number, value: string, kind: Kind) => { out[i] = { label: L[i], value, kind }; return out; };
  if (!r || r.status === "cancelled") return set(0, mail ? "δεν στάλθηκε" : "λείπει email", mail ? "now" : "stuck");
  if (r.status === "draft") return set(0, "δεν έφυγε", "stuck");
  const late = r.lateDays > 0 ? `άργησε ${days(r.lateDays)}` : "", wait = (i: number, text: string) => set(i, late || text, late ? "stuck" : "now");
  set(0, r.sentAt ? `στάλθηκε ${day(r.sentAt)}` : "στάλθηκε", "done");
  if (r.status === "sent" && !r.openedAt) return wait(1, "όχι ακόμη");
  set(1, r.openedAt ? day(r.openedAt) : "ναι", "done");
  if (r.status === "sent" || r.status === "opened") return wait(2, r.files ? `ανέβασε ${n(r.files)}, δεν τα υπέβαλε` : "όχι ακόμη");
  set(2, `${r.submittedAt ? `${day(r.submittedAt)}, ` : ""}${n(r.files)} ${r.files === 1 ? "αρχείο" : "αρχεία"}`, "done");
  if (r.status === "needs-fix") return wait(3, `ζητήσαμε διόρθωση${r.askedAt ? ` ${day(r.askedAt)}` : ""}`);
  if (r.status === "done") { set(3, "έγινε", "done"); set(4, "έγινε", "done"); return set(5, r.closedAt ? `έκλεισε ${day(r.closedAt)}` : "έκλεισε", "done"); }
  if (r.hubStep == null) return set(3, r.open ? `${n(r.open)} ${r.open === 1 ? "εύρημα" : "ευρήματα"}` : "περιμένει εσένα", r.open ? "stuck" : "now");
  set(3, "έγινε", "done");
  return set(4, `βήμα ${Math.min(r.hubStep, HUB_STEPS)} από ${HUB_STEPS}`, "now");
}

const US: Record<string, [string, string]> = {
  draft: ["Το αίτημα δεν έχει φύγει ακόμη", "Δες το αίτημα"], submitted: ["Έστειλε αρχεία, θέλουν έλεγχο", "Έλεγξε τα αρχεία"], wrote: ["Σου έγραψε μήνυμα", "Διάβασέ το"],
  call: ["Δεν απαντά στις υπενθυμίσεις: πάρε τηλέφωνο", "Δες το αίτημα"], stuck: ["Κόλλησε στη δοκιμή του αρχείου του", "Βοήθησέ τον"],
};

/** Τι γίνεται τώρα και ποιο είναι το ένα επόμενο βήμα. */
export function decide(f: Facts, day: (d: Date) => string): Verdict {
  const r = f.req && OPEN.includes(f.req.status) ? f.req : null, card = r ? `/admin/promithies/${r.id}` : "";
  if (f.feed && !f.mapped) return { state: "us", now: `Το ${f.feedName} δεν έχει ρυθμιστεί ακόμη`, act: { label: `Ρύθμισε το ${f.feedName}`, href: XML_PAGE } };
  if (f.feed?.review) return { state: "us", now: `${n(f.feed.review)} είδη περιμένουν να τα περάσεις`, act: { label: "Πέρασε τα είδη", href: XML_PAGE } };
  if (r?.turn === "us") {
    if (r.status === "submitted" && r.hubStep != null) return { state: "us", now: `Στο Κέντρο εισαγωγής, βήμα ${Math.min(r.hubStep, HUB_STEPS)} από ${HUB_STEPS}`, act: { label: "Συνέχισε την εισαγωγή", href: card } };
    const [now, label] = US[r.why ?? r.status] ?? US.submitted;
    return { state: "us", tone: r.why === "call" || r.status === "draft" ? "bad" : undefined, now: `${r.number} · ${now}`, act: { label, href: card } };
  }
  if (f.feed?.problems) return { state: "us", now: `${n(f.feed.problems)} είδη του ${f.feedName} δεν περνούν`, act: { label: "Δες γιατί", href: null } };
  if (f.noPrice && !r) return f.mail
    ? { state: "us", now: `Το ${f.feedName} δεν δίνει τιμή σε ${n(f.noPrice)} νέα είδη`, act: { label: "Ζήτα τιμές", href: `/admin/promithies/neo?gia=${f.id}` } }
    : { state: "us", tone: "bad", now: `Λείπει τιμή σε ${n(f.noPrice)} είδη και δεν έχουμε email του`, act: { label: "Βάλε email", href: null } };
  if (r) {
    const now = r.lateDays > 0 ? `άργησε ${days(r.lateDays)}` : r.why === "unsent-files" ? "ανέβασε αρχεία, δεν τα υπέβαλε" : r.status === "needs-fix" ? "περιμένουμε τη διόρθωσή του" : r.status === "opened" ? "το άνοιξε, δεν έστειλε ακόμη" : `έχει χρόνο ως ${day(r.dueAt)}`;
    return { state: "them", tone: r.lateDays > 0 ? "late" : undefined, now: `${r.number} · ${now}`, act: { label: "Δες το αίτημα", href: card } };
  }
  if (f.gaps) return f.mail
    ? { state: "us", now: f.req ? `Το ${f.req.number} έκλεισε, μένουν ακόμη κενά` : "Δεν του έχουμε ζητήσει τίποτα", act: { label: "Στείλε αίτημα", href: `/admin/promithies/neo?gia=${f.id}` } }
    : { state: "us", tone: "bad", now: "Δεν έχουμε email του", act: { label: "Βάλε email", href: null } };
  return { state: "ok", act: null, now: f.feed ? (f.feedAt ? `Τελευταία ενημέρωση ${day(f.feedAt)}` : `Όλα τα είδη του ${f.feedName} πέρασαν`) : f.req?.status === "done" && f.req.closedAt ? `Έστειλε όσα ζητήσαμε, ${day(f.req.closedAt)}` : f.gaps == null ? "Κανένα προϊόν του στο site" : "Τα προϊόντα του είναι πλήρη" };
}

const clip = (s: string, max = 96) => (s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s);
/** Ο λόγος που δεν περνά ένα είδος, έτσι που να διαβάζεται μετά το «Ν είδη». Ίδιες λέξεις = ίδια ομάδα. */
export function feedReason(x: { problem: string | null; error: string | null; status: string }): string {
  if (x.status === "error") return `δεν πέρασαν: ${clip((x.error ?? "").split(" · ")[0].trim() || "σφάλμα στην εισαγωγή", 80)}`;
  const p = x.problem ?? "";
  return /δεν έχει SKU/.test(p) ? "χωρίς κωδικό (SKU)" : /υπάρχει και στη θέση/.test(p) ? "με διπλό κωδικό (SKU)" : `· ${clip(p)}`;
}

/** Ομάδες ανά αιτία, μεγαλύτερη πρώτη, με έως τρία δείγματα η καθεμία. */
export function group<T>(items: T[], keyOf: (x: T) => string, rowOf: (x: T) => [string, string, string], weight: (x: T) => number = () => 1): Problem[] {
  const by = new Map<string, Problem>();
  for (const x of items) {
    const key = keyOf(x), g = by.get(key) ?? { key, n: 0, text: key, rows: [] };
    g.n += weight(x);
    if (g.rows.length < 3) g.rows.push(rowOf(x));
    by.set(key, g);
  }
  return [...by.values()].sort((a, b) => b.n - a.n);
}
