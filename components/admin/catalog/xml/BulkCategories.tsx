"use client";

import { useEffect, useState } from "react";
import { Check, Loader2, Sparkles, X } from "lucide-react";
import { PathCategoryMapper } from "@/components/data-import/PathCategoryMapper";
import { toPathItem } from "@/components/admin/catalog/import-hub/PathCategories";
import { categoryGroupsAction, categoryGroupsAiAction, fixCategoriesAction } from "@/app/admin/(shell)/catalog/templates/xml/actions";
import type { PathCategory } from "@/lib/catalog/foreign-import/server";

type Groups = { paths: PathCategory[]; memoryOn: boolean; noValue: number; items: number; options: { id: string; name: string }[] };

const btn = "inline-flex items-center justify-center gap-1.5 rounded-full px-4 min-h-11 md:min-h-9 font-bold text-[length:var(--fs-14)] transition-colors disabled:opacity-50 disabled:cursor-not-allowed";

/**
 * **Μαζική αντιστοίχιση κατηγοριών**: όλες οι κατηγορίες του προμηθευτή που μπλοκάρουν σε μία οθόνη, με τα τεκμήρια
 * κάθε υποψήφιας (μνήμη, ίδιο όνομα, παρόμοια είδη, κάλυψη χαρακτηριστικών, παρόμοια προηγούμενη απόφαση) — μία
 * απόφαση ανά κατηγορία αντί για μία ανά προϊόν. Το AI ρωτιέται μόνο με πάτημα, μία φορά ανά κατηγορία, και η
 * πρότασή του είναι προεπιλογή που ο χρήστης βλέπει και αλλάζει· τίποτα δεν εφαρμόζεται πριν το «Εφάρμοσε».
 */
