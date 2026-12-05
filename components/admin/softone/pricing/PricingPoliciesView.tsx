import Link from "next/link";
import { AlertTriangle, ArrowRight, BadgePercent, Calculator, CheckCircle2, FileText, ListOrdered, RefreshCw, ShieldHalf, UserRound, XCircle } from "lucide-react";
import { loadPricing, presets, ruleViews, simulate, type Names, type Simulation } from "@/lib/softone/pricing-policy";
import { FIELD_COL, fmtField, lineNet } from "@/lib/softone/pricing-policy-core";
import { PolicyExplorer } from "./PolicyExplorer";


const eur = (n: number) => `${n.toLocaleString("el-GR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
const n0 = (n: number) => n.toLocaleString("el-GR");

/**
 * Τιμολογιακές πολιτικές (Συμφωνίες) του SoftOne, μόνο Super Admin: πώς δουλεύουν, ποιοι πελάτες τις έχουν, η κάθε
 * συμφωνία ως διάγραμμα κανόνων με πραγματικά παραδείγματα και 3Δ χάρτη, και δοκιμή «πελάτης + είδη» που δείχνει ποιος
 * κανόνας κερδίζει δίπλα στον υπολογισμό του ίδιου του SoftOne (`calculate`, χωρίς αποθήκευση). Μόνο αναγνώσεις.
 */
export async function PricingPoliciesView({ sp }: { sp: { c?: string; i?: string; refresh?: string } }) {
  const custCode = (sp.c ?? "").trim().slice(0, 40), itemCodes = [...new Set((sp.i ?? "").split(/[\s,;]+/).map((x) => x.trim()).filter(Boolean))].slice(0, 6);

  let data;
  try { data = await loadPricing(sp.refresh === "1"); }
  catch (e) {
    return (
      <div className="grid gap-4">
        <Header at={null} />
        <div className="rounded-2xl border border-eu-red/40 bg-eu-red/5 p-5 text-eu-ink text-[length:var(--fs-15)] inline-flex gap-2"><AlertTriangle className="size-5 text-eu-red shrink-0" aria-hidden /> Δεν διαβάστηκαν οι πολιτικές από το SoftOne: {(e as Error).message}. Δοκίμασε ξανά σε λίγο ή δες την Καταγραφή κλήσεων.</div>
      </div>
    );
  }
  const [views, examples, sim] = await Promise.all([
    Promise.resolve(ruleViews(data)),
    presets(data).catch(() => []),
    custCode ? simulate(data, custCode, itemCodes).catch((e: Error) => ({ customer: null, lines: [], erpError: e.message, notFound: [] }) as Simulation) : Promise.resolve(null),
  ]);

  // ονόματα μόνο όσων χρειάζεται η σελίδα (όχι όλα τα είδη)
  const need: Record<number, Set<number>> = {};
  const want = (dim: number, v: number) => { if (v > 0) (need[dim] ??= new Set()).add(v); };
  for (const v of views) {
    v.examples.forEach((ex) => v.rule.dims.forEach((d, i) => want(d.id, ex.dims[i])));
    if (v.grid) { v.grid.xs.forEach((x) => want(v.rule.dims[0].id, x)); v.grid.ys.forEach((y) => want(v.rule.dims[1].id, y)); }
    const r = v.ring;
    if (r) for (const s of r.slices) { if (r.sliceDim) want(r.sliceDim, s.id); for (const g of s.groups) { want(r.groupDim, g.id); g.leaves.forEach((l) => want(r.leafDim, l.id)); } }
  }
  sim?.lines.forEach((l) => Object.entries(l.ctx).forEach(([d, v]) => v && want(Number(d), v)));
  const names: Names = Object.fromEntries(Object.entries(need).map(([d, set]) => [d, Object.fromEntries([...set].map((v) => [v, data.names[Number(d)]?.[v] ?? `#${v}`]))]));

  const usageByPolicy: Record<number, number> = {};
  for (const u of data.usage) usageByPolicy[u.policy] = (usageByPolicy[u.policy] ?? 0) + u.customers;
  const supplierPolicies = data.policies.filter((p) => p.sodtype === 12).map((p) => p.id);
  const custUsage = data.usage.filter((u) => !supplierPolicies.includes(u.policy) || u.policy === 0).sort((a, b) => b.customers - a.customers);
  const maxUse = Math.max(...custUsage.map((u) => u.customers), 1);
  const noPolicy = custUsage.filter((u) => !u.policy).reduce((s, u) => s + u.customers, 0);
  const noCat = custUsage.filter((u) => u.policy && !u.prccat).reduce((s, u) => s + u.customers, 0);

  return (
    <div className="grid gap-6 min-w-0">
      <Header at={data.at} />

      {/* Πώς δουλεύει */}
      <section className="grid gap-3" data-help="pricing.how">
        <h3 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-20)]">Πώς δουλεύει</h3>
        <ol className="m-0 p-0 list-none grid grid-cols-1 @3xl:grid-cols-2 @6xl:grid-cols-4 gap-3">
          {[
            { Icon: UserRound, t: "Ο πελάτης", d: "Η καρτέλα του έχει μια Συμφωνία, μια Τιμολογιακή κατηγορία (Αθήνα, Περιφέρεια, E-shop Αθήνα, E-shop Περιφέρεια) και μια Εμπορική κατηγορία. Από αυτά εξαρτάται τι θα πάρει." },
            { Icon: FileText, t: "Η συμφωνία", d: "Είναι σειρές κανόνων. Κάθε σειρά συμπληρώνει κάτι στη γραμμή του παραστατικού: την τιμή, την έκπτωση % ή την έκπτωση σε €. Οι σειρές εφαρμόζονται όλες και προστίθενται." },
            { Icon: ListOrdered, t: "Ο κανόνας", d: "Μέσα σε μια σειρά οι κανόνες δοκιμάζονται με τη σειρά, από τον πιο ειδικό (το συγκεκριμένο είδος) στον πιο γενικό (προμηθευτής + BU). Ο πρώτος που βρίσκει εγγραφή κερδίζει και η σειρά σταματά." },
            { Icon: Calculator, t: "Το αποτέλεσμα", d: "Οι εκπτώσεις % εφαρμόζονται διαδοχικά: η 2η στο ποσό που μένει μετά την 1η. Αν καμία σειρά τιμής δεν βρει εγγραφή, μένει η τιμή της καρτέλας του είδους." },
          ].map(({ Icon, t, d }, i) => (
            <li key={t} className="rounded-2xl bg-white border border-eu-line p-4 grid gap-2 content-start">
              <div className="inline-flex items-center gap-2"><span className="size-8 rounded-lg bg-eu-chip text-eu-blue inline-flex items-center justify-center"><Icon className="size-4" aria-hidden /></span><span className="text-eu-muted text-[length:var(--fs-13)] tabular-nums">{i + 1}</span><b className="text-eu-ink text-[length:var(--fs-16)]">{t}</b></div>
              <p className="m-0 text-eu-ink-3 text-[length:var(--fs-14)] leading-relaxed">{d}</p>
            </li>
          ))}
        </ol>
        <WorkedExample />
      </section>

      {/* Ποιοι πελάτες */}
      <section className="grid gap-3" data-help="pricing.usage">
        <h3 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-20)]">Ποιοι πελάτες έχουν συμφωνία</h3>
        <div className="rounded-2xl bg-white border border-eu-line p-5 grid gap-3">
          <ul className="m-0 p-0 list-none grid gap-2" aria-label="Ενεργοί πελάτες ανά συμφωνία και τιμολογιακή κατηγορία">
            {custUsage.map((u) => {
              const pol = data.policies.find((p) => p.id === u.policy && p.sodtype === 13);
              const cat = u.prccat ? data.names[26]?.[u.prccat] ?? `Κατηγορία ${u.prccat}` : null;
              const tone = !u.policy || !u.prccat ? "bg-eu-muted-3" : "bg-eu-blue";
              return (
                <li key={`${u.policy}:${u.prccat}`} className="grid grid-cols-[minmax(0,15rem)_1fr_auto] items-center gap-3 text-[length:var(--fs-14)]">
                  <span className="truncate" title={`${pol?.name ?? "Χωρίς συμφωνία"} · ${cat ?? "χωρίς τιμολογιακή κατηγορία"}`}>
                    <b className="text-eu-ink">{cat ?? "Χωρίς τιμολ. κατηγορία"}</b> <span className="text-eu-muted">· {pol ? `συμφωνία ${pol.id}` : "χωρίς συμφωνία"}</span>
                  </span>
                  <span className="h-3 rounded-full bg-eu-chip overflow-hidden"><span className={`block h-full rounded-full ${tone}`} style={{ width: `${(u.customers / maxUse) * 100}%` }} /></span>
                  <span className="tabular-nums text-eu-ink font-bold w-24 text-right">{n0(u.customers)}{u.branches ? <span className="text-eu-muted font-normal"> +{n0(u.branches)} υποκ.</span> : null}</span>
                </li>
              );
            })}
          </ul>
          <p className="m-0 text-eu-ink-3 text-[length:var(--fs-13)] leading-relaxed">
            Μόνο οι πελάτες με <b>τιμολογιακή κατηγορία</b> παίρνουν τις εκπτώσεις της συμφωνίας 4000, γιατί σχεδόν όλοι οι κανόνες της ξεκινούν από αυτήν.
            {noCat ? ` ${n0(noCat)} πελάτες έχουν συμφωνία αλλά όχι κατηγορία, μεταξύ τους και ο πελάτης λιανικής του eshop (ES01): σε αυτούς δεν εφαρμόζεται καμία έκπτωση.` : ""}
            {noPolicy ? ` ${n0(noPolicy)} πελάτες δεν έχουν καθόλου συμφωνία και παίρνουν την τιμή της καρτέλας.` : ""}
          </p>
        </div>
      </section>

      {/* Δοκιμή */}
      <section className="grid gap-3" data-help="pricing.simulate">
        <h3 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-20)]">Δοκιμή: τι θα πάρει ένας πελάτης</h3>
        <form method="get" className="rounded-2xl bg-white border border-eu-line p-5 grid gap-3">
          <div className="grid grid-cols-1 @3xl:grid-cols-[14rem_1fr_auto] gap-3 items-end">
            <label className="grid gap-1 text-[length:var(--fs-13)] font-bold text-eu-ink">Κωδικός πελάτη SoftOne
              <input name="c" defaultValue={custCode} placeholder="π.χ. Μ0006" className="min-h-11 rounded-lg border border-eu-line px-3 font-normal text-[length:var(--fs-15)]" required />
            </label>
            <label className="grid gap-1 text-[length:var(--fs-13)] font-bold text-eu-ink">Κωδικοί ειδών (έως 6, με κόμμα)
              <input name="i" defaultValue={itemCodes.join(", ")} placeholder="π.χ. D1420DF, MG23F301TAS/GC" className="min-h-11 rounded-lg border border-eu-line px-3 font-normal text-[length:var(--fs-15)]" />
            </label>
            <button className="min-h-11 rounded-full bg-eu-blue text-white font-extrabold px-5 inline-flex items-center gap-2 hover:bg-eu-blue-dark transition-colors"><Calculator className="size-4" aria-hidden /> Υπολογισμός</button>
          </div>
          {examples.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-[length:var(--fs-13)]">
              <span className="text-eu-ink-3">Έτοιμα παραδείγματα:</span>
              {examples.map((e) => (
                <Link key={e.customer} href={`?c=${encodeURIComponent(e.customer)}&i=${encodeURIComponent(e.items.join(","))}`} className="rounded-full border border-eu-line px-3 min-h-9 inline-flex items-center hover:border-eu-blue text-eu-ink">{e.label}</Link>
              ))}
            </div>
          )}
          <p className="m-0 text-eu-muted text-[length:var(--fs-12)]">Για κάθε είδος δείχνουμε ποιος κανόνας κερδίζει, δίπλα στον υπολογισμό του ίδιου του SoftOne. Το SoftOne υπολογίζει μια προσφορά (σειρά 7010, αποθήκη Κεντρικός) χωρίς να την αποθηκεύσει.</p>
        </form>
        {sim && <SimResult sim={sim} policyName={data.policies.find((p) => p.id === sim.customer?.policy && p.sodtype === 13)?.name ?? null} catName={sim.customer?.prccat ? data.names[26]?.[sim.customer.prccat] ?? null : null} businessName={sim.customer?.business ? data.names[23]?.[sim.customer.business] ?? null : null} />}
      </section>

      {/* Διάγραμμα */}
      <section className="grid gap-3">
        <h3 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-20)]">Οι συμφωνίες ως διάγραμμα</h3>
        <PolicyExplorer policies={data.policies} views={views} names={names} usage={usageByPolicy} sim={sim} />
      </section>
    </div>
  );
}

