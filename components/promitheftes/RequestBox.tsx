"use client";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type DragEvent } from "react";
import { Check, Download, FileUp, Link2, Loader2, Send, Trash2 } from "lucide-react";
import { addLink, removeFile, submit } from "@/app/promitheftes/actions";
import { btn, Card } from "@/components/synergaton/ui";
import { inputCls, ProgressLine } from "@/components/synergaton/wizard";
import { ACCEPT, FILE_MB, KIND_LABEL, mb, needText, TYPES_TEXT, type Need, type NeedKind } from "@/lib/suppliers/core";
import { KIND_ICON } from "@/components/admin/promithies/ui";

export interface PortalFile { id: string; kind: string; name: string; size: number | null; url: string | null; byName: string; mine: boolean }
const ASK: Record<NeedKind, string> = { prices: "Ανεβάστε τον τιμοκατάλογο", photos: "Ανεβάστε φωτογραφίες ή ZIP", content: "Ανεβάστε το αρχείο" };
const TIP: Record<NeedKind, string> = {
  prices: "Το δικό σας Excel, όπως είναι. Χρειαζόμαστε barcode ή κωδικό μοντέλου, χονδρική, λιανική με ΦΠΑ και διαθεσιμότητα.",
  photos: "Ονομάστε τις με το barcode ή το μοντέλο. Αν ξεπερνούν τα 15 MB, στείλτε σύνδεσμο.",
  content: "Κατεβάστε το Excel μας με τα προϊόντα σας ήδη γραμμένα. Κίτρινα είναι μόνο όσα λείπουν.",
};

/** Ένα αρχείο τη φορά, με πρόοδο (το fetch δεν δίνει πρόοδο ανεβάσματος). */
const upload = (requestId: string, kind: string, file: File, onPct: (n: number) => void) => new Promise<string | null>((resolve) => {
  const x = new XMLHttpRequest(), body = new FormData();
  body.set("requestId", requestId); body.set("kind", kind); body.set("file", file);
  x.upload.onprogress = (e) => { if (e.lengthComputable) onPct(Math.round((e.loaded / e.total) * 100)); };
  x.onload = () => { if (x.status === 200) return resolve(null); let m = ""; try { m = JSON.parse(x.responseText).error; } catch {} resolve(m || "Δεν ανέβηκε. Δοκιμάστε ξανά."); };
  x.onerror = () => resolve("Κόπηκε η σύνδεση. Δοκιμάστε ξανά.");
  x.open("POST", "/api/promitheftes/files"); x.send(body);
});

