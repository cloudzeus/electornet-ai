"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type DragEvent } from "react";
import { Check, ChevronRight, Download, FileSearch, FileUp, Images, Link2, Loader2, Send, Trash2 } from "lucide-react";
import { addLink, removeFile, submit, testLink } from "@/app/promitheftes/actions";
import { btn, Card, focusRing, Meter } from "@/components/synergaton/ui";
import { inputCls, ProgressLine } from "@/components/synergaton/wizard";
import { ACCEPT, FILE_MB, KIND_LABEL, mb, needText, photosText, products, TYPES_TEXT, type Need, type NeedKind } from "@/lib/suppliers/core";
import { PHOTO_MB } from "@/lib/suppliers/photo-core";
import type { PhotoCounts } from "@/lib/suppliers/photos";
import { KIND_ICON } from "@/components/admin/promithies/ui";
import { dropped, PhotoButtons, UploadResult, UploadState, usePhotoUpload } from "./PhotoDrop";

export interface PortalFile { id: string; kind: string; name: string; size: number | null; url: string | null; byName: string; mine: boolean; /** προϊόντα, όταν βγήκε από έλεγχο */ rows: number | null }
export interface PortalTest { id: string; kind: string; name: string; sheet: string | null; total: number; ready: number; sent: number }
const ASK: Record<NeedKind, string> = { prices: "Ανεβάστε τον τιμοκατάλογο", photos: "", content: "Ανεβάστε το αρχείο", new: "Ανεβάστε λίστα ή κατάλογο" };
const TIP: Record<NeedKind, string> = {
  prices: "Το δικό σας Excel ή XML, όπως είναι. Σας δείχνουμε τι καταλάβαμε και πώς θα φαίνονται τα προϊόντα, πριν μας το στείλετε.",
  photos: "Ολόκληρο φάκελο ή ZIP, όσο μεγάλος κι αν είναι. Βρίσκουμε μόνοι μας σε ποιο προϊόν πάει η καθεμία.",
  content: "Κατεβάστε το Excel μας με τα προϊόντα σας ήδη γραμμένα. Κίτρινα είναι μόνο όσα λείπουν.",
  new: "Κωδικοί σας που λείπουν από τη γκάμα μας ή μοντέλα που έρχονται. Τα βλέπουμε για τα καταστήματά μας και για το euronics.gr. Αρκεί μια λίστα με κωδικό, όνομα και τιμή, ή ο κατάλογος που έχετε έτοιμο.",
};

/** Excel, CSV και XML περνούν πρώτα από έλεγχο· τα υπόλοιπα μπαίνουν κατευθείαν στο αίτημα. */
const CHECKED = /\.(xlsx|csv|xml)$/i;
type Up = { id?: string; error?: string; plain?: boolean };
/** Ένα αρχείο τη φορά, με πρόοδο (το fetch δεν δίνει πρόοδο ανεβάσματος). */
const upload = (to: "files" | "dokimi", requestId: string, kind: string, file: File, onPct: (n: number) => void) => new Promise<Up>((resolve) => {
  const x = new XMLHttpRequest(), body = new FormData();
  body.set("requestId", requestId); body.set("kind", kind); body.set("file", file);
  x.upload.onprogress = (e) => { if (e.lengthComputable) onPct(Math.round((e.loaded / e.total) * 100)); };
  x.onload = () => { let r: Up = {}; try { r = JSON.parse(x.responseText); } catch {} resolve(x.status === 200 ? { id: r.id } : { error: r.error || "Δεν ανέβηκε. Δοκιμάστε ξανά.", plain: r.plain }); };
  x.onerror = () => resolve({ error: "Κόπηκε η σύνδεση. Δοκιμάστε ξανά." });
  x.open("POST", `/api/promitheftes/${to}`); x.send(body);
});

