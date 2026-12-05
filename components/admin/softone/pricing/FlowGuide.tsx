"use client";
import type { ReactNode } from "react";
import { ChevronLeft, ChevronRight, Maximize2, Play } from "lucide-react";
import { dimShort, fmtField, lineTitle, policyLines, type LineCalc as Calc, type Policy, type Rule } from "@/lib/softone/pricing-policy-core";
import type { Names, SimLine, Simulation } from "@/lib/softone/pricing-policy";

/** focus: ό,τι μένει φωτεινό· zoom: πού ζουμάρει (αν λείπει, στο focus). */
export interface GuideStep { title: string; focus: string[]; zoom?: string[]; body: ReactNode }

const eur = (v: number) => `${v.toLocaleString("el-GR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
/** Διαδοχικά στοιχεία που ικανοποιούν το `same` μαζεύονται σε μία ομάδα· τα υπόλοιπα μένουν μόνα τους. */
const runs = <T,>(xs: T[], same: (x: T) => boolean) => xs.reduce<T[][]>((acc, x) => {
  const last = acc[acc.length - 1];
  if (same(x) && last && same(last[0])) last.push(x); else acc.push([x]);
  return acc;
}, []);
const fieldName = (label: string) => label.replace(/\s*\(.*\)/, "").replace("Εκπτωση", "Έκπτωση");

/**
 * Τα βήματα του οδηγού για μια συμφωνία: συμφωνία → σειρές → κάθε σειρά χωριστά → όλα μαζί στη γραμμή. Με επιλεγμένο
 * είδος της δοκιμής, κάθε βήμα λέει τι έψαξε και τι βρήκε με τα πραγματικά στοιχεία του πελάτη και του είδους.
 */
export function guideSteps({ policy, rules, rows, customers, names, customer, line, calc }: {
  policy: Policy; rules: Record<string, Rule>; rows: Record<string, number>; customers: number; names: Names;
  customer: Simulation["customer"]; line: SimLine | null; calc: Calc | null;
}): GuideStep[] {
  const lines = policyLines(policy);
  const heads = lines.map((_, n) => `h${n}`);
  const ctx = line?.ctx ?? {};
  const val = (dimId: number) => {
    const v = ctx[dimId];
    if (dimId === 51 && line) return line.code;
    if (dimId === 21 && customer) return customer.name;
    return v ? names[dimId]?.[v] ?? `#${v}` : null;
  };
  const rid = (key: string) => key.split(":")[1];
  const B = ({ children }: { children: ReactNode }) => <b className="text-eu-ink">{children}</b>;

  const steps: GuideStep[] = [{
    title: "Ο πελάτης έχει μία συμφωνία",
    focus: ["p", ...heads],
    zoom: ["p"],
    body: customer && line ? (
      <p className="m-0"><B>{customer.name}</B> ({customer.code}) έχει στην καρτέλα του τη συμφωνία <B>{policy.id}</B>. Τιμολογιακή κατηγορία: <B>{val(26) ?? "καμία"}</B> · Εμπορική κατηγορία: <B>{val(23) ?? "καμία"}</B>. Αυτά, μαζί με τα στοιχεία του είδους <B>{line.code}</B>, ψάχνουν οι κανόνες.</p>
    ) : (
      <p className="m-0">Κάθε πελάτης έχει στην καρτέλα του μία συμφωνία. Αυτήν την έχουν <B>{customers.toLocaleString("el-GR")}</B> {policy.sodtype === 12 ? "προμηθευτές" : "πελάτες"}. Για κάθε γραμμή παραστατικού τους, το SoftOne διαβάζει τη συμφωνία από πάνω προς τα κάτω.</p>
    ),
  }, {
    title: `Η συμφωνία έχει ${lines.length} ${lines.length === 1 ? "σειρά" : "σειρές"}`,
    focus: ["p", ...heads],
    body: (
      <div className="grid gap-2">
        <p className="m-0">Κάθε σειρά δίνει κάτι διαφορετικό και δουλεύει μόνη της. Στο τέλος μετράνε <B>όλες μαζί</B>.</p>
        <ul className="m-0 pl-5 grid gap-0.5">
          {lines.map(({ ids, doc }, n) => <li key={n}>{doc ? "Παραστατικό" : `Σειρά ${n + 1}`}: <B>{lineTitle(ids.map((id) => `${policy.sodtype}:${id}`), rules, rows, doc)}</B></li>)}
        </ul>
      </div>
    ),
  }];

  lines.forEach(({ ids, doc }, n) => {
    const keys = ids.map((id) => `${policy.sodtype}:${id}`);
    const t = line?.trace[n];
    const title = `${doc ? "Παραστατικό" : `Σειρά ${n + 1}`}: ${lineTitle(keys, rules, rows, doc)}`;
    const focus = [`h${n}`, ...keys.map((k) => `${n}-${k}`), `r${n}`];
    if (!t) {
      const live = keys.filter((k) => (rows[k] ?? 0) > 0);
      steps.push({ title, focus, body: (
        <div className="grid gap-2">
          <p className="m-0">Οι κανόνες δοκιμάζονται <B>από πάνω προς τα κάτω</B>. Ο πρώτος που βρίσκει εγγραφή για τον πελάτη και το είδος <B>κερδίζει</B> και η σειρά σταματά.</p>
          <ol className="m-0 pl-5 grid gap-0.5">
            {keys.map((k) => { const r = rules[k]; return <li key={k}><span className="font-mono">{rid(k)}</span> {r?.name ?? ""} <span className="text-eu-muted">· {(rows[k] ?? 0) ? `ελέγχει ${r?.dims.map((d) => dimShort(d, r.sodtype)).join(" + ")}` : "χωρίς εγγραφές, περνά"}</span></li>; })}
          </ol>
          {live.length < keys.length && <p className="m-0 text-eu-muted">Οι γκρι κανόνες δεν έχουν καμία εγγραφή σήμερα, άρα δεν κάνουν τίποτα.</p>}
          <p className="m-0 text-eu-muted">Κάνε μια δοκιμή πιο πάνω για να δεις τη διαδρομή ενός πραγματικού είδους.</p>
        </div>
      ) });
      return;
    }
    const empty = (x: { rule: string; status: string }) => !(rows[x.rule] ?? 0) && x.status === "miss";
    const winAt = t.steps.findIndex((s) => s.status === "match");
    const tried = winAt >= 0 ? t.steps.slice(0, winAt + 1) : t.steps;
    const rest = winAt >= 0 ? keys.slice(winAt + 1) : [];
    steps.push({ title, focus, body: (
      <div className="grid gap-2">
        <ol className="m-0 pl-5 grid gap-1">
          {runs(tried, empty).map((run) => {
            if (empty(run[0])) {
              return <li key={run[0].rule}><span className="font-mono">{run.map((x) => rid(x.rule)).join(", ")}</span>: χωρίς εγγραφές σήμερα, {run.length > 1 ? "περνούν" : "περνά"}.</li>;
            }
            const s = run[0], r = rules[s.rule];
            const dims = r?.dims.map((d) => `${dimShort(d, r.sodtype)} = ${val(d.id) ?? "—"}`).join(", ");
            const text = !r ? "δεν φορτώθηκε."
              : s.status === "match" ? <>βρήκε εγγραφή για {dims} → <span className="text-eu-green font-bold">{t.result.filter((x) => x.value).map((x) => `${fieldName(x.field.label)} ${fmtField(x.field.id, x.value)}`).join(" · ") || "0"}</span>. <B>Κερδίζει.</B></>
              : s.status === "no-ctx" ? <>θέλει <B>{s.missing?.map((d) => dimShort(d)).join(", ")}</B>, που λείπει από την καρτέλα, άρα δεν ψάχνει.</>
              : s.status === "zero" ? "βρήκε εγγραφή με 0, συνεχίζει."
              : <>ψάχνει {dims}: δεν βρήκε, συνεχίζει.</>;
            return <li key={s.rule}><span className="font-mono">{rid(s.rule)}</span>: {text}</li>;
          })}
        </ol>
        {rest.length > 0 && <p className="m-0 text-eu-muted">Οι {rest.map(rid).join(", ")} δεν εξετάζονται, γιατί η σειρά σταμάτησε.</p>}
        {winAt < 0 && <p className="m-0 font-bold text-eu-ink-3">Κανένας κανόνας δεν βρήκε κάτι: αυτή η σειρά δεν δίνει τίποτα.</p>}
      </div>
    ) });
  });

  const erpNet = line?.erp ? Number(line.erp.LINEVAL) : null;
  steps.push({
    title: "Όλα μαζί στη γραμμή",
    focus: [...lines.map((_, n) => `r${n}`), "t"],
    zoom: ["t"],
    body: calc ? (
      <div className="grid gap-1">
        <p className="m-0">Τιμή <B>{eur(calc.price)}</B> {calc.priceRule ? `από τον κανόνα ${rid(calc.priceRule)}` : "από την καρτέλα του είδους, γιατί καμία σειρά δεν έδωσε τιμή"}.</p>
        {calc.parts.map((p) => <p key={p.label} className="m-0">Μετά {p.label.toLowerCase()} {p.pct != null ? `${fmtField(9, p.pct)} ` : ""}(κανόνας {rid(p.rule)}): <B>−{eur(p.amount)}</B>{p.pct != null ? ", πάνω στο ποσό που έμεινε" : ""}.</p>)}
        <p className="m-0">Καθαρή αξία <B>{eur(calc.net)}</B>{erpNet != null ? (Math.abs(erpNet - calc.net) < 0.011 ? ", ίδια με τον υπολογισμό του SoftOne." : `· το SoftOne βγάζει ${eur(erpNet)}.`) : "."}</p>
      </div>
    ) : (
      <p className="m-0">Ό,τι έδωσε κάθε σειρά μπαίνει μαζί στη γραμμή. Αν καμία σειρά δεν δώσει τιμή, μένει η τιμή της καρτέλας του είδους. Οι εκπτώσεις % εφαρμόζονται η μία μετά την άλλη, και στο τέλος αφαιρείται η έκπτωση σε €.</p>
    ),
  });
  return steps;
}

