"use client";
import { useState, useTransition } from "react";
import { Camera, Check, ChevronDown, Loader2, Sparkles, Wand2 } from "lucide-react";
import { decideSuggestionsAction, draftCopyAction, enrichNowAction, enrichStateAction, pushSpecsToErpAction, saveCopyAction, type EnrichState } from "@/app/admin/(shell)/catalog/enrich-actions";
import { findPhotos, specFitAction } from "@/app/admin/(shell)/promithies/actions";
import { ProductImages } from "@/components/admin/catalog/ProductImages";
import { focusRing } from "@/components/synergaton/ui";
import type { ProductImageDTO } from "@/lib/catalog/product-images";

/**
 * «Διόρθωσέ το εδώ» σε τρία βήματα: φωτογραφίες → χαρακτηριστικά → περιγραφή. Κάθε βήμα λέει με χρώμα αν
 * είναι εντάξει, έχει ΕΝΑ κουμπί, και κρατά από κάτω του τι αποθηκεύτηκε — ο χρήστης δεν χρειάζεται να
 * θυμάται τι πάτησε. Οι πηγές (Icecat, Channel3) και οι όροι του SoftOne μένουν κρυμμένα.
 * Πριν από το «πέρασέ τα στο SoftOne» λέμε ποια χωράνε στην ομάδα του είδους και ποια θα μείνουν μόνο στο
 * site, για να μην πατάει και να παίρνει «κανένα δεν γράφτηκε». Από κάτω: οι ίδιες ενέργειες της καρτέλας.
 */
const tiny = "text-eu-ink-3 text-[length:var(--fs-10)]";
const btn = `inline-flex min-h-8 items-center justify-center gap-1.5 rounded-full px-3 font-bold text-[length:var(--fs-11)] ${focusRing}`;
const go = `${btn} bg-eu-navy text-white hover:bg-eu-navy/90 disabled:opacity-60`;
const soft = `${btn} border border-eu-line bg-white text-eu-ink-2 hover:text-eu-ink disabled:opacity-60`;
type Msg = { step: number; ok: boolean; text: string };

function Step({ no, title, done, doneText, msg, help, children }: { no: number; title: string; done: boolean; doneText: string; msg: Msg | null; help?: string; children?: React.ReactNode }) {
  return (
    <section data-help={help} className={`grid gap-1.5 rounded-xl border p-2.5 ${done ? "border-[#bfe0c8] bg-[#f3faf5]" : "border-[#f0d9ab] bg-[#fffaf0]"}`}>
      <h4 className="m-0 flex items-center gap-1.5 font-bold text-eu-ink text-[length:var(--fs-12)]">
        <span className={`inline-grid size-4 place-items-center rounded-full font-bold text-white text-[length:var(--fs-10)] ${done ? "bg-[#3f9a5e]" : "bg-[#c9861a]"}`}>{done ? <Check className="size-3" aria-hidden /> : no}</span>
        {title}
        <span className={`ml-auto font-bold text-[length:var(--fs-10)] ${done ? "text-[#2f7a49]" : "text-[#8a5a0f]"}`}>{done ? doneText : "χρειάζεται κάτι"}</span>
      </h4>
      {children}
      {msg?.step === no && <p role="status" className={`m-0 rounded-lg px-2 py-1 font-bold text-[length:var(--fs-11)] ${msg.ok ? "bg-white text-[#2f7a49]" : "bg-[#fdecea] text-[#b3261e]"}`}>{msg.ok ? "✓ " : ""}{msg.text}</p>}
    </section>
  );
}

