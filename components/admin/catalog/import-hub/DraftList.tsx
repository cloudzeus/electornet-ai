"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, FileSpreadsheet, Loader2, Trash2 } from "lucide-react";
import { ago, byFile, resumeStep, DRAFT_TTL_DAYS, type DraftListItem } from "@/lib/catalog/import-hub/draft-core";

const STEP = ["", "Αρχείο", "Στήλες", "Τιμή & κατηγορία"];
const btn = "inline-flex items-center justify-center gap-1.5 rounded-full px-4 min-h-11 md:min-h-9 font-bold text-[length:var(--fs-14)] transition-colors disabled:opacity-50";

/** «Σε εξέλιξη»: εισαγωγές που άρχισαν και δεν έφτασαν στη «Δημιουργία» — συνεχίζονται από οποιονδήποτε υπολογιστή. */
export function DraftList({ drafts, now }: { drafts: DraftListItem[]; /** ώρα του server: ίδιο «πριν …» σε server και browser (hydration) */ now: string }) {
  const router = useRouter();
  const [t, setT] = useState(() => Date.parse(now));
  useEffect(() => { setT(Date.now()); const i = setInterval(() => setT(Date.now()), 15_000); return () => clearInterval(i); }, []);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  if (!drafts.length) return null;
  // Σβήνει όλη την ομάδα: οι παλιότερες εκδόσεις του ίδιου αρχείου δεν έχουν νόημα χωρίς τη νεότερη.
  const remove = async (d: DraftListItem, older: DraftListItem[]) => {
    const n = older.length + 1;
    if (!confirm(n > 1
      ? `Να σβηστεί η δουλειά για «${d.fileName}» και οι ${older.length} παλιότερες εκδόσεις της; Οι επιλογές τους χάνονται (η αποθηκευμένη αντιστοίχιση στηλών μένει).`
      : `Να σβηστεί η δουλειά για «${d.fileName}»; Οι επιλογές της χάνονται (η αποθηκευμένη αντιστοίχιση στηλών μένει).`)) return;
    setBusy(d.id); setErr(null);
    const rs = await Promise.all([d, ...older].map((x) => fetch(`/api/admin/catalog/import-drafts/${x.id}`, { method: "DELETE" }).catch(() => null)));
    setBusy(null);
    if (rs.some((r) => !r?.ok)) { setErr("Η διαγραφή απέτυχε — δοκίμασε ξανά."); return; }
    router.refresh();
  };
  return (
    <section data-help="hub.drafts" aria-labelledby="drafts-h" className="rounded-xl border border-eu-line bg-white p-3 md:p-4 grid gap-2 min-w-0">
      <div className="grid gap-0.5">
        <h3 id="drafts-h" className="m-0 font-heading font-semibold text-eu-ink text-[length:var(--fs-17)]">Σε εξέλιξη</h3>
        <p className="m-0 text-eu-ink-3 text-[length:var(--fs-13)]">Η δουλειά σώζεται μόνη της σε κάθε αλλαγή, μαζί με το αρχείο. Συνεχίζεις από οποιονδήποτε υπολογιστή.</p>
      </div>
      {err && <p role="alert" className="m-0 text-eu-red text-[length:var(--fs-13)] font-bold">{err}</p>}
      <ul className="m-0 p-0 list-none grid">
        {byFile(drafts).map(({ head: d, older }) => {
          const p = d.progress, st = resumeStep(d.step), open = p ? Math.max(0, p.paths - p.decided - p.excluded) : 0;
          const pct = (n: number) => (p && p.paths ? `${(n / p.paths) * 100}%` : "0%");
          return (
            <li key={d.id} className="grid gap-3 py-3 border-t first:border-t-0 border-eu-line md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1.1fr)_auto] md:items-center">
              <div className="min-w-0">
                <p className="m-0 flex items-center gap-1.5 font-bold text-eu-ink text-[length:var(--fs-14)] [overflow-wrap:anywhere]"><FileSpreadsheet className="size-4 text-eu-blue shrink-0" aria-hidden />{d.fileName}</p>
                <p className="m-0 text-eu-ink-3 text-[length:var(--fs-13)]">{p ? `${p.rows.toLocaleString("el-GR")} είδη · ` : ""}ξεκίνησε {ago(d.createdAt, t)}{d.createdBy ? ` από ${d.createdBy}` : ""}</p>
              </div>
              <div className="min-w-0">
                <p className="m-0 flex flex-wrap gap-1.5 text-eu-ink text-[length:var(--fs-13)]">
                  <span className="inline-flex items-center rounded-full bg-eu-navy text-white px-2.5 py-0.5 font-bold">{st} · {STEP[st]}</span>
                  {d.appliedAt && <span className="inline-flex items-center rounded-full bg-eu-green/15 text-eu-green px-2.5 py-0.5 font-bold">Εκτελέστηκε ήδη · {ago(d.appliedAt, t)}</span>}
                  {older.length > 0 && <span className="inline-flex items-center rounded-full bg-eu-surface-3 text-eu-ink-2 px-2.5 py-0.5 font-bold">{older.length + 1} εκδόσεις · κρατάμε τη νεότερη</span>}
                </p>
                <p className="m-0 mt-1 text-eu-ink-3 text-[length:var(--fs-13)]">{d.appliedAt ? "Εισαγωγή για το ίδιο αρχείο πέρασε στη «Δημιουργία» — αν τελείωσες, πάτα «Διαγραφή». " : ""}{older.length > 0 ? `Το ίδιο αρχείο ανέβηκε ${older.length + 1} φορές (τελευταία ${ago(d.updatedAt, t)}) — η «Συνέχεια» ανοίγει τη νεότερη, η «Διαγραφή» σβήνει όλες. ` : ""}Τελευταία αλλαγή {ago(d.updatedAt, t)}{d.updatedBy ? ` · ${d.updatedBy}` : ""}</p>
              </div>
              <div className="min-w-0">
                {p && p.paths ? <>
                  <p className="m-0 text-eu-ink-3 text-[length:var(--fs-13)]">Διαδρομές με απόφαση <b className="text-eu-ink tabular-nums">{p.decided + p.excluded} / {p.paths}</b></p>
                  <div aria-hidden className="mt-1 flex h-2 rounded-full bg-eu-surface overflow-hidden"><i className="block bg-eu-green" style={{ width: pct(p.decided) }} /><i className="block bg-eu-ink-3/40" style={{ width: pct(p.excluded) }} /></div>
                  <p className="m-0 mt-1 text-eu-ink-3 text-[length:var(--fs-13)] tabular-nums">{p.decided} κατηγορία · {p.excluded} εξαιρ{p.excluded === 1 ? "είται" : "ούνται"} · {open ? <span className="text-eu-ink font-bold">{open} ανοιχτ{open === 1 ? "ή" : "ές"}</span> : "καμία ανοιχτή"}</p>
                </> : <p className="m-0 text-eu-ink-3 text-[length:var(--fs-13)]">Χωρίς διαδρομές κατηγορίας</p>}
              </div>
              <div className="flex flex-wrap gap-2">
                <Link href={`/admin/catalog/templates/import?draft=${d.id}`} className={`${btn} bg-eu-navy text-white hover:bg-eu-blue`}>Συνέχεια <ArrowRight className="size-4" aria-hidden /></Link>
                <button type="button" disabled={busy === d.id} onClick={() => void remove(d, older)} aria-label={`Διαγραφή της δουλειάς για ${d.fileName}`} className={`${btn} border-2 border-eu-line text-eu-ink-2 hover:border-eu-red hover:text-eu-red`}>
                  {busy === d.id ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Trash2 className="size-4" aria-hidden />} Διαγραφή
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      <p className="m-0 text-eu-ink-3 text-[length:var(--fs-13)]">Δουλειά χωρίς αλλαγή για {DRAFT_TTL_DAYS} μέρες σβήνεται μόνη της. Μόλις περάσεις στη «Δημιουργία», φεύγει από εδώ και μένει στις «Πρόσφατες εισαγωγές».</p>
    </section>
  );
}