function Header({ at }: { at: string | null }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <div className="font-extrabold text-eu-blue text-[length:var(--fs-13)] tracking-wide uppercase inline-flex items-center gap-1.5"><ShieldHalf className="size-3.5" aria-hidden /> Μόνο Super Admin · SoftOne ERP</div>
        <h2 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-28)]">Τιμολογιακές πολιτικές</h2>
        <p className="m-0 mt-1 text-eu-ink-3 text-[length:var(--fs-15)] max-w-[80ch]">Οι «Συμφωνίες» του SoftOne αποφασίζουν την τιμή και τις εκπτώσεις κάθε γραμμής σε παραστατικό πώλησης. Εδώ φαίνεται πώς είναι στημένες, ποιους πελάτες αφορούν και τι θα πάρει ένας πελάτης σε ένα είδος. Μόνο ανάγνωση από το SoftOne, τίποτα δεν αλλάζει.</p>
      </div>
      <div className="grid justify-items-end gap-1">
        <Link href="?refresh=1" data-help="pricing.refresh" className="inline-flex items-center gap-1.5 rounded-full border-2 border-eu-navy text-eu-navy font-extrabold text-[length:var(--fs-14)] px-4 min-h-11 hover:bg-eu-chip"><RefreshCw className="size-4" aria-hidden /> Ανανέωση από SoftOne</Link>
        {at && <span className="text-eu-muted text-[length:var(--fs-12)]">Διαβάστηκαν {new Date(at).toLocaleString("el-GR", { timeZone: "Europe/Athens", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })} · κρατιούνται 6 ώρες</span>}
      </div>
    </div>
  );
}

