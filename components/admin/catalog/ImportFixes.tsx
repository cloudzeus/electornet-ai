"use client";
import { useState, type ReactNode } from "react";
import { CircleAlert, CircleCheck, Eye, Loader2, PencilLine, RotateCcw, Wand2 } from "lucide-react";
import { rowFix, stopsOf, type Stop } from "@/lib/suppliers/file-detail-core";
import { FIX_KEYS, type FixKey } from "@/lib/catalog/foreign-import/core";
import type { ForeignPlanRow } from "@/lib/catalog/foreign-import/plan-core";
import { CategoryTreePicker } from "@/components/data-import/CategoryTreePicker";
import type { Choice } from "@/components/data-import/ChoiceSelect";
import { LABELS_EL } from "@/components/data-import/labels.el";
import { focusRing } from "@/components/synergaton/ui";

/**
 * Λύση επί τόπου στην προεπισκόπηση της εισαγωγής: ό,τι σταματά γραμμές λύνεται εδώ, χωρίς διόρθωση του αρχείου και νέο
 * ανέβασμα. `ImportStops` = οι αιτίες με τη λύση της καθεμιάς, πάνω από τον πίνακα· `RowFix` = η λύση μέσα σε μία γραμμή.
 * Καμία ενέργεια εδώ δεν εκτελεί εισαγωγή: αλλάζει μόνο το σχέδιο, που ξαναϋπολογίζεται.
 */
const b = `inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-[10px] border px-4 font-semibold text-[length:var(--fs-14)] transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50 ${focusRing}`;
const solid = `${b} border-eu-navy bg-eu-navy text-white enabled:hover:bg-eu-blue`;
const line = `${b} border-eu-line bg-white text-eu-navy enabled:hover:bg-eu-chip`;
const many = (n: number, one: string, more: string) => (n === 1 ? one : more);
const PICK = { ...LABELS_EL, tree: { ...LABELS_EL.tree, open: "Διάλεξε κατηγορία" } };
const Spin = ({ on, children }: { on: boolean; children: ReactNode }) => (on ? <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden /> : <>{children}</>);

/** τι θα γίνει με ένα κλικ, ανά αιτία */
const SAY: Record<string, (n: number) => string> = {
  titles: () => "Δεν χάνεται κανένα προϊόν.",
  dup: () => "Η πρώτη γραμμή κάθε είδους περνά· σήμερα δεν περνά καμία.",
  cat: (n) => (n === 1 ? "Υπάρχει στο SoftOne χωρίς κατηγορία site. Διάλεξέ τη και προχωρά." : `Υπάρχουν στο SoftOne χωρίς κατηγορία site. Η κατηγορία που διαλέγεις μπαίνει και στα ${n}· για άλλη σε ένα είδος, άνοιξε τη γραμμή του.`),
};
const REST = "Άνοιξε τη γραμμή και διόρθωσε τον κωδικό της εδώ, ή άφησέ τη έξω: όλες οι άλλες προχωρούν.";

