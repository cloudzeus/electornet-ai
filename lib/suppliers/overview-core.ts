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
/**
 * Ένα αρχείο που πέρασε από το Κέντρο εισαγωγής (ξένο Excel/CSV ή δικό μας template), με όλες τις προσπάθειές του μαζί.
 * `status`: η τελευταία εκτέλεση· null = ο οδηγός έμεινε πριν από την προεπισκόπηση, στο βήμα `step`.
 */
export interface FileTry {
  name: string; own: boolean; tries: number; at: Date; by: string | null; idleDays: number;
  step: number | null; draftId: string | null; jobId: string | null; status: "draft" | "partial" | "applied" | null;
  /** γραμμές: έτοιμες να περάσουν, με πρόβλημα, σε αναμονή SoftOne, που πέρασαν, νέα είδη προς έγκριση, με σφάλμα στην εκτέλεση */
  ready: number; bad: number; waiting: number; done: number; pending: number; errors: number;
  /** δείγματα γραμμών που δεν περνούν: [κωδικός, τίτλος, γιατί] */ rows: [string, string, string][];
  /** πώς δέθηκε με τον προμηθευτή, όταν δεν ήταν από τα είδη του */ hint?: string;
}
export interface Facts {
  id: string; mail: boolean; /** προϊόντα στο site με κενά· null = κανένα προϊόν στο site */ gaps: number | null;
  feed: FeedCounts | null; feedName: "XML" | "PIM"; mapped: boolean; noPrice: number; feedAt: Date | null;
  /** το ανοιχτό αίτημα, αλλιώς το πιο πρόσφατο κλειστό */ req: Req | null;
  /** η πιο πρόσφατη εισαγωγή από αρχείο που δεν τελείωσε */ file?: FileTry | null;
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

export const IMPORT_PAGE = "/admin/catalog/templates/import", HUB_PAGE = "/admin/catalog/templates/kentro";
export const FILE_STEPS = ["Αρχείο", "Στήλες", "Τιμή & κατηγορία", "Προεπισκόπηση", "Εκτέλεση", "Στο site"];
/** Μέρες χωρίς κίνηση που κάνουν μια μισή εισαγωγή «κολλημένη» αντί για «σε εξέλιξη». */
export const FILE_IDLE_DAYS = 3;
/** Όσο κρατά το Κέντρο εισαγωγής μια δουλειά χωρίς αλλαγή (DRAFT_TTL_DAYS). */
export const FILE_DROP_DAYS = 30;
const rowsOf = (x: number) => `${n(x)} ${x === 1 ? "γραμμή" : "γραμμές"}`, passed = (x: number) => `${x === 1 ? "πέρασε" : "πέρασαν"} ${n(x)}`;
/** Σε ποιο από τα έξι βήματα βρίσκεται το αρχείο (0–5· 5 = τελείωσε). */
const filePos = (t: FileTry) => (t.status === "applied" ? 5 : t.status === "partial" ? 4 : t.status === "draft" ? 3 : Math.min(Math.max(t.step ?? 1, 1), 4) - 1);
export const fileOpen = (t: FileTry) => t.status !== "applied";
/** Οι γραμμές που δεν πέρασαν: μετά την εκτέλεση μετρά το σφάλμα της, πριν από αυτήν το πρόβλημα της προεπισκόπησης. */
export const fileBad = (t: FileTry) => (t.status === "draft" || t.status == null ? t.bad : Math.max(t.errors, 0));

/** Η κατάσταση ενός αρχείου σε μία φράση, με το χρώμα της και το ένα κουμπί που το προχωρά. */
/** `short`: το ίδιο σε λίγες λέξεις, για τη στήλη «Τι γίνεται τώρα» της γραμμής του προμηθευτή. */
export function fileState(t: FileTry): { kind: Kind; text: string; short?: string; act: Act } {
  const bad = fileBad(t), tail = bad ? `, ${rowsOf(bad)} δεν ${bad === 1 ? "πέρασε" : "πέρασαν"}` : "";
  if (t.status === "applied") return {
    kind: bad ? "stuck" : "done", act: { label: "Άνοιξε στο Κέντρο εισαγωγής", href: HUB_PAGE },
    text: t.own ? `δικό μας αρχείο, άλλαξε ${n(t.done)} ${t.done === 1 ? "είδος" : "είδη"}` : `${passed(t.done)} ${t.done === 1 ? "είδος" : "είδη"}${t.pending ? `, ${n(t.pending)} νέα περιμένουν έγκριση` : ""}${tail}`,
  };
  // μισή δουλειά χωρίς κίνηση όσο κρατά το Κέντρο μια δουλειά: δεν τη συνεχίζει κανείς, άρα δεν είναι πια πρόβλημα
  const left = t.idleDays >= FILE_DROP_DAYS, kind: Kind = left ? "todo" : t.idleDays >= FILE_IDLE_DAYS || bad > 0 ? "stuck" : "now";
  const act: Act = { label: "Συνέχισε", href: t.draftId ? `${IMPORT_PAGE}?draft=${t.draftId}` : t.jobId ? `${IMPORT_PAGE}?job=${t.jobId}` : IMPORT_PAGE };
  const pos = filePos(t), where = `βήμα ${Math.min(pos + 1, 5)} από 5 (${FILE_STEPS[pos]})`;
  if (left) return { kind, act, text: `εγκαταλείφθηκε στο ${where}` };
  if (t.status === "partial") return { kind, act, text: `${passed(t.done)}${t.waiting ? `, ${n(t.waiting)} περιμένουν το SoftOne` : ""}${tail}`, short: bad ? `${rowsOf(bad)} δεν ${bad === 1 ? "πέρασε" : "πέρασαν"}` : `${n(t.waiting)} περιμένουν το SoftOne` };
  if (t.status === "draft") return { kind, act, text: `η προεπισκόπηση δεν εκτελέστηκε · ${rowsOf(t.ready)} ${t.ready === 1 ? "έτοιμη" : "έτοιμες"}${t.bad ? `, ${n(t.bad)} με πρόβλημα` : ""}`, short: t.bad ? `${rowsOf(t.bad)} δεν ${t.bad === 1 ? "περνά" : "περνούν"}` : "η προεπισκόπηση δεν εκτελέστηκε" };
  return { kind, act, text: `${kind === "stuck" ? "έμεινε" : "είναι"} στο ${where}` };
}

/** Το αρχείο ως πρόβλημα του προμηθευτή: γραμμές που δεν περνούν, ή δουλειά που έμεινε στη μέση. Αλλιώς null. */
export function fileProblem(t: FileTry, key: string): Problem | null {
  const st = fileState(t), bad = fileBad(t);
  if (st.kind !== "stuck") return null;
  return bad ? { key, n: bad, text: `${bad === 1 ? "γραμμή" : "γραμμές"} του «${t.name}» δεν ${bad === 1 ? "περνά" : "περνούν"}`, act: st.act, rows: t.rows }
    : { key, n: 1, text: `αρχείο: το «${t.name}» ${st.text}`, act: st.act, rows: [] };
}

/** Από πολλά αρχεία, αυτό που ζητά δουλειά τώρα: πρώτα όποιο κόλλησε, μετά το πιο πρόσφατο σε εξέλιξη. */
export const fileNow = (list: FileTry[]) => list.map((t) => ({ t, k: fileState(t).kind })).filter((x) => x.k === "now" || x.k === "stuck").sort((a, b) => Number(b.k === "stuck") - Number(a.k === "stuck") || b.t.at.getTime() - a.t.at.getTime())[0]?.t ?? null;

/** Τα έξι βήματα ενός αρχείου στο Κέντρο εισαγωγής, ίδια μορφή με του αιτήματος και του feed. */
export function fileFlow(t: FileTry, day: (d: Date) => string): Stage[] {
  const pos = filePos(t), st = fileState(t), bad = fileBad(t);
  return FILE_STEPS.map((label, i) => {
    if (i === 0) return { label, value: `${n(t.tries)} ${t.tries === 1 ? "προσπάθεια" : "προσπάθειες"}`, kind: pos === 0 ? st.kind : "done" };
    if (i === 3 && pos >= 3 && t.status !== null) return { label, value: bad && pos === 3 ? `${n(bad)} με πρόβλημα` : rowsOf(t.ready + t.bad), kind: pos === 3 ? st.kind : "done" };
    if (i === 4 && pos >= 4) return { label, value: pos === 4 ? (bad ? `${n(bad)} δεν πέρασαν` : `${n(t.done)} πέρασαν`) : `${n(t.done)} πέρασαν`, kind: pos === 4 ? st.kind : bad ? "stuck" : "done" };
    if (i === 5 && pos === 5) return { label, value: day(t.at), kind: "done" };
    return { label, value: i < pos ? "έγινε" : i === pos ? `από ${day(t.at)}` : "", kind: i < pos ? "done" : i === pos ? st.kind : "todo" };
  });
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
  if (f.file) { const st = fileState(f.file); return { state: "us", tone: st.kind === "stuck" ? "late" : undefined, now: `Αρχείο εισαγωγής: ${st.short ?? st.text}`, act: { label: st.act.label === "Συνέχισε" ? "Συνέχισε την εισαγωγή" : st.act.label, href: st.act.href } }; }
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
