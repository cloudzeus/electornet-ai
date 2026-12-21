"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { Camera, Check, Eye, Loader2, PencilLine, ScanSearch, Sparkles, Wand2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { EnrichPanel } from "@/components/admin/catalog/EnrichPanel";
import { ProductImages } from "@/components/admin/catalog/ProductImages";
import { ProductPeek } from "@/components/admin/catalog/ProductPeek";
import type { ProductImageDTO } from "@/lib/catalog/product-images";
import { aiCopy, findPhotos, findSpecs, productShots, similarTo } from "@/app/admin/(shell)/promithies/actions";
import { focusRing } from "@/components/synergaton/ui";
import { itemMisses, MISS_LABEL, missCount, type ItemLine, type Miss } from "@/lib/suppliers/core";

/**
 * Καρτέλα «Προϊόντα» της γραμμής: τα είδη του προμηθευτή με τα κενά τους και οι βοήθειες που ήδη έχουμε —
 * αναζήτηση φωτογραφιών και χαρακτηριστικών στις πηγές μας, περιγραφή με AI, όμοια με pgvector.
 * Φορτώνει μόνο όταν ανοίξει η καρτέλα (65 προμηθευτές × κατάλογο ο καθένας δεν γίνεται με το άνοιγμα της σελίδας).
 */
type Line = ItemLine & { id: string };
const MISSES = Object.keys(MISS_LABEL) as Miss[];
const num = (n: number) => n.toLocaleString("el-GR");
const tiny = "text-eu-ink-3 text-[length:var(--fs-10)]";
const act = `inline-flex min-h-6 items-center gap-1 whitespace-nowrap rounded-full border border-eu-line bg-white px-2 font-semibold text-eu-ink-2 text-[length:var(--fs-10)] transition-colors duration-150 hover:text-eu-ink disabled:opacity-60 ${focusRing}`;
const chip = `inline-flex min-h-6 items-center gap-1 rounded-lg border px-2 font-semibold text-[length:var(--fs-10)] ${focusRing}`;