function NeedRow({ requestId, need, files, canUpload }: { requestId: string; need: Need; files: PortalFile[]; canUpload: boolean }) {
  const router = useRouter(), input = useRef<HTMLInputElement>(null), Icon = KIND_ICON[need.kind];
  const [up, setUp] = useState<{ name: string; pct: number } | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [over, setOver] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const send = async (list: File[]) => {
    if (!list.length || up) return;
    const bad: string[] = [];
    for (const f of list) {
      if (f.size > FILE_MB * 1024 * 1024) { bad.push(`«${f.name}»: ξεπερνά τα ${FILE_MB} MB. Στείλτε μας σύνδεσμο.`); continue; }
      setUp({ name: f.name, pct: 0 });
      const e = await upload(requestId, need.kind, f, (pct) => setUp({ name: f.name, pct }));
      if (e) bad.push(`«${f.name}»: ${e}`);
    }
    setUp(null); setErrors(bad);
    if (input.current) input.current.value = "";
    router.refresh();
  };
  const drop = (e: DragEvent) => { e.preventDefault(); setOver(false); void send([...e.dataTransfer.files]); };
  const drag = canUpload ? { onDragOver: (e: DragEvent) => { e.preventDefault(); setOver(true); }, onDragLeave: () => setOver(false), onDrop: drop } : {};
  return (
    <section {...drag} aria-label={KIND_LABEL[need.kind]} className={`grid gap-4 border-b border-eu-line p-4 last:border-b-0 sm:p-6 ${over ? "bg-eu-chip" : ""}`}>
      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4">
        <Icon className="mt-0.5 size-6 text-eu-blue" aria-hidden />
        <div className="grid gap-1">
          <h2 className="m-0 font-heading font-extrabold text-eu-ink text-[length:var(--fs-20)] leading-snug">{needText(need)}</h2>
          {canUpload && <p className="m-0 max-w-[65ch] text-eu-ink-3 text-[length:var(--fs-15)]">{TIP[need.kind]}</p>}
        </div>
      </div>
      {files.length > 0 && <ul className="m-0 grid list-none gap-2 p-0">{files.map((f) => (
        <li key={f.id} className="flex items-center gap-3 rounded-xl bg-[#e8f4ec] py-1 pl-3 pr-1">
          <Check className="size-5 shrink-0 text-eu-green" aria-hidden />
          <div className="min-w-0 flex-1 py-1.5"><p className="m-0 break-words font-bold text-eu-ink text-[length:var(--fs-15)]">{f.name}</p><p className="m-0 break-all text-eu-ink-3 text-[length:var(--fs-14)]">{[f.url ?? (f.size ? mb(f.size) : null), f.byName].filter(Boolean).join(", ")}</p></div>
          {canUpload && f.mine && <button type="button" disabled={busy} onClick={() => start(async () => { const r = await removeFile(f.id); setErrors(r.ok ? [] : [r.error]); })} className={btn("ghost", "sm")} aria-label={`Αφαίρεση: ${f.name}`}><Trash2 className="size-5" aria-hidden /></button>}
        </li>
      ))}</ul>}
      {canUpload && (
        <div className="grid gap-3">
          <input ref={input} type="file" multiple accept={ACCEPT} aria-label={ASK[need.kind]} tabIndex={-1} className="sr-only" onChange={(e) => void send([...(e.target.files ?? [])])} />
          {up ? <div role="status" className="grid gap-2"><p className="m-0 flex items-center gap-2 break-all font-bold text-eu-ink text-[length:var(--fs-15)]"><Loader2 className="size-4 shrink-0 animate-spin" aria-hidden />Ανεβαίνει: {up.name}, {up.pct}%</p><ProgressLine pct={up.pct} /></div> : (
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
              <button type="button" onClick={() => input.current?.click()} className={btn(files.length ? "secondary" : "primary")}><FileUp className="size-5" aria-hidden />{files.length ? "Προσθέστε κι άλλο" : ASK[need.kind]}</button>
              {need.kind !== "photos" && <a href={`/api/promitheftes/excel?id=${requestId}`} className={btn("ghost")}><Download className="size-5" aria-hidden />Excel με τα προϊόντα σας</a>}
              <button type="button" aria-expanded={url !== null} onClick={() => setUrl(url === null ? "" : null)} className={btn("ghost")}><Link2 className="size-5" aria-hidden />Στείλτε σύνδεσμο</button>
            </div>
          )}
          {url !== null && <form className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end" onSubmit={(e) => { e.preventDefault(); start(async () => { const r = await addLink(requestId, need.kind, url); if (r.ok) { setUrl(null); setErrors([]); } else setErrors([r.error]); }); }}>
            <label className="grid gap-1.5 font-bold text-eu-ink text-[length:var(--fs-15)]">Σύνδεσμος για XML, φάκελο ή αρχείο<input type="url" inputMode="url" required autoFocus value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://" className={inputCls()} /></label>
            <button type="submit" disabled={busy} className={btn("secondary", "lg")}>{busy && <Loader2 className="size-4 animate-spin" aria-hidden />}Προσθήκη</button>
            <p className="m-0 text-eu-ink-3 text-[length:var(--fs-14)] sm:col-span-2">Πρέπει να ανοίγει χωρίς κωδικό. Δοκιμάστε τον σε ανώνυμο παράθυρο.</p>
          </form>}
        </div>
      )}
      {errors.length > 0 && <div role="alert" className="grid gap-1 font-bold text-[#b3261e] text-[length:var(--fs-15)]">{errors.map((e) => <p key={e} className="m-0 break-words">{e}</p>)}</div>}
    </section>
  );
}

/** Ό,τι ζητάμε, με το ανέβασμα δίπλα του, και στο τέλος μία «Υποβολή». */
export function RequestBox({ id, needs, files, canUpload, sent, fresh }: { id: string; needs: Need[]; files: PortalFile[]; canUpload: boolean; sent: boolean; /** αρχεία που δεν μας έχει στείλει ακόμη */ fresh: number }) {
  const [note, setNote] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, start] = useTransition();
  return (
    <Card as="div" className="overflow-hidden">
      {needs.map((n) => <NeedRow key={n.kind} requestId={id} need={n} files={files.filter((f) => f.kind === n.kind)} canUpload={canUpload} />)}
      {canUpload && <p className="m-0 border-t border-eu-line px-4 py-3 text-eu-ink-3 text-[length:var(--fs-14)] sm:px-6">Δεχόμαστε {TYPES_TEXT}, έως {FILE_MB} MB το καθένα.</p>}
      {canUpload && (!sent || fresh > 0) && (
        <form className="grid gap-3 border-t border-eu-line bg-eu-chip p-4 sm:p-6" onSubmit={(e) => { e.preventDefault(); start(async () => { setErr(null); const r = await submit(id, note); if (r.ok) setNote(""); else setErr(r.error); }); }}>
          <label className="grid gap-1.5 font-bold text-eu-ink text-[length:var(--fs-15)]">Θέλετε να μας πείτε κάτι; (προαιρετικό)<textarea rows={2} maxLength={4000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="π.χ. Οι τιμές ισχύουν από 1 Ιανουαρίου." className={`${inputCls()} py-3`} /></label>
          {err && <p role="alert" className="m-0 font-bold text-[#b3261e] text-[length:var(--fs-15)]">{err}</p>}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
            <button type="submit" disabled={busy || (!fresh && !note.trim())} className={btn("primary", "lg")}>{busy ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <Send className="size-5" aria-hidden />}Υποβολή στην Euronics</button>
            <p className="m-0 text-eu-ink-2 text-[length:var(--fs-15)]">{fresh ? `Θα μας στείλετε ${fresh === 1 ? "1 αρχείο" : `${fresh} αρχεία`}.` : "Ανεβάστε πρώτα ένα αρχείο ή γράψτε μας τι ισχύει."}</p>
          </div>
        </form>
      )}
    </Card>
  );
}
