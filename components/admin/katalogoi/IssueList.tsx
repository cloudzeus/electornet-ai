"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { BookOpen, Copy, Download, ExternalLink, Info, Loader2, Pencil, Plus, Trash2, Upload, X } from "lucide-react";
import { createIssueAction, deleteIssueAction, duplicateIssueAction, publishIssueAction, unpublishIssueAction } from "@/app/admin/(shell)/katalogoi/actions";
import { sx } from "@/components/ui/sx";

export type IssueRow = {
  key: string; title: string; pages: number; cover: string | null;
  coverBg: string; coverBg2: string | null; coverImage: string | null;
  status: "live" | "changed" | "draft" | "archived";
  validFrom: string | null; validTo: string | null; pdf: string | null;
  updatedAt: string; publishedAt: string | null;
};

const date = (s: string | null) => (s ? new Date(s).toLocaleDateString("el-GR", { day: "numeric", month: "short" }) : null);
const dateTime = (s: string) => new Date(s).toLocaleDateString("el-GR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

const CHIP: Record<IssueRow["status"], [string, string]> = {
  live: ["bg-eu-green/10 text-eu-green", "Δημοσιευμένο"],
  changed: ["bg-eu-amber/15 text-eu-amber", "Δημοσιευμένο · αλλαγές στο πρόχειρο"],
  draft: ["bg-eu-amber/15 text-eu-amber", "Πρόχειρο — δεν φαίνεται"],
  archived: ["bg-eu-surface-2 text-eu-muted", "Έληξε — δεν φαίνεται"],
};

function Cover({ r }: { r: IssueRow }) {
  const img = r.cover ?? r.coverImage;
  const s = sx({ background: r.coverBg2 ? `linear-gradient(135deg, ${r.coverBg}, ${r.coverBg2})` : r.coverBg });
  return (
    <div className={`relative h-40 flex items-end p-3.5 overflow-hidden ${s.className}`}>
      {s.node}
      {/* eslint-disable-next-line @next/next/no-img-element -- εξώφυλλο τεύχους */}
      {img && <img src={img} alt="" className="absolute inset-0 w-full h-full object-cover" />}
      <span className="absolute top-2.5 right-2.5 rounded-full bg-white/95 text-eu-ink-2 px-2.5 py-0.5 font-bold text-[length:var(--fs-13)]">{r.pages} σελίδες</span>
      <h3 className="relative m-0 font-heading font-extrabold text-white text-[length:var(--fs-20)] leading-tight drop-shadow">{r.title}</h3>
    </div>
  );
}

export function IssueList({ rows, canPublish }: { rows: IssueRow[]; canPublish: boolean }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const act = (fn: () => Promise<{ ok: boolean; message: string } | void>) => start(async () => { const r = await fn(); if (r) setMsg(r.message); });
  return (
    <div className="grid gap-6 min-w-0">
      <header className="grid gap-2" data-help="katalogoi-intro">
        <div className="font-extrabold text-eu-blue text-[length:var(--fs-13)] tracking-wide uppercase">Περιεχόμενο</div>
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-28)]">Ψηφιακοί κατάλογοι</h2>
          <button type="button" onClick={() => setOpen(true)} className="ml-auto inline-flex items-center gap-2 rounded-full bg-eu-navy text-white px-5 min-h-11 font-extrabold text-[length:var(--fs-15)] hover:bg-eu-blue" data-help="katalogoi-neo">
            <Plus className="size-4" aria-hidden /> Νέο τεύχος
          </button>
        </div>
        <p className="m-0 text-eu-ink-3 text-[length:var(--fs-15)] max-w-[75ch]">Φυλλάδια που σχεδιάζονται εδώ και δημοσιεύονται ως ξεφυλλιζόμενος κατάλογος στο <b>/katalogos</b> και ως PDF. Κάθε τεύχος έχει εξώφυλλο, σελίδες με προϊόντα από το κατάστημα, και οπισθόφυλλο.</p>
        <p className="m-0 inline-flex items-start gap-2 text-eu-ink-2 text-[length:var(--fs-14)] max-w-[75ch]"><Info className="size-4 mt-0.5 shrink-0 text-eu-blue" aria-hidden /><span>Οι αλλαγές αποθηκεύονται αυτόματα ως <b>πρόχειρο</b>. Οι πελάτες βλέπουν μόνο ό,τι <b>δημοσιεύσεις</b>· το PDF βγαίνει αυτόματα στη δημοσίευση.</span></p>
      </header>

      {msg && (
        <p role="status" className="m-0 flex items-start justify-between gap-3 rounded-xl bg-eu-chip text-eu-ink px-4 py-3 text-[length:var(--fs-14)]">
          <span>{msg}</span>
          <button type="button" onClick={() => setMsg(null)} aria-label="Κλείσιμο" className="shrink-0 size-8 grid place-items-center rounded-full hover:bg-white"><X className="size-4" aria-hidden /></button>
        </p>
      )}

      {rows.length ? (
        <ul className="m-0 p-0 list-none grid gap-4 grid-cols-[repeat(auto-fill,minmax(19rem,1fr))]" data-help="katalogoi-lista">
          {rows.map((r) => {
            const [chip, chipLabel] = CHIP[r.status];
            return (
              <li key={r.key} className="rounded-2xl border border-eu-line bg-white overflow-hidden grid grid-rows-[auto_1fr]">
                <Link href={`/admin/katalogoi/${encodeURIComponent(r.key)}`} className="block focus-visible:outline-2 focus-visible:outline-eu-blue"><Cover r={r} /></Link>
                <div className="grid gap-2.5 p-3.5 content-start">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-bold text-[length:var(--fs-13)] ${chip}`}><span className="size-1.5 rounded-full bg-current" aria-hidden />{chipLabel}</span>
                    {(r.validFrom || r.validTo) && <span className="text-eu-muted text-[length:var(--fs-13)]">Ισχύει {date(r.validFrom) ?? "…"} – {date(r.validTo) ?? "…"}</span>}
                  </div>
                  <p className="m-0 text-eu-muted text-[length:var(--fs-13)]">
                    {r.publishedAt ? <>Δημοσιεύθηκε {dateTime(r.publishedAt)} · </> : null}Αλλαγή {dateTime(r.updatedAt)}
                  </p>
                  <div className="flex flex-wrap gap-1.5 pt-1 border-t border-eu-line-2">
                    <Link href={`/admin/katalogoi/${encodeURIComponent(r.key)}`} className="inline-flex items-center gap-1.5 rounded-lg border border-eu-line px-2.5 min-h-9 font-bold text-[length:var(--fs-13)] text-eu-ink-2 hover:border-eu-navy"><Pencil className="size-3.5" aria-hidden /> Επεξεργασία</Link>
                    {r.status !== "draft" && <a href={`/katalogos/${encodeURIComponent(r.key)}`} target="_blank" rel="noopener" className="inline-flex items-center gap-1.5 rounded-lg border border-eu-line px-2.5 min-h-9 font-bold text-[length:var(--fs-13)] text-eu-ink-2 hover:border-eu-navy"><ExternalLink className="size-3.5" aria-hidden /> Στο site</a>}
                    {r.pdf && <a href={r.pdf} target="_blank" rel="noopener" className="inline-flex items-center gap-1.5 rounded-lg border border-eu-line px-2.5 min-h-9 font-bold text-[length:var(--fs-13)] text-eu-ink-2 hover:border-eu-navy"><Download className="size-3.5" aria-hidden /> PDF</a>}
                    <button type="button" disabled={busy} onClick={() => act(() => duplicateIssueAction(r.key))} className="inline-flex items-center gap-1.5 rounded-lg border border-eu-line px-2.5 min-h-9 font-bold text-[length:var(--fs-13)] text-eu-ink-2 hover:border-eu-navy disabled:opacity-50"><Copy className="size-3.5" aria-hidden /> Αντιγραφή</button>
                    {canPublish && (r.status === "draft" || r.status === "changed" ? (
                      <button type="button" disabled={busy} onClick={() => act(() => publishIssueAction(r.key))} className="inline-flex items-center gap-1.5 rounded-lg bg-eu-navy text-white px-2.5 min-h-9 font-bold text-[length:var(--fs-13)] hover:bg-eu-blue disabled:opacity-50" data-help="katalogoi-dimosieysi">{busy ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Upload className="size-3.5" aria-hidden />} Δημοσίευση</button>
                    ) : r.status === "live" ? (
                      <button type="button" disabled={busy} onClick={() => { if (confirm("Να αποσυρθεί από το site; Το πρόχειρο μένει.")) act(() => unpublishIssueAction(r.key)); }} className="inline-flex items-center gap-1.5 rounded-lg border border-eu-line px-2.5 min-h-9 font-bold text-[length:var(--fs-13)] text-eu-ink-2 hover:border-eu-red hover:text-eu-red disabled:opacity-50">Απόσυρση</button>
                    ) : null)}
                    {r.status === "draft" && (
                      <button type="button" disabled={busy} onClick={() => { if (confirm(`Οριστική διαγραφή του «${r.title}»; Δεν αναιρείται.`)) act(() => deleteIssueAction(r.key)); }} aria-label="Διαγραφή" className="inline-flex items-center rounded-lg border border-eu-line px-2.5 min-h-9 text-eu-red hover:border-eu-red disabled:opacity-50"><Trash2 className="size-3.5" aria-hidden /></button>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <button type="button" onClick={() => setOpen(true)} className="grid justify-items-center gap-3 rounded-2xl border-2 border-dashed border-eu-line bg-white px-6 py-14 text-center hover:border-eu-navy">
          <BookOpen className="size-10 text-eu-blue" aria-hidden />
          <span className="font-heading font-bold text-eu-ink text-[length:var(--fs-20)]">Δεν υπάρχει ακόμη κατάλογος</span>
          <span className="text-eu-ink-3 text-[length:var(--fs-15)] max-w-[52ch]">Πάτα «Νέο τεύχος»: ξεκινάς με εξώφυλλο, μία εσωτερική σελίδα και οπισθόφυλλο, και σχεδιάζεις ελεύθερα — φόντα, κείμενα, εικόνες και προϊόντα με τις τιμές του καταστήματος.</span>
          <span className="inline-flex items-center gap-2 rounded-full bg-eu-navy text-white px-5 min-h-11 font-extrabold text-[length:var(--fs-15)]"><Plus className="size-4" aria-hidden /> Νέο τεύχος</span>
        </button>
      )}

      {open && (
        <div role="dialog" aria-modal="true" aria-label="Νέο τεύχος" className="fixed inset-0 z-50 grid place-items-center p-4">
          <button type="button" aria-label="Κλείσιμο" onClick={() => setOpen(false)} className="absolute inset-0 bg-eu-navy/60 backdrop-blur-sm" />
          <form
            className="relative w-full max-w-md grid gap-4 rounded-2xl bg-white p-5 shadow-xl"
            onSubmit={(e) => { e.preventDefault(); if (title.trim()) start(() => createIssueAction(title)); }}
          >
            <h3 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-20)]">Νέο τεύχος καταλόγου</h3>
            <label className="grid gap-1">
              <span className="font-bold text-eu-ink text-[length:var(--fs-14)]">Τίτλος</span>
              <input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder="π.χ. Χριστούγεννα 2026" className="w-full rounded-xl border-2 border-eu-line px-3 min-h-12 text-[length:var(--fs-16)] outline-none focus:border-eu-blue" />
              <span className="text-eu-muted text-[length:var(--fs-13)]">Φαίνεται στο εξώφυλλο και στη διεύθυνση — αλλάζει και μετά.</span>
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setOpen(false)} className="rounded-full border-2 border-eu-line px-4 min-h-11 font-bold text-[length:var(--fs-14)] hover:border-eu-navy">Άκυρο</button>
              <button type="submit" disabled={busy || !title.trim()} className="inline-flex items-center gap-2 rounded-full bg-eu-navy text-white px-5 min-h-11 font-extrabold text-[length:var(--fs-15)] hover:bg-eu-blue disabled:opacity-50">{busy && <Loader2 className="size-4 animate-spin" aria-hidden />} Δημιουργία</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