export function SupplierProducts({ data, canImport }: { data: { lines: Line[]; total: number } | null; canImport: boolean }) {
  const [only, setOnly] = useState<Miss | "gap" | "all">("gap");
  const [busy, setBusy] = useState<string | null>(null);
  // «Διόρθωσέ το εδώ»: το ίδιο πλαίσιο της καρτέλας προϊόντος μέσα σε παράθυρο, για να μη φεύγει ο χρήστης από τη λίστα
  const [fix, setFix] = useState<Line | null>(null);
  const [shots, setShots] = useState<ProductImageDTO[] | null>(null);
  const [peek, setPeek] = useState<Line | null>(null);
  const openFix = (l: Line) => { setFix(l); setShots(null); start(async () => setShots(await productShots(l.id).catch(() => []))); };
  const [out, setOut] = useState<Record<string, { ok: boolean; title: string; text: string }>>({});
  const [, start] = useTransition();

  if (!data) return <p className={`m-0 flex items-center gap-1.5 ${tiny}`}><Loader2 className="size-3.5 animate-spin" aria-hidden />Φέρνω τα προϊόντα του…</p>;
  if (!data.total) return <p className={`m-0 ${tiny}`}>Δεν έχουμε προϊόντα δεμένα με αυτόν τον προμηθευτή.</p>;

  const rows = data.lines.map((l) => ({ l, m: itemMisses(l) }));
  const n = { gap: rows.filter((r) => missCount(r.l)).length, all: rows.length, ...Object.fromEntries(MISSES.map((k) => [k, rows.filter((r) => r.m[k]).length])) as Record<Miss, number> };
  const shown = rows.filter((r) => only === "all" || (only === "gap" ? missCount(r.l) > 0 : r.m[only]));

  /** κάθε βοήθεια γράφει προτάσεις, όχι τον κατάλογο: δείχνουμε τι έγινε κάτω από τη γραμμή */
  const run = (id: string, key: string, title: string, fn: () => Promise<{ ok: boolean; text: string }>) => {
    setBusy(`${id}:${key}`);
    start(async () => {
      const r = await fn().catch(() => ({ ok: false, text: "Δεν έγινε. Δοκίμασε ξανά." }));
      setOut((was) => ({ ...was, [id]: { ok: r.ok, title, text: r.text } }));
      setBusy(null);
    });
  };


  const tab = (key: Miss | "gap" | "all", text: string, count: number) => (
    <button key={key} type="button" aria-pressed={only === key} onClick={() => setOnly(key)}
      className={`${chip} ${only === key ? "border-eu-navy bg-eu-navy text-white" : "border-eu-line bg-white text-eu-ink-2"}`}>{text} · {num(count)}</button>
  );
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap gap-1.5">
        {tab("gap", "Λείπει κάτι", n.gap)}
        {MISSES.map((k) => tab(k, MISS_LABEL[k], n[k]))}
        {tab("all", "Όλα", n.all)}
      </div>
      <div className="eu-scroll-inset max-h-[22rem] overflow-y-auto rounded-lg border border-eu-line bg-white">
        <table className="w-full border-collapse text-[length:var(--fs-11)]">
          <thead>
            <tr>
              {["Προϊόν", ...MISSES.map((k) => MISS_LABEL[k]), "Διόρθωσέ το"].map((h, i) => (
                <th key={h} scope="col" className={`sticky top-0 z-1 border-eu-line border-b bg-white px-2 py-1 font-bold text-eu-ink-3 text-[length:var(--fs-10)] ${i === 4 ? "text-right" : "text-left"} ${i > 0 && i < 4 ? "hidden md:table-cell" : ""}`}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map(({ l, m }) => (
              <tr key={l.code} className="border-eu-line border-b align-top last:border-0">
                <td className="px-2 py-1.5">
                  <b className="block break-words font-bold text-eu-ink text-[length:var(--fs-11)]">{l.title}</b>
                  <span className={tiny}>Κωδ. {l.code}{l.brand ? ` · ${l.brand}` : ""}</span>
                  <span className="mt-0.5 flex flex-wrap gap-1 md:hidden">{MISSES.filter((k) => m[k]).map((k) => <span key={k} className="rounded-full bg-[#fdf3e2] px-1.5 font-bold text-[#9a6400] text-[length:var(--fs-10)]">Λείπει: {MISS_LABEL[k].toLowerCase()}</span>)}</span>
                </td>
                {MISSES.map((k) => (
                  <td key={k} className="hidden px-2 py-1.5 md:table-cell">
                    {m[k] ? <span className="rounded-full bg-[#fdf3e2] px-1.5 font-bold text-[#9a6400] text-[length:var(--fs-10)]">{k === "photos" ? `${l.photos} από 2` : "Λείπει"}</span> : <Check className="size-3.5 text-eu-green" aria-label="εντάξει" />}
                  </td>
                ))}
                <td className="px-2 py-1.5">
                  <span className="flex flex-wrap items-center justify-end gap-1">
                    {canImport && m.photos && <button type="button" disabled={!!busy} onClick={() => run(l.id, "ph", "Αναζήτηση φωτογραφιών", () => findPhotos(l.id))} className={act}>{busy === `${l.id}:ph` ? <Loader2 className="size-3 animate-spin" aria-hidden /> : <Camera className="size-3" aria-hidden />}Βρες φωτογραφίες</button>}
                    {canImport && m.specs && <button type="button" disabled={!!busy} onClick={() => run(l.id, "sp", "Αναζήτηση χαρακτηριστικών", () => findSpecs(l.id))} className={act}>{busy === `${l.id}:sp` ? <Loader2 className="size-3 animate-spin" aria-hidden /> : <Wand2 className="size-3" aria-hidden />}Βρες χαρακτηριστικά</button>}
                    {canImport && m.text && <button type="button" disabled={!!busy} onClick={() => run(l.id, "copy", "✦ Περιγραφή από το AI", () => aiCopy(l.id))} className={act}>{busy === `${l.id}:copy` ? <Loader2 className="size-3 animate-spin" aria-hidden /> : <Sparkles className="size-3" aria-hidden />}Γράψε περιγραφή</button>}
                    {canImport && <button type="button" disabled={!!busy} onClick={() => run(l.id, "near", "≈ Όμοια προϊόντα (pgvector)", () => similarTo(l.id))} className={act}>{busy === `${l.id}:near` ? <Loader2 className="size-3 animate-spin" aria-hidden /> : <ScanSearch className="size-3" aria-hidden />}Όμοια</button>}
                    {canImport && <button type="button" onClick={() => openFix(l)} className={`${act} border-eu-blue font-bold text-eu-blue`}><PencilLine className="size-3" aria-hidden />Διόρθωσέ το εδώ</button>}
                    <button type="button" onClick={() => setPeek(l)} className={act}><Eye className="size-3" aria-hidden />Προεπισκόπηση</button>
                    <Link href={`/admin/catalog/${l.id}`} className={act}>Άνοιξε το προϊόν</Link>
                  </span>
                  {out[l.id] && (
                    <span className="mt-1 block rounded-lg border border-eu-line bg-eu-surface p-2 text-left">
                      <b className={`block font-bold text-[length:var(--fs-10)] ${out[l.id].ok ? "text-eu-ink" : "text-[#b3261e]"}`}>{out[l.id].title}</b>
                      <span className="block whitespace-pre-wrap text-eu-ink-2 text-[length:var(--fs-10)]">{out[l.id].text}</span>
                      <span className={`mt-0.5 block ${tiny}`}>Τίποτα δεν γράφτηκε μόνο του.</span>
                      {canImport && <button type="button" onClick={() => openFix(l)} className={`${act} mt-1 border-eu-blue font-bold text-eu-blue`}><PencilLine className="size-3" aria-hidden />Καταχώρισέ τα εδώ</button>}
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {fix && (
        <Dialog open onOpenChange={(o) => !o && setFix(null)}>
          <DialogContent data-help="suppliers.fix-here" className="eu-admin flex max-h-[85dvh] max-w-[calc(100%-1.5rem)] flex-col gap-0 overflow-hidden rounded-2xl bg-white p-0 sm:max-w-3xl">
            <div className="shrink-0 border-b border-eu-line px-3 py-1.5">
              <DialogTitle className="m-0 font-semibold text-eu-ink text-[length:var(--fs-13)]">{fix.title}</DialogTitle>
              <DialogDescription className={`m-0 ${tiny}`}>Κωδ. {fix.code}{fix.brand ? ` · ${fix.brand}` : ""} — ό,τι και στην καρτέλα του προϊόντος: αναζήτηση, έγκριση προτάσεων, περιγραφή. Τα χαρακτηριστικά που εγκρίνεις γράφονται στο SoftOne.</DialogDescription>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-3 [scrollbar-width:thin]">
              <div className="grid gap-3">
                <div>
                  <p className="m-0 mb-1 font-bold text-eu-ink-3 text-[length:var(--fs-10)]">Φωτογραφίες — σύρε για σειρά, η πρώτη είναι η κύρια</p>
                  {shots ? <ProductImages productId={fix.id} initial={shots} canWrite={canImport} canUploadToLibrary={false} embedded />
                    : <p className={`m-0 flex items-center gap-1.5 ${tiny}`}><Loader2 className="size-3.5 animate-spin" aria-hidden />Φέρνω τις φωτογραφίες…</p>}
                </div>
                <EnrichPanel productId={fix.id} canWrite={canImport} />
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}
      {peek && (
        <Dialog open onOpenChange={(o) => !o && setPeek(null)}>
          <DialogContent data-help="suppliers.peek" className="eu-admin max-h-[85dvh] max-w-[calc(100%-1.5rem)] overflow-y-auto rounded-2xl bg-white p-3 sm:max-w-2xl">
            <DialogTitle className="m-0 font-semibold text-eu-ink text-[length:var(--fs-13)]">{peek.title}</DialogTitle>
            <DialogDescription className={`m-0 ${tiny}`}>Έτσι είναι σήμερα το προϊόν. Ένα προϊόν με κενά μπορεί κάλλιστα να μένει στο site — εδώ το κρίνεις.</DialogDescription>
            <ProductPeek id={peek.id} canPromo={false} />
          </DialogContent>
        </Dialog>
      )}
      <p className={`m-0 ${tiny}`}>Τα ίδια όρια με του προμηθευτή: 2 φωτογραφίες τουλάχιστον 800 px, περιγραφή 120 χαρακτήρες, 5 χαρακτηριστικά. {data.total > data.lines.length && `Τα πρώτα ${num(data.lines.length)} από ${num(data.total)}, πρώτα όσα έχουν κενά.`}</p>
    </div>
  );
}
