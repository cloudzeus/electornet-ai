"use client";
import { useState, useTransition } from "react";
import { Camera, Check, ChevronDown, Loader2, Sparkles, Wand2 } from "lucide-react";
import { decideSuggestionsAction, draftCopyAction, enrichNowAction, enrichStateAction, pushSpecsToErpAction, saveCopyAction, type EnrichState } from "@/app/admin/(shell)/catalog/enrich-actions";
import { ProductImages } from "@/components/admin/catalog/ProductImages";
import { focusRing } from "@/components/synergaton/ui";
import type { ProductImageDTO } from "@/lib/catalog/product-images";

/**
 * «Διόρθωσέ το εδώ» σε τρία βήματα: φωτογραφίες → χαρακτηριστικά → περιγραφή. Κάθε βήμα λέει με χρώμα αν είναι
 * εντάξει και έχει ΕΝΑ κουμπί για το επόμενο. Οι πηγές (Icecat, Channel3, κατασκευαστής) και οι όροι του SoftOne
 * μένουν κρυμμένα: ο χρήστης της διαχείρισης δεν χρειάζεται να ξέρει από πού ήρθε η τιμή για να πει «ναι».
 * Από κάτω τρέχουν ακριβώς οι ίδιες ενέργειες με την καρτέλα προϊόντος.
 */
const tiny = "text-eu-ink-3 text-[length:var(--fs-10)]";
const btn = `inline-flex min-h-8 items-center justify-center gap-1.5 rounded-full px-3 font-bold text-[length:var(--fs-11)] ${focusRing}`;
const go = `${btn} bg-eu-navy text-white hover:bg-eu-navy/90 disabled:opacity-60`;
const soft = `${btn} border border-eu-line bg-white text-eu-ink-2 hover:text-eu-ink disabled:opacity-60`;

function Step({ no, title, done, doneText, children }: { no: number; title: string; done: boolean; doneText: string; children?: React.ReactNode }) {
  return (
    <section className={`grid gap-1.5 rounded-xl border p-2.5 ${done ? "border-[#bfe0c8] bg-[#f3faf5]" : "border-[#f0d9ab] bg-[#fffaf0]"}`}>
      <h4 className="m-0 flex items-center gap-1.5 font-bold text-eu-ink text-[length:var(--fs-12)]">
        <span className={`inline-grid size-4 place-items-center rounded-full font-bold text-[length:var(--fs-10)] ${done ? "bg-[#3f9a5e] text-white" : "bg-[#c9861a] text-white"}`}>{done ? <Check className="size-3" aria-hidden /> : no}</span>
        {title}
        <span className={`ml-auto font-bold text-[length:var(--fs-10)] ${done ? "text-[#2f7a49]" : "text-[#8a5a0f]"}`}>{done ? doneText : "χρειάζεται κάτι"}</span>
      </h4>
      {children}
    </section>
  );
}