/** Ο οδηγός δίπλα στο διάγραμμα: λίστα βημάτων, το ενεργό ανοιχτό με την εξήγηση, προηγούμενο/επόμενο. */
export function FlowGuide({ steps, active, onActive }: { steps: GuideStep[]; active: number | null; onActive: (i: number | null) => void }) {
  return (
    <aside className="rounded-2xl bg-white border border-eu-line p-4 grid gap-3 content-start min-w-0" data-help="pricing.guide" aria-label="Εξήγηση βήμα-βήμα">
      <div className="flex items-center justify-between gap-2">
        <h4 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-16)]">Πώς διαβάζεται</h4>
        {active != null && (
          <button onClick={() => onActive(null)} className="inline-flex items-center gap-1.5 rounded-full px-3 min-h-9 text-[length:var(--fs-13)] text-eu-blue font-bold hover:bg-eu-surface">
            <Maximize2 className="size-3.5" aria-hidden /> Όλο το διάγραμμα
          </button>
        )}
      </div>
      {active == null && (
        <button onClick={() => onActive(0)} className="min-h-11 rounded-full bg-eu-blue text-white font-extrabold px-5 inline-flex items-center justify-center gap-2 hover:bg-eu-blue-dark transition-colors">
          <Play className="size-4" aria-hidden /> Ξεκίνα την εξήγηση
        </button>
      )}
      <ol className="m-0 p-0 list-none grid gap-1">
        {steps.map((s, i) => {
          const on = i === active;
          return (
            <li key={i} className={`rounded-xl ${on ? "bg-eu-surface" : ""}`}>
              <button onClick={() => onActive(on ? null : i)} aria-expanded={on}
                className={`w-full text-left flex items-start gap-2.5 rounded-xl px-2 py-2 min-h-11 hover:bg-eu-surface transition-colors ${on ? "font-bold text-eu-navy" : "text-eu-ink"}`}>
                <span className={`shrink-0 grid place-items-center size-6 rounded-full text-[length:var(--fs-12)] font-bold tabular-nums ${on ? "bg-eu-navy text-white" : "bg-eu-chip text-eu-ink-3"}`}>{i + 1}</span>
                <span className="text-[length:var(--fs-14)] leading-snug pt-0.5">{s.title}</span>
              </button>
              {on && <div className="px-3 pb-3 pl-[2.6rem] text-[length:var(--fs-14)] leading-relaxed text-eu-ink-2">{s.body}</div>}
            </li>
          );
        })}
      </ol>
      {active != null && (
        <div className="flex items-center justify-between gap-2 pt-1 border-t border-eu-line">
          <button disabled={active === 0} onClick={() => onActive(active - 1)} className="inline-flex items-center gap-1 rounded-full px-3 min-h-11 text-[length:var(--fs-14)] font-bold text-eu-ink hover:bg-eu-surface disabled:opacity-40 disabled:cursor-not-allowed">
            <ChevronLeft className="size-4" aria-hidden /> Πίσω
          </button>
          <span className="text-eu-muted text-[length:var(--fs-12)] tabular-nums">Βήμα {active + 1} από {steps.length}</span>
          <button disabled={active === steps.length - 1} onClick={() => onActive(active + 1)} className="inline-flex items-center gap-1 rounded-full px-3 min-h-11 text-[length:var(--fs-14)] font-bold text-eu-blue hover:bg-eu-surface disabled:opacity-40 disabled:cursor-not-allowed">
            Επόμενο <ChevronRight className="size-4" aria-hidden />
          </button>
        </div>
      )}
    </aside>
  );
}
