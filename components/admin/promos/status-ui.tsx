"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { Check, TriangleAlert } from "lucide-react";

/** Κοινά κομμάτια της οθόνης κατάστασης καμπάνιας (CampaignStatus, CampaignHome): κλάσεις, λαμπάκι, έλεγχος κειμένου. */
export const card = "rounded-xl border border-eu-line bg-white min-w-0";
export const secH = "flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-3 border-b border-eu-line-2";
export const h3 = "m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-16)]";
export const btn = "inline-flex items-center justify-center gap-1.5 rounded-full border border-eu-line bg-white text-eu-ink-2 font-bold text-[length:var(--fs-13)] px-3.5 min-h-9 whitespace-nowrap cursor-pointer hover:border-eu-navy hover:text-eu-navy disabled:opacity-45 disabled:cursor-default";
export const btnPri = "inline-flex items-center justify-center gap-1.5 rounded-full border border-eu-navy bg-eu-navy text-white font-bold text-[length:var(--fs-13)] px-3.5 min-h-9 whitespace-nowrap cursor-pointer hover:bg-eu-blue disabled:opacity-45 disabled:cursor-default";
export const field = "w-full min-w-0 rounded-lg border border-eu-line bg-white px-3 min-h-10 text-[length:var(--fs-14)] font-normal outline-none focus:border-eu-blue";

export const btnDanger = "inline-flex items-center justify-center gap-1.5 rounded-full border border-eu-red bg-eu-red text-white font-bold text-[length:var(--fs-13)] px-3.5 min-h-9 whitespace-nowrap cursor-pointer hover:brightness-90 disabled:opacity-45 disabled:cursor-default";

/** Μικρό παράθυρο επιβεβαίωσης πριν από κάτι που ο πελάτης θα δει αμέσως. Κλείνει με Esc, με κλικ έξω ή με τα κουμπιά του. */
export function ConfirmDialog({ open, title, children, onClose }: { open: boolean; title: string; children: ReactNode; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; if (!d) return; if (open && !d.open) d.showModal(); if (!open && d.open) d.close(); }, [open]);
  return (
    <dialog ref={ref} onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose(); }} aria-labelledby="cd-title" className="m-auto w-[min(34rem,calc(100vw-3rem))] rounded-2xl p-0 bg-white backdrop:bg-eu-ink/55 shadow-[var(--shadow-overlay)]">
      {open && (
        <div className="grid gap-4 p-6">
          <h3 id="cd-title" className="m-0 flex items-start gap-3 font-heading font-bold text-eu-ink text-[length:var(--fs-18)] leading-snug"><TriangleAlert className="size-6 shrink-0 text-eu-red" aria-hidden />{title}</h3>
          {children}
        </div>
      )}
    </dialog>
  );
}

/** Λαμπάκι: αναμμένο = ο πελάτης το βλέπει. Πάντα με λέξη δίπλα. */
export function Lamp({ on, warn }: { on?: boolean; warn?: boolean }) {
  return <i aria-hidden className={`size-2.5 shrink-0 rounded-full border-2 ${on ? "border-eu-green bg-eu-green ring-[3px] ring-eu-green/15" : warn ? "border-eu-amber" : "border-eu-muted"}`} />;
}
export function TextCheckChip({ issues, isImage, onFix }: { issues: string[]; isImage: boolean; onFix?: () => void }) {
  if (!issues.length) return <span className="inline-flex items-center gap-1.5 text-eu-ink-3 text-[length:var(--fs-13)]"><Check className="size-4 shrink-0 text-eu-green" aria-hidden />{isImage ? "Έτοιμη εικόνα, δες τη με το μάτι" : "Συμφωνεί με την καμπάνια"}</span>;
  return (
    <span className="inline-flex items-start gap-2 rounded-lg border border-eu-amber/40 bg-eu-amber/10 px-2 py-1 text-eu-ink-2 text-[length:var(--fs-13)] leading-snug max-w-[22rem]">
      <TriangleAlert className="size-4 shrink-0 mt-0.5 text-eu-amber" aria-hidden />
      <span>{issues.join(". ")}.{onFix && <> <button type="button" onClick={onFix} className="font-bold underline cursor-pointer hover:text-eu-blue">Διόρθωση</button></>}</span>
    </span>
  );
}