export function BulkCategories({ feedId, onDone, onClose }: { feedId: string; onDone: (r: { values: number; queued: number }) => void; onClose: () => void }) {
  const [data, setData] = useState<Groups | null>(null);
  const [value, setValue] = useState<Record<string, string | null>>({});
  const [aiCount, setAiCount] = useState(0);
  const [wait, setWait] = useState<"load" | "ai" | "save" | null>("load");
  const [err, setErr] = useState<string | null>(null);

  const run = async <T,>(what: "ai" | "save", fn: () => Promise<T | { error: string }>): Promise<T | null> => {
    setWait(what); setErr(null);
    const r = await fn().catch(() => ({ error: "Η σύνδεση διακόπηκε — ξαναδοκίμασε." }));
    setWait(null);
    if (r && typeof r === "object" && "error" in r) { setErr((r as { error: string }).error); return null; }
    return r as T;
  };

  // Η κατάσταση αλλάζει μόνο στην απάντηση (όχι σύγχρονα μέσα στο effect): το «φορτώνει» είναι η αρχική τιμή του `wait`.
  useEffect(() => {
    let off = false;
    categoryGroupsAction(feedId)
      .then((r) => { if (off) return; setWait(null); if (r && "error" in r) setErr(r.error); else setData(r); })
      .catch(() => { if (!off) { setWait(null); setErr("Η σύνδεση διακόπηκε — κλείσε και ξαναδοκίμασε."); } });
    return () => { off = true; };
  }, [feedId]);

  // Στο καλώδιο ταξιδεύει η ΓΡΑΦΗ του προμηθευτή (ο χάρτης του feed έχει αυτήν για κλειδί)· η οθόνη δουλεύει ανά διαδρομή.
  const rawsOf = (key: string) => data?.paths.find((p) => p.key === key)?.raws ?? [];
  const keyOfRaw = (raw: string) => data?.paths.find((p) => p.raws.includes(raw))?.key ?? null;
  const decided = () => Object.fromEntries(Object.entries(value).flatMap(([k, id]) => rawsOf(k).map((raw) => [raw, id] as const)));
  const picks = () => Object.fromEntries(Object.entries(value).flatMap(([k, id]) => (id ? rawsOf(k).map((raw) => [raw, id] as const) : [])));

  const askAi = async () => {
    const r = await run("ai", () => categoryGroupsAiAction(feedId, decided()));
    if (!r) return;
    const next: Record<string, string | null> = {};
    for (const [raw, g] of Object.entries(r.picks)) { const k = keyOfRaw(raw); if (k && g.categoryId) next[k] = g.categoryId; }
    setAiCount(Object.keys(next).length);
    setValue((v) => ({ ...next, ...v })); // ό,τι είχε ήδη αποφασίσει ο χρήστης δεν το πατάει το AI
    if (!Object.keys(next).length) setErr("Το AI δεν βρήκε κατηγορία που να ταιριάζει σε καμία — διάλεξέ τες με το χέρι.");
  };

  const save = async () => {
    const r = await run("save", () => fixCategoriesAction(feedId, picks()));
    if (!r) return;
    if (r.dropped.length) { setErr(`${r.dropped.length} ${r.dropped.length === 1 ? "κατηγορία δεν σώθηκε" : "κατηγορίες δεν σώθηκαν"} (η δική μας κατηγορία δεν έχει ομάδα χαρακτηριστικών ή δεν μπλοκάρει πια): ${r.dropped.slice(0, 5).join(" · ")}`); return; }
    onDone(r);
  };

  const chosen = Object.values(value).filter(Boolean).length;
  const off = wait != null;
  return (
    <section data-help="xml.list.bulkcats" className="grid gap-3 rounded-xl border border-eu-line bg-white p-4 min-w-0">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="grid gap-0.5 min-w-0">
          <h3 className="m-0 font-bold text-eu-ink text-[length:var(--fs-18)]">Αντιστοίχιση όλων των κατηγοριών που μπλοκάρουν</h3>
          <p className="m-0 text-eu-ink-3 text-[length:var(--fs-13)] max-w-[80ch]">Μία απόφαση ανά κατηγορία του προμηθευτή — ισχύει για όλα της τα προϊόντα και για τα επόμενα τρεξίματα. Στόχοι είναι μόνο κατηγορίες με ομάδα χαρακτηριστικών: χωρίς ομάδα το είδος θα ξανακολλούσε.</p>
        </div>
        <button type="button" className={`${btn} text-eu-ink-2 hover:bg-eu-surface`} disabled={off} onClick={onClose}><X className="size-4" aria-hidden /> Κλείσε</button>
      </div>

      {wait === "load" && <p role="status" className="m-0 flex items-center gap-2 text-eu-ink-3 text-[length:var(--fs-14)]"><Loader2 className="size-4 animate-spin" aria-hidden />Μαζεύω τα τεκμήρια κάθε κατηγορίας — όνομα, παρόμοια είδη και χαρακτηριστικά…</p>}
      {err && <p role="alert" className="m-0 rounded-lg bg-eu-red/10 px-3 py-2 text-eu-red text-[length:var(--fs-13)] [overflow-wrap:anywhere]">{err}</p>}

      {data && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={`${btn} border-2 border-eu-navy text-eu-navy hover:bg-eu-chip`} disabled={off} onClick={askAi}>{wait === "ai" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Sparkles className="size-4" aria-hidden />} Πρότεινε με AI για όσες δεν έχουν απόφαση</button>
            <button type="button" className={`${btn} bg-eu-navy text-white hover:bg-eu-blue`} disabled={off || !chosen} onClick={save}>{wait === "save" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Check className="size-4" aria-hidden />} Εφάρμοσε {chosen || ""} και ξαναδοκίμασε</button>
          </div>
          {aiCount > 0 && <p className="m-0 inline-flex items-center gap-1.5 text-eu-ink-3 text-[length:var(--fs-13)]"><Sparkles className="size-3.5 text-eu-blue shrink-0" aria-hidden />Το AI πρότεινε {aiCount} {aiCount === 1 ? "κατηγορία" : "κατηγορίες"} — δες τες και άλλαξε ό,τι δεν ταιριάζει πριν τις εφαρμόσεις.</p>}
          {data.noValue > 0 && <p className="m-0 rounded-lg bg-eu-yellow/30 px-3 py-2 text-eu-ink text-[length:var(--fs-13)]">{data.noValue} {data.noValue === 1 ? "προϊόν δεν έχει" : "προϊόντα δεν έχουν"} καθόλου κατηγορία στο feed — αυτά δεν διορθώνονται από εδώ, άνοιξε το καθένα και συμπλήρωσέ την.</p>}
          <PathCategoryMapper help="xml.list.bulkcats.rows" paths={data.paths.map(toPathItem)} value={value} onChange={(k, id) => setValue((v) => ({ ...v, [k]: id }))} options={data.options.map((o) => ({ key: o.id, label: o.name }))} memoryOn={data.memoryOn} />
        </>
      )}
    </section>
  );
}