function NeedRow({ requestId, base, need, files, tests, photos, canUpload }: { requestId: string; base: string; need: Need; files: PortalFile[]; tests: PortalTest[]; photos: PhotoCounts; canUpload: boolean }) {
  const pics = need.kind === "photos", board = `${base}/aitima/${requestId}/fotografies`, given = pics ? photos.new + photos.sent + photos.used + photos.rejected : 0;
  const router = useRouter(), input = useRef<HTMLInputElement>(null), Icon = KIND_ICON[need.kind];
  const [up, setUp] = useState<{ name: string; pct: number } | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [plain, setPlain] = useState<File[]>([]);
  const [over, setOver] = useState(false);
  const [url, setUrl] = useState<string | null>(null), [keep, setKeep] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const send = async (list: File[], check = true) => {
    if (!list.length || up) return;
    const bad: string[] = [], unread: File[] = [], opened: string[] = [];
    for (const f of list) {
      if (f.size > FILE_MB * 1024 * 1024) { bad.push(`«${f.name}»: ξεπερνά τα ${FILE_MB} MB. Στείλτε μας σύνδεσμο.`); continue; }
      setUp({ name: f.name, pct: 0 });
      const r = await upload(check && CHECKED.test(f.name) ? "dokimi" : "files", requestId, need.kind, f, (pct) => setUp({ name: f.name, pct }));
      if (r.error) bad.push(`«${f.name}»: ${r.error}`);
      if (r.plain) unread.push(f);
      if (r.id) opened.push(r.id);
    }
    if (input.current) input.current.value = "";
    if (opened.length === 1 && list.length === 1) return router.push(`${base}/aitima/${requestId}/dokimi/${opened[0]}`); // η μπάρα μένει μέχρι να ανοίξει
    setUp(null); setErrors(bad); setPlain(unread);
    router.refresh();
  };
  const shots = usePhotoUpload(requestId, { done: (r) => (r.added || r.dup ? router.push(board) : router.refresh()), docs: (l) => void send(l) });
  const drop = (e: DragEvent) => { e.preventDefault(); setOver(false); if (pics) void shots.take(dropped(e.dataTransfer)); else void send([...e.dataTransfer.files]); };
  const link = (u: string, asIs: boolean) => start(async () => {
    setKeep(null); setErrors([]);
    if (!asIs) {
      const r = await testLink(requestId, need.kind, u);
      if (r.ok) return router.push(`${base}/aitima/${requestId}/dokimi/${r.id}`);
      setErrors([r.error]);
      if (r.plain) setKeep(u);
      return;
    }
    const r = await addLink(requestId, need.kind, u);
    if (r.ok) setUrl(null); else setErrors([r.error]);
  });
  const drag = canUpload ? { onDragOver: (e: DragEvent) => { e.preventDefault(); setOver(true); }, onDragLeave: () => setOver(false), onDrop: drop } : {};
  return (
    <section {...drag} aria-label={KIND_LABEL[need.kind]} className={`grid gap-4 border-b border-eu-line p-4 last:border-b-0 sm:p-4 ${over ? "bg-eu-chip" : ""}`}>
      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4">
        <Icon className="mt-0.5 size-6 text-eu-blue" aria-hidden />
        <div className="grid gap-1">
          <h2 className="m-0 font-heading font-extrabold text-eu-ink text-[length:var(--fs-20)] leading-snug">{needText(need)}</h2>
          {canUpload && <p className="m-0 max-w-[65ch] text-eu-ink-3 text-[length:var(--fs-15)]">{TIP[need.kind]}</p>}
        </div>
      </div>
      {given > 0 && <Link href={board} className={`grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-xl border p-3 ${focusRing} ${photos.new ? "border-[#cfdaf0] bg-eu-chip hover:border-eu-blue" : "border-[#c4e2cf] bg-[#e8f4ec] hover:border-eu-green"}`}>
        {photos.new ? <Images className="size-5 text-eu-blue" aria-hidden /> : <Check className="size-5 text-eu-green" aria-hidden />}
        <span className="min-w-0"><b className="block text-eu-ink text-[length:var(--fs-15)]">{photosText(given)}</b><span className="text-eu-ink-2 text-[length:var(--fs-14)]">{[photos.new ? `${photos.new === 1 ? "1 δεν έχει" : `${photos.new.toLocaleString("el-GR")} δεν έχουν`} σταλεί ακόμη` : "Τις έχετε στείλει", photos.rejected ? `${photos.rejected === 1 ? "1 δεν μπήκε" : `${photos.rejected.toLocaleString("el-GR")} δεν μπήκαν`}, δείτε γιατί` : ""].filter(Boolean).join(". ")}</span></span>
        <ChevronRight className="size-5 text-eu-blue" aria-hidden />
      </Link>}
      {files.length > 0 && <ul className="m-0 grid list-none gap-2 p-0">{files.map((f) => (
        <li key={f.id} className="flex items-center gap-3 rounded-xl bg-[#e8f4ec] py-1 pl-3 pr-1">
          <Check className="size-5 shrink-0 text-eu-green" aria-hidden />
          <div className="min-w-0 flex-1 py-1.5"><p className="m-0 break-words font-bold text-eu-ink text-[length:var(--fs-15)]">{f.name}</p><p className="m-0 break-all text-eu-ink-3 text-[length:var(--fs-14)]">{[f.url ?? (f.rows ? products(f.rows) : f.size ? mb(f.size) : null), f.byName].filter(Boolean).join(", ")}</p></div>
          {canUpload && f.mine && <button type="button" disabled={busy} onClick={() => start(async () => { const r = await removeFile(f.id); setErrors(r.ok ? [] : [r.error]); })} className={btn("ghost", "sm")} aria-label={`Αφαίρεση: ${f.name}`}><Trash2 className="size-5" aria-hidden /></button>}
        </li>
      ))}</ul>}
      {tests.length > 0 && <ul className="m-0 grid list-none gap-2 p-0">{tests.map((t) => (
        <li key={t.id}><Link href={`${base}/aitima/${requestId}/dokimi/${t.id}`} className={`grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-xl border border-[#cfdaf0] bg-eu-chip p-3 hover:border-eu-blue ${focusRing}`}>
          <FileSearch className="size-5 text-eu-blue" aria-hidden />
          <span className="grid min-w-0 gap-1.5"><b className="break-words text-eu-ink text-[length:var(--fs-15)]">{t.name}{t.sheet ? `, «${t.sheet}»` : ""}</b>{t.total > 0 && <Meter size="sm" value={t.ready} max={t.total} tone={t.ready === t.total ? "good" : "blue"} label={`${t.ready} από ${t.total} έτοιμα`} />}<span className="text-eu-ink-2 text-[length:var(--fs-14)]">{t.total ? `${t.ready.toLocaleString("el-GR")} από τα ${t.total.toLocaleString("el-GR")} έτοιμα${t.sent ? `, στείλατε ${t.sent.toLocaleString("el-GR")}` : ". Δεν έχει σταλεί ακόμη"}` : "Δεν βρήκαμε προϊόντα. Δείτε τι χρειάζεται"}</span></span>
          <ChevronRight className="size-5 text-eu-blue" aria-hidden />
        </Link></li>
      ))}</ul>}
      {canUpload && (
        <div className="grid gap-3">
          <input ref={input} type="file" multiple accept={ACCEPT} aria-label={ASK[need.kind]} tabIndex={-1} className="sr-only" onChange={(e) => void send([...(e.target.files ?? [])])} />
          {shots.at ? <UploadState up={shots} /> : up ? <div role="status" className="grid gap-2"><p className="m-0 flex items-center gap-2 break-all font-bold text-eu-ink text-[length:var(--fs-15)]"><Loader2 className="size-4 shrink-0 animate-spin" aria-hidden />{up.pct < 100 ? `Ανεβαίνει: ${up.name}, ${up.pct}%` : `Διαβάζουμε: ${up.name}`}</p><ProgressLine pct={up.pct} /></div> : (
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
              {pics ? <PhotoButtons up={shots} primary={!given && !files.length} /> : <button type="button" onClick={() => input.current?.click()} className={btn(files.length || tests.length ? "secondary" : "primary")}><FileUp className="size-5" aria-hidden />{files.length || tests.length ? "Προσθέστε κι άλλο" : ASK[need.kind]}</button>}
              {!pics && need.kind !== "new" && <a href={`/api/promitheftes/excel?id=${requestId}`} className={btn("ghost")}><Download className="size-5" aria-hidden />Excel με τα προϊόντα σας</a>}
              <button type="button" aria-expanded={url !== null} onClick={() => setUrl(url === null ? "" : null)} className={btn("ghost")}><Link2 className="size-5" aria-hidden />Στείλτε σύνδεσμο</button>
            </div>
          )}
          {url !== null && <form className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end" onSubmit={(e) => { e.preventDefault(); link(url, pics); }}>
            <label className="grid gap-1.5 font-bold text-eu-ink text-[length:var(--fs-15)]">{pics ? "Σύνδεσμος για τον φάκελό σας" : "Διεύθυνση του XML ή του αρχείου"}<input type="url" inputMode="url" required autoFocus value={url} onChange={(e) => { setUrl(e.target.value); setKeep(null); }} placeholder="https://" className={inputCls()} /></label>
            <button type="submit" disabled={busy} className={btn("secondary", "lg")}>{busy && <Loader2 className="size-4 animate-spin" aria-hidden />}{pics ? "Προσθήκη" : busy ? "Το διαβάζουμε" : "Δοκιμή"}</button>
            <p className="m-0 text-eu-ink-3 text-[length:var(--fs-14)] sm:col-span-2">{pics ? "Πρέπει να ανοίγει χωρίς κωδικό. Δοκιμάστε τον σε ανώνυμο παράθυρο." : "Τη διαβάζουμε αμέσως και σας δείχνουμε τι καταλάβαμε. Πρέπει να ανοίγει χωρίς κωδικό."}</p>
          </form>}
        </div>
      )}
      {errors.length > 0 && <div role="alert" className="grid gap-1 font-bold text-[#b3261e] text-[length:var(--fs-15)]">{errors.map((e) => <p key={e} className="m-0 break-words">{e}</p>)}</div>}
      {pics && <UploadResult r={shots.result} />}
      {keep && <button type="button" disabled={busy} onClick={() => link(keep, true)} className={`${btn("secondary")} justify-self-start`}><Link2 className="size-5" aria-hidden />Στείλτε τον ως απλό σύνδεσμο</button>}
      {plain.length > 0 && !up && <button type="button" onClick={() => { const l = plain; setPlain([]); void send(l, false); }} className={`${btn("secondary")} justify-self-start`}><Send className="size-5" aria-hidden />Στείλτε το χωρίς έλεγχο</button>}
    </section>
  );
}