export function FixSteps({ productId, canWrite, shots, photosOk, onShotsChanged }: { productId: string; canWrite: boolean; shots: ProductImageDTO[] | null; photosOk: boolean; onShotsChanged?: () => void }) {
  const [state, setState] = useState<EnrichState | null>(null);
  const [fit, setFit] = useState<{ group: string | null; fits: string[]; siteOnly: string[] } | null>(null);
  const [draft, setDraft] = useState<{ short: string; long: string } | null>(null);
  const [msg, setMsg] = useState<Msg | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [, start] = useTransition();

  const read = async () => {
    const s = await enrichStateAction(productId);
    setState(s);
    const keys = s.external.map((x) => x.key).filter((k): k is string => !!k);
    setFit(keys.length ? await specFitAction(productId, keys).catch(() => null) : { group: null, fits: [], siteOnly: [] });
  };
  if (!state && busy !== "load") { setBusy("load"); void read().finally(() => setBusy(null)); }

  const work = (key: string, step: number, fn: () => Promise<{ ok: boolean; text: string }>) => { setBusy(key); setMsg(null); start(async () => {
    const r = await fn().catch(() => ({ ok: false, text: "Δεν έγινε. Δοκίμασε ξανά." }));
    setMsg({ step, ...r }); setBusy(null);
    await read().catch(() => {});
  }); };

  const pics = state?.suggestions.filter((s) => s.kind === "image" && s.url) ?? [];
  const pend = state?.suggestions.filter((s) => s.kind !== "image") ?? [];
  const extra = state?.external ?? [];
  const fitIds = extra.filter((s) => fit?.fits.includes(s.key ?? "")).map((s) => s.id);
  const specsOk = !!state && pend.length === 0 && fitIds.length === 0;
  const textOk = (state?.copy.long ?? "").length >= 120;
  const ready = [photosOk, specsOk, textOk].filter(Boolean).length;

  return (
    <div className="grid gap-2.5">
      <p className="m-0 flex items-center gap-2 font-bold text-eu-ink text-[length:var(--fs-11)]">
        {ready} από 3 έτοιμα
        <span className="flex flex-1 gap-1">{[photosOk, specsOk, textOk].map((ok, i) => <span key={i} className={`h-1.5 flex-1 rounded-full ${ok ? "bg-[#3f9a5e]" : "bg-[#e7d3ad]"}`} />)}</span>
      </p>

      <Step no={1} title="Φωτογραφίες" done={photosOk} doneText={`${shots?.length ?? 0} μέσα`} msg={msg}>
        {shots ? <ProductImages productId={productId} initial={shots} canWrite={canWrite} canUploadToLibrary={false} embedded />
          : <p className={`m-0 flex items-center gap-1.5 ${tiny}`}><Loader2 className="size-3.5 animate-spin" aria-hidden />Φέρνω τις φωτογραφίες…</p>}
        <p className={`m-0 ${tiny}`}><Camera className="mr-1 inline size-3" aria-hidden />Δύο αρκούν, τουλάχιστον 800 px. Σύρε για σειρά — η πρώτη είναι αυτή που βλέπει ο πελάτης. Κάθε αλλαγή αποθηκεύεται αμέσως.</p>
        {pics.length > 0 ? <>
          <p className="m-0 text-eu-ink text-[length:var(--fs-11)]">Βρήκαμε <b>{pics.length} φωτογραφίες</b>. Πάτα όποια θέλεις να μπει.</p>
          <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">{pics.map((s) => (
            <li key={s.id}>
              <button type="button" disabled={!canWrite || !!busy} title="Βάλε την στο προϊόν"
                onClick={() => work(`pic:${s.id}`, 1, async () => { await decideSuggestionsAction(productId, [s.id], "approve"); onShotsChanged?.(); return { ok: true, text: "Μπήκε η φωτογραφία." }; })}
                className={`relative block size-16 overflow-hidden rounded-lg border border-eu-line bg-white ${focusRing} disabled:opacity-60`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={s.url!} alt="" className="size-full object-contain" />
                <span className="absolute inset-x-0 bottom-0 bg-eu-navy/85 py-0.5 text-center font-bold text-white text-[length:var(--fs-10)]">{busy === `pic:${s.id}` ? "…" : "Βάλε την"}</span>
              </button>
            </li>))}
          </ul>
        </> : !photosOk && state && (
          <button type="button" disabled={!canWrite || !!busy} className={`${go} self-start`}
            onClick={() => work("pics", 1, async () => { const r = await findPhotos(productId); return { ok: r.ok, text: r.ok ? "Ψάξαμε — όποια βρέθηκε είναι πιο κάτω." : r.text }; })}>
            {busy === "pics" ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Camera className="size-3.5" aria-hidden />}Βρες μου φωτογραφίες</button>
        )}
      </Step>

      <Step no={2} title="Χαρακτηριστικά" done={specsOk} doneText="περασμένα" msg={msg} help="suppliers.fix-specs">
        {!state ? <p className={`m-0 flex items-center gap-1.5 ${tiny}`}><Loader2 className="size-3.5 animate-spin" aria-hidden />Κοιτάζω τι υπάρχει…</p> : (
          <>
            {pend.length > 0 && <>
              <p className="m-0 text-eu-ink text-[length:var(--fs-11)]">Βρήκαμε <b>{pend.length} χαρακτηριστικά</b> για αυτό το προϊόν. Θες να μπουν;</p>
              <span className="flex flex-wrap gap-1.5">
                <button type="button" disabled={!canWrite || !!busy} className={go}
                  onClick={() => work("ok", 2, async () => { const { result } = await decideSuggestionsAction(productId, pend.map((s) => s.id), "approve"); return { ok: true, text: `Μπήκαν ${result.specsErp + result.specsEshop}: ${result.specsErp} στο μηχανογραφικό, ${result.specsEshop} μόνο στο site.` }; })}>
                  {busy === "ok" ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Check className="size-3.5" aria-hidden />}Ναι, βάλε τα ({pend.length})</button>
                <button type="button" disabled={!canWrite || !!busy} className={soft}
                  onClick={() => work("no", 2, async () => { await decideSuggestionsAction(productId, pend.map((s) => s.id), "reject"); return { ok: true, text: "Τα πετάξαμε." }; })}>Όχι</button>
              </span>
            </>}
            {pend.length === 0 && extra.length > 0 && fit && <>
              {fitIds.length > 0 && <>
                <p className="m-0 text-eu-ink text-[length:var(--fs-11)]"><b>{fitIds.length} χαρακτηριστικά</b> φαίνονται στο site και χωράνε στο μηχανογραφικό{fit.group ? ` (ομάδα «${fit.group}»)` : ""}. Να τα περάσουμε;</p>
                <button type="button" disabled={!canWrite || !!busy} className={go}
                  onClick={() => work("erp", 2, async () => { const r = await pushSpecsToErpAction(productId, fitIds); return { ok: !!r.ok, text: r.ok ? `Πέρασαν ${fitIds.length} χαρακτηριστικά στο μηχανογραφικό.` : r.message ?? "Δεν πέρασαν." }; })}>
                  {busy === "erp" ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Check className="size-3.5" aria-hidden />}Ναι, πέρασέ τα ({fitIds.length})</button>
              </>}
              {fit.siteOnly.length > 0 && <p className={`m-0 ${tiny}`}>{fit.siteOnly.length} μένουν μόνο στο site{fit.group ? `: δεν υπάρχουν στην ομάδα «${fit.group}»` : " (το είδος δεν έχει ομάδα χαρακτηριστικών)"}. Δεν χάνονται — ο πελάτης τα βλέπει κανονικά.</p>}
            </>}
            {pend.length === 0 && extra.length === 0 && <p className="m-0 text-eu-ink text-[length:var(--fs-11)]">Δεν περιμένει τίποτα. <button type="button" disabled={!canWrite || !!busy} className={`${soft} ml-1`}
              onClick={() => work("find", 2, async () => { const r = await enrichNowAction(productId); const n = r?.run.suggestions ?? 0; return { ok: !!n, text: n ? `Βρήκαμε ${n} χαρακτηριστικά — είναι πιο πάνω.` : "Δεν βρέθηκε κάτι νέο στις πηγές μας." }; })}>
              {busy === "find" ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Wand2 className="size-3.5" aria-hidden />}Ψάξε ξανά</button></p>}
            {(pend.length > 0 || fitIds.length > 0) && <>
              <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className={`m-0 inline-flex items-center gap-1 self-start ${tiny} ${focusRing}`}><ChevronDown className={`size-3 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />Δες ποια είναι</button>
              {open && <ul className="m-0 grid max-h-40 list-none gap-0.5 overflow-y-auto p-0">{(pend.length ? pend : extra.filter((s) => fitIds.includes(s.id))).map((s) => <li key={s.id} className="grid grid-cols-[minmax(0,11rem)_minmax(0,1fr)] gap-2 text-[length:var(--fs-10)]"><span className="truncate text-eu-ink-3">{s.key}</span><span className="truncate text-eu-ink">{s.value}</span></li>)}</ul>}
            </>}
          </>
        )}
      </Step>

      <Step no={3} title="Περιγραφή" done={textOk} doneText="αποθηκευμένη" msg={msg}>
        {draft ? <>
          <p className="m-0 whitespace-pre-wrap rounded-lg border border-eu-line bg-white p-2 text-eu-ink text-[length:var(--fs-11)]">{draft.short}{"\n\n"}{draft.long}</p>
          <span className="flex flex-wrap gap-1.5">
            <button type="button" disabled={!canWrite || !!busy} className={go}
              onClick={() => work("save", 3, async () => { const r = await saveCopyAction(productId, draft); if (r.ok) setDraft(null); return { ok: !!r.ok, text: r.ok ? "Η περιγραφή μπήκε στο προϊόν." : r.message ?? "Δεν αποθηκεύτηκε." }; })}>
              {busy === "save" ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Check className="size-3.5" aria-hidden />}Ναι, κράτα την</button>
            <button type="button" disabled={!!busy} onClick={() => setDraft(null)} className={soft}>Άκυρο</button>
          </span>
        </> : <>
          <p className="m-0 text-eu-ink text-[length:var(--fs-11)]">{textOk ? "Η περιγραφή είναι μέσα. Δεν χρειάζεται άλλο εδώ." : "Δεν έχει περιγραφή. Τη γράφουμε από τα χαρακτηριστικά του — δεν βγάζει τίποτα από το μυαλό του."}</p>
          <button type="button" disabled={!canWrite || !!busy} className={`${textOk ? soft : go} self-start`}
            onClick={() => { setBusy("copy"); setMsg(null); start(async () => { const r = await draftCopyAction(productId).catch(() => ({ error: "Δεν έγινε. Δοκίμασε ξανά." })); if ("error" in r) setMsg({ step: 3, ok: false, text: r.error }); else setDraft({ short: r.short, long: r.long }); setBusy(null); }); }}>
            {busy === "copy" ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Sparkles className="size-3.5" aria-hidden />}{textOk ? "Γράψε άλλη" : "Γράψε τη για μένα"}</button>
        </>}
      </Step>
    </div>
  );
}
