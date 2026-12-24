"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowRight, FileSpreadsheet, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BTN } from "@/components/data-import/tokens";
import { ago } from "@/lib/catalog/import-hub/draft-core";
import { RULE, type Check } from "@/lib/catalog/import-hub/hub-core";
import type { WhoDTO } from "@/lib/catalog/import-hub/who";
import { uploadDelivery } from "@/app/admin/(shell)/promithies/promitheutes/[id]/actions";

const few = (xs: string[], max = 5) => xs.slice(0, max).join(", ") + (xs.length > max ? ` και ${xs.length - max} ακόμη` : "");
const day = (iso: string) => new Date(iso).toLocaleDateString("el-GR", { day: "numeric", month: "numeric", timeZone: "Europe/Athens" });
const H = "m-0 font-heading font-semibold text-eu-ink text-[length:var(--fs-14)]";
const T = "text-[length:var(--fs-13)]";

/**
 * **Μία οθόνη για το αρχείο που μόλις ανέβηκε**: τι είναι, ποιος το στέλνει, τι θα γίνει. Τα τρία μαζί, σε πλήρες
 * πλάτος, γιατί ο χειριστής τα ρωτά μαζί και η απάντηση σε τρεις μισοάδειες κάρτες δεν διαβάζεται.
 *
 * Ο προμηθευτής βρίσκεται από τα προϊόντα, όχι από το όνομα του αρχείου: το «TCL-nea-…» το στέλνει η GLOBALSAT και το
 * «IZZY-…» η ΜΠΕΝΡΟΥΜΠΗ. Το κουμπί βάζει το αρχείο στον φάκελό του, ώστε οι στήλες όλων των αρχείων του να ενωθούν
 * ανά προϊόν — αντί να γίνει τρίτη ξεχωριστή δουλειά για τα ίδια προϊόντα.
 */
