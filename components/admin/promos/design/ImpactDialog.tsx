"use client";

import type { ReactNode } from "react";
import { ArrowRight, Check, FolderKanban, Loader2, MapPin } from "lucide-react";
import type { ZoneImpact } from "@/app/admin/(shell)/prosfores/banner-design/actions";
import { Modal, btn, btnPrimary } from "./ui";

const ST: Record<string, string> = { active: "Ενεργό", draft: "Πρόχειρο", paused: "Σε παύση" };
/**
 * Πριν από αποθήκευση που αγγίζει πολλά banners: ποια αλλάζουν και τι ακριβώς, ποια μένουν όπως είναι και γιατί.
 * Η αποθήκευση γίνεται μόνο με το κουμπί επιβεβαίωσης.
 */
export function ImpactDialog({ zones, title, confirm, onConfirm, onClose, busy, extra }: { zones: ZoneImpact[] | null; title: string; confirm: string; onConfirm: () => void; onClose: () => void; busy: boolean; extra?: ReactNode }) {
  const list = zones ?? [];
  const changing = list.filter((z) => z.rows.some((r) => r.kind === "change"));
  const live = changing.filter((z) => z.status === "active").length;
  return (
    <Modal open={!!zones} onClose={onClose} wide title={title}
      lead={changing.length ? <>Αλλάζουν <b>{changing.length}</b> από τα {list.length} banners που το ακολουθούν{live ? <>, <b className="text-eu-red">{live} είναι τώρα στο site</b> και η αλλαγή φαίνεται αμέσως</> : ""}.</> : "Κανένα banner δεν αλλάζει: όσα το ακολουθούν έχουν δικές τους τιμές σε αυτά τα props."}
      footer={<><button type="button" onClick={onClose} disabled={busy} className={btn}>Άκυρο</button>{extra}<button type="button" onClick={onConfirm} disabled={busy} className={btnPrimary}>{busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Check className="size-4" aria-hidden />}{confirm}</button></>}>
      <ul className="m-0 p-0 list-none grid gap-2">
        {list.map((z) => { const ch = z.rows.filter((r) => r.kind === "change"), keep = z.rows.filter((r) => r.kind !== "change"); return (
          <li key={z.id} className="grid gap-1.5 rounded-xl border border-eu-line p-3">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <b className="text-eu-ink text-[length:var(--fs-14)]">{z.title}</b>
              <span className="text-eu-muted text-[length:var(--fs-13)]">{z.slot}{z.campaign ? ` · ${z.campaign}` : ""} · {ST[z.status] ?? z.status}</span>
              <span className={`ml-auto rounded-full px-2 py-0.5 font-bold text-[length:var(--fs-12)] ${ch.length ? "bg-eu-green/10 text-eu-green" : "bg-eu-surface-2 text-eu-muted"}`}>{ch.length ? `Αλλάζει σε ${ch.length}` : "Μένει όπως είναι"}</span>
            </div>
            {ch.map((r) => <p key={r.path} className="m-0 flex flex-wrap items-center gap-x-2 text-[length:var(--fs-13)] text-eu-ink-2"><Check className="size-3.5 text-eu-green" aria-hidden /><b>{r.label}:</b><span className="[overflow-wrap:anywhere]">{r.from}</span><ArrowRight className="size-3.5 text-eu-muted" aria-hidden /><b className="text-eu-ink [overflow-wrap:anywhere]">{r.to}</b></p>)}
            {keep.map((r) => <p key={r.path} className="m-0 flex flex-wrap items-center gap-x-2 text-[length:var(--fs-13)] text-eu-muted">{r.kind === "own" ? <MapPin className="size-3.5" aria-hidden /> : <FolderKanban className="size-3.5" aria-hidden />}<b>{r.label}:</b> μένει {r.from} <span>({r.kind === "own" ? "το έχει αλλάξει το ίδιο το banner" : "το ορίζει η καμπάνια"})</span></p>)}
          </li>
        ); })}
      </ul>
    </Modal>
  );
}