export function ImportStops({ rows, ignored, busy, locked, catChoices, onOut, onBack, onCategory, onShow }: {
  rows: ForeignPlanRow[]; /** γραμμές που έχει αφήσει έξω ο χρήστης */ ignored: number; /** κλειδί της ενέργειας που τρέχει */ busy: string | null;
  /** γιατί δεν αλλάζουν πια οι γραμμές (π.χ. τρέχει ή έγινε εκτέλεση) */ locked?: string; catChoices: Choice[];
  onOut: (key: string, rows: number[]) => void; onBack: () => void; onCategory: (key: string, rows: number[], id: string) => void; /** δείξε μόνο όσες θέλουν διόρθωση */ onShow: () => void;
}) {
  const stops = stopsOf(rows), bad = rows.filter((r) => r.problem).length;
  if (!bad && !ignored) return null;
  const pre = stops.filter((s) => s.pre && s.ignore), off = !!busy || !!locked;
  const action = (s: Stop) => {
    if (s.id === "titles") return <button type="button" className={solid} disabled={off} title={locked} onClick={() => onOut(s.id, s.rows)}><Spin on={busy === s.id}><Wand2 className="size-4" aria-hidden /></Spin>{many(s.n, "Άφησέ τη έξω", "Άφησέ τες έξω")}</button>;
    if (s.id === "dup") return <button type="button" className={solid} disabled={off} title={locked} onClick={() => onOut(s.id, s.rows)}><Spin on={busy === s.id}><Wand2 className="size-4" aria-hidden /></Spin>Κράτα την πρώτη</button>;
    if (s.id === "cat") return <CategoryTreePicker choices={catChoices} disabled={!!busy} labels={PICK} onPick={(id) => onCategory(s.id, s.rows, id)} />;
    return (
      <>
        <button type="button" className={line} onClick={onShow}><Eye className="size-4" aria-hidden />{many(s.n, "Δες τη γραμμή", "Δες τις γραμμές")}</button>
        <button type="button" className={line} disabled={off} title={locked} onClick={() => onOut(s.id, s.rows)}><Spin on={busy === s.id}>{null}</Spin>{many(s.n, "Άφησέ τη έξω", "Άφησέ τες έξω")}</button>
      </>
    );
  };
  return (
    <section data-help="foreign.stops" aria-labelledby="f-stops" className="grid min-w-0 gap-1 rounded-lg border border-eu-line bg-white px-3 py-2">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
        <h4 id="f-stops" className="m-0 flex min-w-0 items-start gap-2 font-semibold text-eu-ink text-[length:var(--fs-14)]">
          {bad ? <CircleAlert className="mt-0.5 size-4 shrink-0 text-eu-red" aria-hidden /> : <CircleCheck className="mt-0.5 size-4 shrink-0 text-eu-green" aria-hidden />}
          <span className="min-w-0">{bad ? `${bad} ${many(bad, "γραμμή δεν περνά ακόμη. Λύνεται", "γραμμές δεν περνούν ακόμη. Λύνονται")} εδώ, χωρίς να ξανανεβάσεις το αρχείο.` : "Καμία γραμμή δεν σταματά πια."}</span>
        </h4>
        {pre.length > 1 && <button type="button" className={solid} disabled={off} title={locked} onClick={() => onOut("all", pre.flatMap((s) => s.rows))}><Spin on={busy === "all"}><Wand2 className="size-4" aria-hidden /></Spin>Εφάρμοσε τις {pre.length} προτάσεις</button>}
      </div>
      <ul className="m-0 grid list-none p-0 empty:hidden">
        {stops.map((s) => (
          <li key={s.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 border-t border-eu-line py-1.5 @max-2xl:grid-cols-1">
            <span className="grid min-w-0 leading-snug">
              <span className="font-semibold text-eu-ink text-[length:var(--fs-13)] [overflow-wrap:anywhere]">{s.title}{s.samples.length > 0 && <span className="font-normal text-eu-ink-3" title={s.samples.join(", ")}> · {s.samples.join(", ")}{s.n > s.samples.length ? "…" : ""}</span>}</span>
              <span className="text-eu-ink-2 text-[length:var(--fs-12)]">{SAY[s.id]?.(s.n) ?? REST}</span>
            </span>
            <span className="flex flex-wrap items-center gap-2">{action(s)}</span>
          </li>
        ))}
      </ul>
      {ignored > 0 && (
        <p className="m-0 flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-eu-line pt-1.5 text-eu-ink-2 text-[length:var(--fs-12)]">
          <span>Έμειναν έξω με επιλογή σου: <b className="font-semibold text-eu-ink">{ignored} {many(ignored, "γραμμή", "γραμμές")}</b>. Δεν γράφονται πουθενά.</span>
          <button type="button" disabled={off} title={locked} onClick={onBack} className={`inline-flex min-h-8 items-center gap-1 rounded-md px-1 font-semibold text-eu-blue underline-offset-2 enabled:hover:underline disabled:opacity-50 ${focusRing}`}><Spin on={busy === "back"}><RotateCcw className="size-3.5" aria-hidden /></Spin>{many(ignored, "Βάλ' τη πίσω", "Βάλ' τες πίσω")}</button>
        </p>
      )}
    </section>
  );
}

const KEY_LABEL: Record<FixKey, string> = { code: "Κωδικός είδους", barcode: "Barcode (EAN)", factoryCode: "Κωδικός κατασκευαστή", mtrl: "MTRL (αριθμός είδους στο SoftOne)" };
const ORDER: FixKey[] = ["code", "barcode", "factoryCode", "mtrl"];

/** Η λύση μέσα σε ΜΙΑ γραμμή με πρόβλημα: ό,τι ταιριάζει στην αιτία της, διόρθωση των κωδικών της, ή «άφησέ τη έξω». */
export function RowFix({ row, busy, locked, catChoices, onOut, onCategory, onKeys }: {
  row: ForeignPlanRow; busy: string | null; locked?: string; catChoices: Choice[];
  onOut: (rows: number[]) => void; onCategory: (id: string) => void; onKeys: (keys: Partial<Record<FixKey, string>>) => void;
}) {
  const fix = rowFix(row.problem ?? ""), others = fix.group?.filter((n) => n !== row.rowNo) ?? [];
  const [edit, setEdit] = useState(false);
  const [keys, setKeys] = useState<Record<FixKey, string>>(() => Object.fromEntries(FIX_KEYS.map((k) => [k, row.keys?.[k] ?? ""])) as Record<FixKey, string>);
  const changed = FIX_KEYS.some((k) => keys[k].trim() !== (row.keys?.[k] ?? ""));
  const off = !!busy || !!locked, id = `fix-${row.rowNo}`;
  return (
    <fieldset data-help="foreign.row-fix" className="m-0 grid min-w-0 gap-2 rounded-[10px] border border-eu-line bg-white p-3">
      <legend className="px-1 font-semibold text-eu-ink text-[length:var(--fs-15)]">Λύσε το εδώ</legend>
      <div className="flex flex-wrap items-center gap-2">
        {fix.category && <CategoryTreePicker choices={catChoices} disabled={!!busy} labels={PICK} onPick={onCategory} />}
        {others.length > 0 && <button type="button" className={solid} disabled={off} title={locked} onClick={() => onOut(others)}>Κράτα αυτή · {others.length === 1 ? `η γραμμή ${others[0]} μένει έξω` : `οι γραμμές ${others.join(", ")} μένουν έξω`}</button>}
        {fix.noMtrl && <button type="button" className={solid} onClick={() => onKeys({ mtrl: "" })} disabled={!!busy}>Αγνόησε το MTRL {row.keys?.mtrl ?? ""}</button>}
        <button type="button" className={line} aria-expanded={edit} aria-controls={id} onClick={() => setEdit((v) => !v)}><PencilLine className="size-4" aria-hidden />Διόρθωσε τους κωδικούς</button>
        <button type="button" className={line} disabled={off} title={locked} onClick={() => onOut([row.rowNo])}>Άφησέ τη έξω</button>
      </div>
      {fix.noMtrl && <p className="m-0 text-eu-ink-2 text-[length:var(--fs-13)]">Χωρίς το MTRL, το είδος ψάχνεται με τον κωδικό ή το barcode του· αν δεν βρεθεί, γίνεται νέο.</p>}
      {edit && (
        <form id={id} className="grid gap-2 border-t border-eu-line pt-2" onSubmit={(e) => { e.preventDefault(); if (changed && !busy) onKeys(Object.fromEntries(FIX_KEYS.map((k) => [k, keys[k].trim()]))); }}>
          <div className="grid grid-cols-4 gap-2 @max-3xl:grid-cols-2">
            {ORDER.map((k) => (
              <label key={k} className="grid min-w-0 gap-0.5 text-eu-ink-2 text-[length:var(--fs-12)]">
                {KEY_LABEL[k]}
                <input value={keys[k]} onChange={(e) => setKeys((m) => ({ ...m, [k]: e.target.value }))} maxLength={120} inputMode={k === "mtrl" || k === "barcode" ? "numeric" : undefined} autoComplete="off" spellCheck={false}
                  className={`min-h-11 w-full min-w-0 rounded-lg border border-eu-line bg-white px-3 text-eu-ink text-[length:var(--fs-14)] ${focusRing}`} />
              </label>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <button type="submit" className={solid} disabled={!changed || !!busy}><Spin on={busy === `keys:${row.rowNo}`}>{null}</Spin>Αποθήκευση και νέος έλεγχος</button>
            <span className="text-eu-ink-3 text-[length:var(--fs-12)]">Κενό πεδίο = δεν λαμβάνεται υπόψη. Αλλάζει μόνο αυτή η γραμμή της εισαγωγής, όχι το αρχείο σου.</span>
          </div>
        </form>
      )}
    </fieldset>
  );
}