/** Ό,τι ζητάμε, με το ανέβασμα δίπλα του, και στο τέλος μία «Υποβολή». */
export function RequestBox({ id, base, needs, files, tests, photos, canUpload, sent, fresh }: { id: string; base: string; needs: Need[]; files: PortalFile[]; tests: PortalTest[]; photos: PhotoCounts; canUpload: boolean; sent: boolean; /** αρχεία που δεν μας έχει στείλει ακόμη */ fresh: number }) {
  const [note, setNote] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, start] = useTransition();
  return (
    <Card as="div" className="overflow-hidden">
      {needs.map((n) => <NeedRow key={n.kind} requestId={id} base={base} need={n} files={files.filter((f) => f.kind === n.kind)} tests={tests.filter((t) => t.kind === n.kind)} photos={photos} canUpload={canUpload} />)}
      {canUpload && <p className="m-0 border-t border-eu-line px-4 py-3 text-eu-ink-3 text-[length:var(--fs-14)] sm:px-6">Δεχόμαστε {TYPES_TEXT}, έως {FILE_MB} MB το καθένα. Οι φωτογραφίες έως {PHOTO_MB} MB η μία.</p>}
      {canUpload && (!sent || fresh > 0) && (
        <form className="grid gap-3 border-t border-eu-line bg-eu-chip p-4 sm:p-4" onSubmit={(e) => { e.preventDefault(); start(async () => { setErr(null); const r = await submit(id, note); if (r.ok) setNote(""); else setErr(r.error); }); }}>
          <label className="grid gap-1.5 font-bold text-eu-ink text-[length:var(--fs-15)]">Θέλετε να μας πείτε κάτι; (προαιρετικό)<textarea rows={2} maxLength={4000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="π.χ. Οι τιμές ισχύουν από 1 Ιανουαρίου." className={`${inputCls()} py-3`} /></label>
          {err && <p role="alert" className="m-0 font-bold text-[#b3261e] text-[length:var(--fs-15)]">{err}</p>}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
            <button type="submit" disabled={busy || (!fresh && !note.trim())} className={btn("primary", "lg")}>{busy ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <Send className="size-5" aria-hidden />}Υποβολή στην Euronics</button>
            <p className="m-0 text-eu-ink-2 text-[length:var(--fs-15)]">{fresh ? `Θα μας στείλετε ${fresh === 1 ? "1 αρχείο" : `${fresh} αρχεία`}.` : photos.new ? "Τις φωτογραφίες τις στέλνετε από τη σελίδα τους." : tests.some((t) => t.ready > t.sent) ? "Τα έτοιμα προϊόντα τα στέλνετε μέσα από τον έλεγχο του αρχείου." : "Ανεβάστε πρώτα ένα αρχείο ή γράψτε μας τι ισχύει."}</p>
          </div>
        </form>
      )}
    </Card>
  );
}