/** Το παράδειγμα που επαληθεύτηκε με calculate (4/12/2026): ειδική έκπτωση είδους 12,45 % + 12 % διαδοχικά. */
function WorkedExample() {
  const price = 558.87, r = lineNet(price, { d1: 12.45, d2: 12 });
  return (
    <div className="rounded-2xl bg-white border border-eu-line p-5 grid gap-3">
      <div className="inline-flex items-center gap-2 font-bold text-eu-navy text-[length:var(--fs-15)]"><BadgePercent className="size-4" aria-hidden /> Παράδειγμα: πελάτης κατηγορίας «Περιφέρεια» αγοράζει ψυγείο LG</div>
      <ol className="m-0 pl-5 grid gap-1.5 text-[length:var(--fs-14)] text-eu-ink leading-relaxed">
        <li>Σειρά τιμής: κανένας κανόνας ειδικής τιμής δεν έχει το είδος, άρα μένει η τιμή καρτέλας <b className="tabular-nums">{eur(price)}</b>.</li>
        <li>Σειρά έκπτωσης: ο κανόνας 4030 (ανά πελάτη) δεν βρίσκει τίποτα. Ο <b>4020</b> (τιμολογιακή κατηγορία + προμηθευτής + είδος) βρίσκει <b>12,45 % + 12 %</b> και κερδίζει. Ο γενικός 4000 (LG λευκά 12,45 %) δεν εξετάζεται καν.</li>
        <li>Διαδοχικά: 12,45 % του {eur(price)} = <b className="tabular-nums">{eur(r.a1)}</b>, μετά 12 % του {eur(price - r.a1)} = <b className="tabular-nums">{eur(r.a2)}</b>.</li>
        <li>Καθαρή αξία γραμμής <b className="tabular-nums text-eu-green">{eur(r.net)}</b>, ακριβώς όσο βγάζει και το SoftOne.</li>
      </ol>
    </div>
  );
}

