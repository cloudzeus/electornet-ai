"use client";
import { useId, useState } from "react";
import { CircleAlert, FileSpreadsheet, Loader2, Upload } from "lucide-react";
import { LABELS_EL, fmt, type ImportLabels } from "./labels.el";
import { BTN, di } from "./tokens";

/**
 * Το πλαίσιο ανεβάσματος: σύρσιμο ή επιλογή, έλεγχος κατάληξης και μεγέθους πριν φύγει οτιδήποτε. `onFile` καλείται μόνο με
 * έγκυρο αρχείο· `error` = μήνυμα του καλούντα (π.χ. αποτυχία ανάγνωσης στον server).
 */
export function FileDrop({ onFile, accept = [".xlsx", ".csv"], maxMb = 15, busy = false, fileName, error, labels = LABELS_EL }: {
  onFile: (file: File) => void; accept?: string[]; maxMb?: number; busy?: boolean; fileName?: string | null; error?: string | null; labels?: ImportLabels;
}) {
  const L = labels.drop, id = useId();
  const [local, setLocal] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const acceptText = accept.join(" ή ");
  const take = (f: File | undefined) => {
    if (!f || busy) return;
    if (!accept.some((a) => f.name.toLowerCase().endsWith(a.toLowerCase()))) return setLocal(fmt(L.wrongType, { accept: acceptText }));
    if (f.size > maxMb * 1024 * 1024) return setLocal(fmt(L.tooBig, { mb: maxMb }));
    setLocal(null); onFile(f);
  };
  const msg = local ?? error;
  return (
    <div className="grid gap-2 min-w-0">
      <label htmlFor={id}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); take(e.dataTransfer.files[0]); }}
        className={`flex flex-wrap items-center gap-5 rounded-[14px] border-2 border-dashed bg-background p-6 @max-2xl:px-4 @max-2xl:py-5 cursor-pointer transition-colors focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-[var(--di-accent,var(--primary))] min-w-0 ${over ? "border-[var(--di-accent,var(--primary))]" : "border-border hover:border-[var(--di-accent,var(--primary))]"} ${busy ? "cursor-progress" : ""}`}>
        <span className="grid place-items-center size-14 rounded-[14px] shrink-0" style={{ background: di.accentSoft, color: di.accentInk }}>
          {busy ? <Loader2 className="size-[26px] animate-spin motion-reduce:animate-none" aria-hidden /> : <Upload className="size-[26px]" aria-hidden />}
        </span>
        <span className="grid gap-1 min-w-0 flex-[1_1_280px]">
          <span className="font-semibold text-foreground text-[length:var(--fs-18)] [overflow-wrap:anywhere]">{busy ? L.busy : fileName ?? L.title}</span>
          <span className="text-muted-foreground text-[length:var(--fs-14)]">{fmt(L.hint, { accept: acceptText, mb: maxMb })}</span>
        </span>
        <span aria-hidden className={`${BTN} inline-flex items-center justify-center border border-border bg-background text-foreground hover:border-[var(--di-accent,var(--primary))] @max-2xl:w-full`}>
          <FileSpreadsheet className="size-[18px]" />{L.button}
        </span>
        <input id={id} type="file" accept={accept.join(",")} className="sr-only" disabled={busy} onChange={(e) => { take(e.target.files?.[0]); e.target.value = ""; }} />
      </label>
      {msg && <p role="alert" className="m-0 flex gap-2 items-start text-[length:var(--fs-14)] text-destructive"><CircleAlert className="size-4 shrink-0 mt-0.5" aria-hidden /><span className="min-w-0 [overflow-wrap:anywhere]">{msg}</span></p>}
    </div>
  );
}