export function FixSteps({ productId, canWrite, shots, photosOk }: { productId: string; canWrite: boolean; shots: ProductImageDTO[] | null; photosOk: boolean }) {
  const [state, setState] = useState<EnrichState | null>(null);
  const [draft, setDraft] = useState<{ short: string; long: string } | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [, start] = useTransition();
  if (!state && busy !== "load") { setBusy("load"); void enrichStateAction(productId).then((s) => { setState(s); setBusy(null); }).catch(() => setBusy(null)); }

  const work = (key: string, fn: () => Promise<{ ok: boolean; text: string }>) => { setBusy(key); setMsg(null); start(async () => {
    const r = await fn().catch(() => ({ ok: false, text: "Δεν έγινε. Δοκίμασε ξανά." }));
    setMsg(r); setBusy(null);
    await enrichStateAction(productId).then(setState).catch(() => {});
  }); };

  const pend = state?.suggestions.filter((s) => s.kind !== "image") ?? [];
  const extra = state?.external ?? [];
  const specsOk = !!state && pend.length === 0 && extra.length === 0;
  const textOk = (state?.copy.long ?? "").length >= 120;
  const ready = [photosOk, specsOk, textOk].filter(Boolean).length;

  return (
    <div className="grid gap-2.5">
      <p className="m-0 flex items-center gap-2 font-bold text-eu-ink text-[length:var(--fs-11)]">
        {ready} από 3 έτοιμα
        <span className="flex flex-1 gap-1">{[photosOk, specsOk, textOk].map((ok, i) => <span key={i} className={`h-1.5 flex-1 rounded-full ${ok ? "bg-[#3f9a5e]" : "bg-[#e7d3ad]"}`} />)}</span>
      </p>

      <Step no={1} title="Φωτογραφίες" done={photosOk} doneText={`${shots?.length ?? 0} φωτογραφίες`}>
        {shots ? <ProductImages productId={productId} initial={shots} canWrite={canWrite} canUploadToLibrary={false} embedded />
          : <p className={`m-0 flex items-center gap-1.5 ${tiny}`}><Loader2 className="size-3.5 animate-spin" aria-hidden />Φέρνω τις φωτογραφίες…</p>}
        <p className={`m-0 ${tiny}`}><Camera className="mr-1 inline size-3" aria-hidden />Δύο αρκούν. Σύρε για σειρά — η πρώτη είναι αυτή που βλέπει ο πελάτης.</p>
      </Step>

      <Step no={2} title="Χαρακτηριστικά" done={specsOk} doneText="όλα περασμένα">
        {!state ? <p className={`m-0 flex items-center gap-1.5 ${tiny}`}><Loader2 className="size-3.5 animate-spin" aria-hidden />Κοιτάζω τι υπάρχει…</p> : (
          <>
            {pend.length > 0 && <>
              <p className="m-0 text-eu-ink text-[length:var(--fs-11)]">Βρήκαμε <b>{pend.length} χαρακτηριστικά</b> για αυτό το προϊόν. Θες να μπουν;</p>
              <span className="flex flex-wrap gap-1.5">
                <button type="button" disabled={!canWrite || !!busy} onClick={() => work("ok", async () => { const r = await decideSuggestionsAction(productId, pend.map((s) => s.id), "approve"); return { ok: true, text: `Μπήκαν ${r.result.specsErp + r.result.specsEshop} χαρακτηριστικά.` }; })} className={go}>{busy === "ok" ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Check className="size-3.5" aria-hidden />}Ναι, βάλε τα ({pend.length})</button>
                <button type="button" disabled={!canWrite || !!busy} onClick={() => work("no", async () => { await decideSuggestionsAction(productId, pend.map((s) => s.id), "reject"); return { ok: true, text: "Τα πετάξαμε." }; })} className={soft}>Όχι</button>
              </span>
            </>}
            {pend.length === 0 && extra.length > 0 && <>
              <p className="m-0 text-eu-ink text-[length:var(--fs-11)]"><b>{extra.length} χαρακτηριστικά</b> φαίνονται στο site αλλά λείπουν από το μηχανογραφικό. Να τα περάσουμε;</p>
              <button type="button" disabled={!canWrite || !!busy} onClick={() => work("erp", async () => { const r = await pushSpecsToErpAction(productId, extra.map((s) => s.id)); return { ok: !!r.ok, text: r.ok ? `Πέρασαν ${extra.length} χαρακτηριστικά.` : r.message ?? "Δεν πέρασαν." }; })} className={go}>{busy === "erp" ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Check className="size-3.5" aria-hidden />}Ναι, πέρασέ τα ({extra.length})</button>
            </>}
            {pend.length === 0 && extra.length === 0 && <p className="m-0 text-eu-ink text-[length:var(--fs-11)]">Δεν περιμένει τίποτα. <button type="button" disabled={!canWrite || !!busy} onClick={() => work("find", async () => { const r = await enrichNowAction(productId); const n = r?.run.suggestions ?? 0; return { ok: !!n, text: n ? `Βρήκαμε ${n} χαρακτηριστικά — δες τα πιο πάνω.` : "Δεν βρέθηκε κάτι νέο στις πηγές μας." }; })} className={`${soft} ml-1`}>{busy === "find" ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Wand2 className="size-3.5" aria-hidden />}Ψάξε ξανά</button></p>}
            {(pend.length > 0 || extra.length > 0) && <>
              <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className={`m-0 inline-flex items-center gap-1 self-start ${tiny} ${focusRing}`}><ChevronDown className={`size-3 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />Δες ποια είναι</button>
              {open && <ul className="m-0 grid max-h-40 list-none gap-0.5 overflow-y-auto p-0">{(pend.length ? pend : extra).map((s) => <li key={s.id} className="grid grid-cols-[minmax(0,11rem)_minmax(0,1fr)] gap-2 text-[length:var(--fs-10)]"><span className="truncate text-eu-ink-3">{s.key}</span><span className="truncate text-eu-ink">{s.value}</span></li>)}</ul>}
            </>}
          </>
        )}
      </Step>

      <Step no={3} title="Περιγραφή" done={textOk} doneText="γραμμένη">
        {draft ? <>
          <p className="m-0 whitespace-pre-wrap rounded-lg border border-eu-line bg-white p-2 text-eu-ink text-[length:var(--fs-11)]">{draft.short}{"\n\n"}{draft.long}</p>
          <span className="flex flex-wrap gap-1.5">
            <button type="button" disabled={!canWrite || !!busy} onClick={() => work("save", async () => { const r = await saveCopyAction(productId, draft); return { ok: !!r.ok, text: r.ok ? "Η περιγραφή μπήκε στο προϊόν." : r.message ?? "Δεν αποθηκεύτηκε." }; })} className={go}>{busy === "save" ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Check className="size-3.5" aria-hidden />}Ναι, κράτα την</button>
            <button type="button" disabled={!!busy} onClick={() => setDraft(null)} className={soft}>Άλλη μια</button>
          </span>
        </> : <>
          <p className="m-0 text-eu-ink text-[length:var(--fs-11)]">{textOk ? "Το προϊόν έχει περιγραφή. Μπορείς να γράψεις καινούργια." : "Δεν έχει περιγραφή. Τη γράφουμε από τα χαρακτηριστικά του — δεν βγάζει τίποτα από το μυαλό του."}</p>
          <button type="button" disabled={!canWrite || !!busy} onClick={() => { setBusy("copy"); setMsg(null); start(async () => { const r = await draftCopyAction(productId).catch(() => ({ error: "Δεν έγινε. Δοκίμασε ξανά." })); if ("error" in r) setMsg({ ok: false, text: r.error }); else setDraft({ short: r.short, long: r.long }); setBusy(null); }); }} className={`${go} self-start`}>{busy === "copy" ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Sparkles className="size-3.5" aria-hidden />}Γράψε τη για μένα</button>
        </>}
      </Step>

      {msg && <p role="status" className={`m-0 rounded-lg px-2 py-1 font-bold text-[length:var(--fs-11)] ${msg.ok ? "bg-[#f3faf5] text-[#2f7a49]" : "bg-[#fdecea] text-[#b3261e]"}`}>{msg.text}</p>}
    </div>
  );
}