function SimResult({ sim, policyName, catName, businessName }: { sim: Simulation; policyName: string | null; catName: string | null; businessName: string | null }) {
  const c = sim.customer;
  return (
    <div className="rounded-2xl bg-white border border-eu-line p-5 grid gap-4 min-w-0" aria-live="polite">
      {sim.notFound.length > 0 && <p className="m-0 text-eu-amber font-bold text-[length:var(--fs-14)] inline-flex items-center gap-1.5"><AlertTriangle className="size-4" aria-hidden /> Δεν βρέθηκαν: {sim.notFound.join(", ")}</p>}
      {c && (
        <div className="flex flex-wrap gap-x-6 gap-y-1 text-[length:var(--fs-14)]">
          <span><span className="text-eu-muted">Πελάτης</span> <b>{c.name}</b> <span className="text-eu-muted">({c.code})</span></span>
          <span><span className="text-eu-muted">Συμφωνία</span> <b>{c.policy ? `${c.policy} · ${policyName ?? ""}` : "καμία"}</b></span>
          <span className={c.prccat ? "" : "text-eu-amber"}><span className="text-eu-muted">Τιμολ. κατηγορία</span> <b>{catName ?? "καμία"}</b></span>
          <span><span className="text-eu-muted">Εμπ. κατηγορία</span> <b>{businessName ?? "καμία"}</b></span>
        </div>
      )}
      {c && !c.prccat && c.policy && <p className="m-0 text-eu-ink-3 text-[length:var(--fs-13)]">Ο πελάτης δεν έχει τιμολογιακή κατηγορία, άρα οι κανόνες που ξεκινούν από αυτήν (4020, 4000, 4040, 301) δεν μπορούν να του δώσουν τίποτα.</p>}
      {sim.erpError && <p className="m-0 text-eu-red text-[length:var(--fs-14)]">Ο υπολογισμός στο SoftOne απέτυχε: {sim.erpError}</p>}
      {sim.lines.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-[length:var(--fs-14)] tabular-nums">
            <thead className="text-eu-muted text-[length:var(--fs-12)]">
              <tr><th className="text-left p-2 border-b border-eu-line">Είδος</th><th className="text-left p-2 border-b border-eu-line">Κανόνες που κερδίζουν</th><th className="text-right p-2 border-b border-eu-line">SoftOne: τιμή</th><th className="text-right p-2 border-b border-eu-line">Εκπτώσεις</th><th className="text-right p-2 border-b border-eu-line">Καθαρή αξία</th><th className="text-center p-2 border-b border-eu-line">Συμφωνεί</th></tr>
            </thead>
            <tbody>
              {sim.lines.map((l) => {
                const wins = l.trace.filter((t) => t.winner);
                // πρόβλεψη: τα πεδία των κανόνων που κέρδισαν πρέπει να είναι αυτά που έβαλε το SoftOne
                const checks = wins.flatMap((t) => t.result.map((r) => ({ col: FIELD_COL[r.field.id]?.col, v: r.value, doc: FIELD_COL[r.field.id]?.doc }))).filter((x) => x.col && !x.doc && x.v); // 0 = «δεν δίνει»· το SoftOne γράφει την αξιακή έκπτωση και ως % στο DISC3PRC
                const e = l.erp, ok = e ? checks.every((x) => Math.abs(Number(e[x.col!] ?? 0) - x.v) < 0.011) && (checks.some((x) => x.col === "DISC1PRC") || !Number(e.DISC1PRC)) : null;
                const disc = e ? [["DISC1PRC", "%"], ["DISC2PRC", "%"], ["DISC3PRC", "%"]].filter(([k]) => Number(e[k])).map(([k]) => `${Number(e[k]).toLocaleString("el-GR", { maximumFractionDigits: 2 })} %`).concat(Number(e.DISC3VAL) && !Number(e.DISC3PRC) ? [eur(Number(e.DISC3VAL))] : []) : [];
                return (
                  <tr key={l.mtrl} className="align-top">
                    <td className="p-2 border-b border-eu-line"><b>{l.code}</b><div className="text-eu-muted text-[length:var(--fs-12)] max-w-[22rem]">{l.name}</div></td>
                    <td className="p-2 border-b border-eu-line">{wins.length ? wins.map((t) => (
                      <div key={t.line} className="inline-flex items-center gap-1 mr-2"><ArrowRight className="size-3.5 text-eu-green" aria-hidden /> {t.winner!.split(":")[1]}: {t.result.filter((r) => r.value).map((r) => fmtField(r.field.id, r.value)).join(" + ") || "0"}</div>
                    )) : <span className="text-eu-muted">Κανένας · τιμή καρτέλας χωρίς έκπτωση</span>}</td>
                    <td className="p-2 border-b border-eu-line text-right">{e ? eur(Number(e.PRICE)) : "—"}</td>
                    <td className="p-2 border-b border-eu-line text-right">{disc.length ? disc.join(" + ") : "—"}</td>
                    <td className="p-2 border-b border-eu-line text-right font-bold">{e ? eur(Number(e.LINEVAL)) : "—"}</td>
                    <td className="p-2 border-b border-eu-line text-center">{ok == null ? "—" : ok ? <CheckCircle2 className="size-5 text-eu-green inline" aria-label="Η πρόβλεψη συμφωνεί με το SoftOne" /> : <XCircle className="size-5 text-eu-red inline" aria-label="Η πρόβλεψη διαφέρει από το SoftOne" />}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="m-0 mt-2 text-eu-muted text-[length:var(--fs-12)]">Τιμή 0 σημαίνει ότι το είδος δεν έχει τιμή χονδρικής στην καρτέλα· οι εκπτώσεις % φαίνονται κανονικά. Πάτησε τον κωδικό πάνω από το διάγραμμα για να δεις τη διαδρομή του.</p>
        </div>
      )}
    </div>
  );
}