export function FilePanel({ file, title, meta, memory, checks, next, who, onContinue, onReject, continueLabel }: {
  file: File; title: string; meta: string; memory?: string; checks: Check[]; next: string;
  who: WhoDTO | null; onContinue: () => void; onReject: () => void; continueLabel: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [mapping, setMapping] = useState<string | null>(null);
  const href = who ? `/admin/promithies/promitheutes/${who.supplier.id}` : "";

  const put = async () => {
    if (!who) return;
    setBusy(true); setErr(null); setMapping(null);
    const form = new FormData(); form.set("file", file);
    const r = await uploadDelivery(who.supplier.id, form).catch(() => null);
    if (!r) { setBusy(false); setErr("Η σύνδεση διακόπηκε. Δοκίμασε ξανά."); return; }
    if ("error" in r) { setBusy(false); setErr(r.error); return; }
    if (r.needsMapping) { setBusy(false); setMapping(`Το αρχείο μπήκε στον φάκελο με ${r.products.toLocaleString("el-GR")} προϊόντα. Οι στήλες του είναι καινούργιες για αυτόν τον προμηθευτή, οπότε χρειάζεται μία φορά να πεις τι είναι η καθεμία. Μετά δεν θα ξαναρωτηθείς.`); return; }
    router.push(href);
  };

  return (
    <section data-help="hub.file" aria-labelledby="file-h" className="rounded-xl border-2 border-eu-line bg-white min-w-0">
      <header className="border-b border-eu-line p-4 grid gap-1">
        <p className="m-0 flex items-center gap-2 font-bold text-eu-ink text-[length:var(--fs-15)] [overflow-wrap:anywhere]">
          <FileSpreadsheet className="size-[18px] text-eu-blue shrink-0" aria-hidden />
          <span id="file-h">{file.name}</span>
        </p>
        <p className={`m-0 text-eu-ink-3 ${T}`}>{title} · {meta}</p>
        {memory && <p className={`m-0 text-eu-green font-bold ${T}`}>{memory}</p>}
      </header>

      <div className="grid md:grid-cols-2 md:divide-x divide-eu-line">
        <div className="p-4 grid gap-2 content-start border-b border-eu-line md:border-b-0 min-w-0">
          <h3 className={H}>Ποιος το στέλνει</h3>
          {who ? <>
            <p className="m-0 text-eu-ink text-[length:var(--fs-14)] font-bold">{who.supplier.name} <span className="font-normal text-eu-ink-3">({who.supplier.code})</span></p>
            <p className={`m-0 text-eu-ink-3 ${T}`}>
              Το βρήκα από τα προϊόντα: {who.matched.toLocaleString("el-GR")} από τις {who.rows.toLocaleString("el-GR")} γραμμές του αρχείου είναι είδη αυτού του προμηθευτή στο SoftOne. Το όνομα του αρχείου δείχνει τη μάρκα, όχι τον προμηθευτή.
            </p>
            <p className={`m-0 text-eu-ink ${T}`}>
              {who.work
                ? <>Έχει ήδη ανοιχτή δουλειά: <b className="tabular-nums">{who.work.products.toLocaleString("el-GR")}</b> προϊόντα από <b className="tabular-nums">{who.work.files}</b> {who.work.files === 1 ? "αρχείο" : "αρχεία"}{who.work.lastFile ? <>. Τελευταίο ήταν το «{who.work.lastFile}»{who.work.lastAt ? `, ${ago(who.work.lastAt)}` : ""}.</> : "."}</>
                : "Δεν έχει ανοιχτή δουλειά. Αυτό το αρχείο την ξεκινά."}
            </p>
            {who.sameFile && <p className={`m-0 text-eu-ink ${T}`}>Αρχείο με το ίδιο όνομα έχει ξαναμπεί. Θα θεωρηθεί <b>νεότερη έκδοσή του</b>, όχι δεύτερη δουλειά.</p>}
            {who.work && (
              <ul className="m-0 mt-1 p-3 list-none grid gap-1.5 rounded-lg bg-eu-surface">
                {who.over.length > 0 && <li className={`m-0 text-eu-ink ${T}`}><b className="text-eu-amber">Αλλάζει:</b> {few(who.over.map((o) => o.header))}. Αυτά τα είχε δώσει το «{who.over[0].file}» ({day(who.over[0].at)}).</li>}
                {who.fresh.length > 0 && <li className={`m-0 text-eu-ink ${T}`}><b className="text-eu-green">Συμπληρώνει:</b> {few(who.fresh)}.</li>}
                {who.kept.length > 0 && <li className={`m-0 text-eu-ink ${T}`}><b className="text-eu-ink-3">Δεν αγγίζει:</b> {few(who.kept)}. Αυτό το αρχείο δεν τα δίνει, οπότε μένουν όπως είναι.</li>}
              </ul>
            )}
          </> : <>
            <p className="m-0 text-eu-ink text-[length:var(--fs-14)] font-bold">Δεν κατάλαβα ποιανού είναι</p>
            <p className={`m-0 text-eu-ink-3 ${T}`}>Οι κωδικοί του αρχείου δεν βρέθηκαν στο SoftOne, ή τα προϊόντα του μοιράζονται σε πολλούς προμηθευτές. Συνέχισε κανονικά: γίνεται ξεχωριστή δουλειά μόνο για αυτό το αρχείο.</p>
          </>}
        </div>

        <div className="p-4 grid gap-2 content-start min-w-0">
          <h3 className={H}>Τι θα γίνει</h3>
          <p className={`m-0 text-eu-ink ${T}`}>{RULE}</p>
          <p className={`m-0 text-eu-ink-3 ${T}`}>Πρώτα θα δεις τι ακριβώς αλλάζει σε κάθε γραμμή. Μέχρι να το εγκρίνεις, δεν γράφεται τίποτα στο SoftOne ούτε στο eshop.</p>
          {checks.length > 0 && (
            <ul className="m-0 mt-1 p-0 list-none grid gap-1">
              {checks.map((c) => <li key={c.text} className={`m-0 text-eu-ink-3 ${T}`}>· {c.text}</li>)}
            </ul>
          )}
          <p className={`m-0 text-eu-ink-3 ${T}`}>{next}</p>
        </div>
      </div>

      <footer className="border-t border-eu-line p-4 grid gap-2">
        {err && <p role="alert" className={`m-0 text-eu-red font-bold ${T}`}>{err}</p>}
        {mapping
          ? <p className={`m-0 rounded-lg border-2 border-eu-yellow/60 bg-eu-yellow/10 p-3 text-eu-ink ${T}`}>{mapping} <Link href={href} className="font-bold text-eu-blue underline">Άνοιξε τον φάκελό του →</Link></p>
          : <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              {who
                ? <>
                    <Button className={BTN} disabled={busy} onClick={() => void put()}>
                      {busy ? <Loader2 className="size-[18px] animate-spin motion-reduce:animate-none" aria-hidden /> : null}Βάλ&apos; το στον φάκελο του προμηθευτή{!busy && <ArrowRight className="size-[18px]" aria-hidden />}
                    </Button>
                    <button type="button" className={`${T} font-bold text-eu-blue underline`} onClick={onContinue}>Ξεχωριστή δουλειά μόνο γι&apos; αυτό το αρχείο</button>
                  </>
                : <Button className={BTN} onClick={onContinue}>{continueLabel}<ArrowRight className="size-[18px]" aria-hidden /></Button>}
              <button type="button" className={`${T} text-eu-ink-3 underline`} onClick={onReject}>Δεν είναι αυτό: άλλο αρχείο</button>
            </div>}
      </footer>
    </section>
  );
}
