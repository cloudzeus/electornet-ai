"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AlertTriangle, ArrowDown, ArrowLeft, ArrowUp, Check, CircleAlert, CircleCheck, Eye, Film, Images, ImagePlus, Loader2, Package, Plus, Quote, Trash2, Type, Undo2, X, type LucideIcon } from "lucide-react";
import { BLOCK_LABEL, HEADER_LABEL, PHOTO_LAYOUTS, TEMPLATES, checkPost, postState, youtubeId, type BlogBlock, type BlogHeader, type BlogImage, type BlogTemplate, type BlogVideo, type Issue, type PhotoLayout, type PostInput } from "@/lib/blog/model";
import { deletePostAction, savePostAction } from "@/app/admin/(shell)/blog/actions";
import type { PickProduct } from "@/app/admin/(shell)/cms/brand-stores/actions";
import { Area, DateTime, MediaUrl, Txt } from "@/components/admin/cms/brand/fields";
import { MediaPickerDialog } from "@/components/admin/media/MediaPicker";
import { ProductList } from "@/components/admin/cms/brand/ProductPicker";
import { SelectField, StatusPill, inputCls } from "@/components/admin/settings/ui";
import { slugify } from "@/lib/slug";
import { RichText } from "./RichText";

const ICON: Record<BlogBlock["type"], LucideIcon> = { text: Type, photos: Images, video: Film, products: Package, quote: Quote };
const ADD_HELP: Record<BlogBlock["type"], string> = { text: "Παράγραφοι, τίτλοι, λίστες", photos: "Μία ή πολλές, σε διάταξη", video: "Από τη βιβλιοθήκη ή YouTube", products: "Κάρτες προϊόντων του καταστήματος", quote: "Μια φράση που ξεχωρίζει" };
const uid = () => `b${Math.random().toString(36).slice(2, 9)}`;
const blank = (type: BlogBlock["type"]): BlogBlock =>
  type === "text" ? { id: uid(), type, doc: { type: "doc", content: [{ type: "paragraph" }] } }
  : type === "photos" ? { id: uid(), type, layout: "single", images: [] }
  : type === "video" ? { id: uid(), type, source: "library", src: "" }
  : type === "products" ? { id: uid(), type, productIds: [] }
  : { id: uid(), type, text: "" };
const clock = new Intl.DateTimeFormat("el-GR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Athens" });
const longDate = new Intl.DateTimeFormat("el-GR", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Athens" });

function Seg<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string; title?: string }[]; onChange: (v: T) => void }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1 rounded-xl bg-eu-surface p-1">
      {options.map((o) => <button key={o.value} type="button" aria-pressed={o.value === value} title={o.title} onClick={() => onChange(o.value)} className={`flex-1 rounded-lg px-2.5 min-h-9 font-bold text-[length:var(--fs-13)] whitespace-nowrap ${o.value === value ? "bg-white text-eu-navy shadow-sm" : "text-eu-ink-3 hover:text-eu-navy"}`}>{o.label}</button>)}
    </div>
  );
}

function Card({ title, help, children, dataHelp, aside }: { title: string; help?: ReactNode; children: ReactNode; dataHelp?: string; aside?: ReactNode }) {
  return (
    <section data-help={dataHelp} className="@container rounded-xl border border-eu-line bg-white p-4 grid gap-3 min-w-0">
      <div className="grid gap-0.5">
        <div className="flex items-center justify-between gap-2"><h3 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-15)]">{title}</h3>{aside}</div>
        {help && <p className="m-0 text-eu-ink-3 text-[length:var(--fs-13)] leading-snug">{help}</p>}
      </div>
      {children}
    </section>
  );
}

/** Λίστα φωτογραφιών με περιγραφή (alt) και λεζάντα· προσθήκη από τη βιβλιοθήκη. */
function ImagesField({ images, onChange, max, captions = true }: { images: BlogImage[]; onChange: (v: BlogImage[]) => void; max: number; captions?: boolean }) {
  const [open, setOpen] = useState<number | "add" | null>(null);
  const set = (i: number, patch: Partial<BlogImage>) => onChange(images.map((x, k) => (k === i ? { ...x, ...patch } : x)));
  const move = (i: number, d: number) => { const x = [...images]; [x[i], x[i + d]] = [x[i + d], x[i]]; onChange(x); };
  return (
    <div className="grid gap-2 min-w-0">
      {images.map((im, i) => (
        <div key={`${im.src}-${i}`} className="grid grid-cols-[5.5rem_minmax(0,1fr)_auto] gap-2.5 items-start rounded-xl border border-eu-line-2 bg-eu-surface/40 p-2">
          <button type="button" onClick={() => setOpen(i)} title="Αλλαγή φωτογραφίας" className="relative rounded-lg overflow-hidden border border-eu-line bg-white">
            {/* eslint-disable-next-line @next/next/no-img-element -- μικρογραφία */}
            <img src={im.src} alt="" className="block w-full aspect-[4/3] object-cover" />
          </button>
          <div className="grid gap-1.5 min-w-0">
            <label className="grid gap-0.5"><span className="font-bold text-eu-ink text-[length:var(--fs-13)]">Τι δείχνει <span className="font-normal text-eu-ink-3">(για αναγνώστες οθόνης και Google)</span></span>
              <input value={im.alt} onChange={(e) => set(i, { alt: e.target.value })} placeholder="π.χ. Κλιματιστικό τοίχου σε σαλόνι" className={`${inputCls} min-h-10 text-[length:var(--fs-14)]`} /></label>
            {captions && <label className="grid gap-0.5"><span className="font-bold text-eu-ink text-[length:var(--fs-13)]">Λεζάντα <span className="font-normal text-eu-ink-3">(προαιρετική, φαίνεται κάτω από τη φωτογραφία)</span></span>
              <input value={im.caption ?? ""} onChange={(e) => set(i, { caption: e.target.value || undefined })} className={`${inputCls} min-h-10 text-[length:var(--fs-14)]`} /></label>}
          </div>
          <div className="grid gap-0.5">
            <button type="button" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Φωτογραφία ${i + 1}: πιο πάνω`} className="size-8 grid place-items-center rounded-full text-eu-ink-3 hover:bg-white disabled:opacity-25"><ArrowUp className="size-4" aria-hidden /></button>
            <button type="button" disabled={i === images.length - 1} onClick={() => move(i, 1)} aria-label={`Φωτογραφία ${i + 1}: πιο κάτω`} className="size-8 grid place-items-center rounded-full text-eu-ink-3 hover:bg-white disabled:opacity-25"><ArrowDown className="size-4" aria-hidden /></button>
            <button type="button" onClick={() => onChange(images.filter((_, k) => k !== i))} aria-label={`Αφαίρεση φωτογραφίας ${i + 1}`} className="size-8 grid place-items-center rounded-full text-eu-red hover:bg-eu-red/10"><X className="size-4" aria-hidden /></button>
          </div>
        </div>
      ))}
      {images.length < max && (
        <button type="button" onClick={() => setOpen("add")} className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-eu-ink-3/50 text-eu-ink-2 min-h-11 font-bold text-[length:var(--fs-13)] hover:border-eu-navy hover:text-eu-navy hover:bg-eu-chip/50"><ImagePlus className="size-4" aria-hidden />{images.length ? "Άλλη μία φωτογραφία" : max === 1 ? "Διάλεξε φωτογραφία" : "Πρόσθεσε φωτογραφίες"}</button>
      )}
      {/* Στην προσθήκη μπαίνουν όλες οι φωτογραφίες που τσεκαρίστηκαν (με τη σειρά της βιβλιοθήκης)· στην αλλαγή μόνο μία. */}
      {open !== null && <MediaPickerDialog accept={["image"]} multiple={open === "add" && max > 1} canWrite={false} onClose={() => setOpen(null)}
        onSelect={(a) => { if (a.length) { if (open === "add") onChange([...images, ...a.map((x) => ({ src: x.url, alt: "" }))].slice(0, max)); else set(open, { src: a[0].url }); } setOpen(null); }} />}
    </div>
  );
}

function VideoFields({ v, onChange, posterHelp }: { v: BlogVideo; onChange: (v: BlogVideo) => void; posterHelp: string }) {
  const yt = v.source === "youtube";
  return (
    <div className="grid gap-3 min-w-0">
      <Seg label="Πηγή video" value={v.source} onChange={(source) => onChange({ ...v, source, src: "" })} options={[{ value: "library", label: "Βιβλιοθήκη μέσων", title: "Αρχείο video που έχει ανέβει στο Media" }, { value: "youtube", label: "YouTube", title: "Διεύθυνση video στο YouTube" }]} />
      {yt ? (
        <div className="grid gap-1">
          <Txt label="Διεύθυνση YouTube" value={v.src} onChange={(src) => onChange({ ...v, src: src.trim() })} mono inputMode="url" placeholder="https://www.youtube.com/watch?v=…" help="Το video φορτώνει μόνο όταν ο επισκέπτης πατήσει αναπαραγωγή, από το youtube-nocookie.com." />
          {v.src && (youtubeId(v.src) ? <span className="inline-flex items-center gap-1 text-eu-green font-bold text-[length:var(--fs-13)]"><Check className="size-4" aria-hidden />Το video αναγνωρίστηκε</span> : <span className="text-eu-red font-bold text-[length:var(--fs-13)]">Δεν είναι διεύθυνση video του YouTube. Αντέγραψέ την από τη γραμμή διευθύνσεων ή από το «Κοινοποίηση».</span>)}
        </div>
      ) : <MediaUrl kind="video" label="Αρχείο video" value={v.src} onChange={(src) => onChange({ ...v, src })} help="Από τη βιβλιοθήκη Media (MP4). Παίζει μέσα στη σελίδα, με χειριστήρια." />}
      <MediaUrl label="Εικόνα προεπισκόπησης" value={v.poster ?? ""} onChange={(poster) => onChange({ ...v, poster: poster || undefined })} help={posterHelp} />
      <Txt label="Λεζάντα" value={v.caption ?? ""} onChange={(caption) => onChange({ ...v, caption: caption || undefined })} max={140} help="Προαιρετική: μία γραμμή κάτω από το video." />
    </div>
  );
}

/** Μικρό σκίτσο του προτύπου, για να διαλέγει κανείς με το μάτι. */
function Sketch({ t }: { t: BlogTemplate }) {
  const bar = "rounded-[2px] bg-eu-ink-3/25";
  return t === "magazine" ? (
    <span aria-hidden className="grid gap-1 w-full rounded-lg bg-eu-surface p-2">
      <span className={`${bar} h-1.5 w-1/2 justify-self-center`} /><span className="rounded-[3px] bg-eu-blue/50 h-7" />
      <span className={`${bar} h-1 w-2/3 justify-self-center`} /><span className={`${bar} h-1 w-2/3 justify-self-center`} /><span className="rounded-[3px] bg-eu-blue/30 h-4 w-5/6 justify-self-center" /><span className={`${bar} h-1 w-2/3 justify-self-center`} />
    </span>
  ) : (
    <span aria-hidden className="grid gap-1 w-full rounded-lg bg-eu-surface p-2">
      <span className="grid grid-cols-[2fr_1fr] gap-1"><span className="rounded-[3px] bg-eu-blue/50 h-7" /><span className="grid gap-1"><span className="rounded-[3px] bg-eu-blue/30" /><span className="rounded-[3px] bg-eu-blue/30" /></span></span>
      <span className="grid grid-cols-[minmax(0,1fr)_32%] gap-1.5">
        <span className="grid gap-1 content-start"><span className={`${bar} h-1.5 w-3/4`} /><span className={`${bar} h-1`} /><span className={`${bar} h-1`} /><span className={`${bar} h-1 w-5/6`} /></span>
        <span className="grid gap-1 content-start"><span className="rounded-[3px] border border-eu-ink-3/40 h-4" /><span className="rounded-[3px] bg-eu-yellow h-3" /></span>
      </span>
    </span>
  );
}

type Opt = { id: string; label: string; off?: boolean };
type Initial = PostInput & { status: string; updatedAt: string };

export function PostEditor({ id, initial, cats, authors, total, position, info: info0 }: { id: string; initial: Initial; cats: Opt[]; authors: Opt[]; total: number; position: number; info: Record<string, PickProduct> }) {
  const router = useRouter();
  const first = useMemo<PostInput>(() => ({ title: initial.title, slug: initial.slug, excerpt: initial.excerpt, template: initial.template, header: initial.header, body: initial.body, categoryId: initial.categoryId, authorId: initial.authorId, publishAt: initial.publishAt, seoTitle: initial.seoTitle, seoDescription: initial.seoDescription }), [initial]);
  const [p, setP] = useState<PostInput>(first);
  const [saved, setSaved] = useState(() => JSON.stringify(first));
  const [status, setStatus] = useState(initial.status);
  const [pos, setPos] = useState(position);
  const [savedPos, setSavedPos] = useState(position);
  const [phase, setPhase] = useState<"idle" | "saving">("idle");
  const [savedAt, setSavedAt] = useState(initial.updatedAt);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [serverIssues, setServerIssues] = useState<Issue[] | null>(null);
  const [removed, setRemoved] = useState<{ b: BlogBlock; at: number } | null>(null);
  const [info, setInfo] = useState(info0);
  const [confirmDelete, setConfirmDelete] = useState(false);
  // η διεύθυνση ακολουθεί τον τίτλο μέχρι να την πειράξει κάποιος ή να οριστεί ημερομηνία προβολής
  const [slugFree, setSlugFree] = useState(initial.status === "draft" && !initial.publishAt && (/^arthro(-[a-z0-9]{6})?$/.test(initial.slug) || initial.slug === slugify(initial.title)));
  const busy = useRef(false);
  const checkRef = useRef<HTMLElement>(null);

  const json = useMemo(() => JSON.stringify(p), [p]);
  const dirty = json !== saved || pos !== savedPos;
  const set = useCallback(<K extends keyof PostInput>(k: K, v: PostInput[K]) => setP((x) => ({ ...x, [k]: v })), []);
  const onInfo = useCallback((list: PickProduct[]) => setInfo((x) => ({ ...x, ...Object.fromEntries(list.map((i) => [i.id, i])) })), []);
  const issues = useMemo(() => checkPost(p), [p]);
  const errors = issues.filter((i) => i.level === "error"), warns = issues.filter((i) => i.level === "warn");
  const state = postState({ status, publishAt: p.publishAt });
  const draft = status === "draft";

  const save = useCallback(async (publish?: boolean) => {
    if (busy.current) return;
    busy.current = true; setPhase("saving");
    const snap = p, snapPos = pos;
    try {
      const r = await savePostAction(id, { ...snap, position: snapPos !== savedPos ? snapPos : undefined }, publish);
      if (r.ok) {
        const slug = r.slug ?? snap.slug, publishAt = r.publishAt ?? snap.publishAt;
        setSaved(JSON.stringify({ ...snap, slug, publishAt }));
        setP((cur) => ({ ...cur, slug: cur.slug === snap.slug ? slug : cur.slug, publishAt: cur.publishAt === snap.publishAt ? publishAt : cur.publishAt }));
        setSavedPos(snapPos); setStatus(r.status ?? status); setSavedAt(r.at ?? new Date().toISOString()); setServerIssues(null);
        setNote(publish !== undefined ? { ok: true, text: r.message } : null);
      } else {
        setNote({ ok: false, text: r.message }); setServerIssues(r.issues ?? null);
        if (r.issues) checkRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    } catch { setNote({ ok: false, text: "Δεν αποθηκεύτηκε: έλεγξε τη σύνδεση και δοκίμασε ξανά." }); }
    busy.current = false; setPhase("idle");
  }, [id, p, pos, savedPos, status]);

  // πρόχειρο: αποθηκεύεται μόνο του 1,5″ μετά την τελευταία αλλαγή. Δημοσιευμένο: μόνο με το κουμπί, για να μη βγει μισή αλλαγή στο site.
  useEffect(() => {
    if (!dirty || !draft || phase !== "idle") return;
    const t = setTimeout(() => void save(), 1500);
    return () => clearTimeout(t);
  }, [dirty, draft, phase, json, pos, save]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const setTitle = (title: string) => setP((x) => ({ ...x, title, ...(slugFree ? { slug: slugify(title).slice(0, 80) } : {}) }));
  const setBlock = (b: BlogBlock) => set("body", p.body.map((x) => (x.id === b.id ? b : x)));
  const moveBlock = (i: number, d: number) => { const x = [...p.body]; [x[i], x[i + d]] = [x[i + d], x[i]]; set("body", x); };
  const add = (type: BlogBlock["type"]) => { const b = blank(type); set("body", [...p.body, b]); requestAnimationFrame(() => document.getElementById(`sec-${b.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" })); };
  const header = p.header;
  const setHeader = (h: Partial<BlogHeader>) => set("header", { ...header, ...h });
  const preview = (t: BlogTemplate) => `/blog/${p.slug}?preview=1&t=${t}`;
  const stateText = state === "live" ? "Στο site" : state === "scheduled" ? "Προγραμματισμένο" : "Πρόχειρο";

  return (
    <div className="grid gap-4 min-w-0 pb-10">
      <div className="sticky top-0 z-20 -mx-1 px-1 py-2 bg-eu-surface/95 backdrop-blur flex flex-wrap items-center gap-2 border-b border-eu-line">
        <Link href="/admin/blog" className="inline-flex items-center gap-1 rounded-full px-3 min-h-10 font-bold text-eu-ink-3 text-[length:var(--fs-13)] hover:bg-white"><ArrowLeft className="size-4" aria-hidden />Άρθρα</Link>
        <StatusPill status={state === "live" ? "live" : state === "scheduled" ? "ready" : "off"} text={stateText} />
        <span role="status" className={`inline-flex items-center gap-1.5 text-[length:var(--fs-13)] ${dirty && !draft ? "text-eu-amber font-bold" : "text-eu-ink-3"}`}>
          {phase === "saving" ? <><Loader2 className="size-4 animate-spin" aria-hidden />Αποθήκευση…</> : dirty ? (draft ? "Αλλαγές σε αναμονή…" : <><CircleAlert className="size-4" aria-hidden />Αλλαγές που δεν έχουν αποθηκευτεί</>) : <><Check className="size-4 text-eu-green" aria-hidden />Αποθηκεύτηκε {clock.format(new Date(savedAt))}</>}
        </span>
        <span className="ml-auto flex flex-wrap items-center gap-2">
          <a href={preview(p.template)} target="_blank" rel="noopener noreferrer" aria-disabled={dirty} title={dirty ? "Περίμενε να αποθηκευτούν οι αλλαγές" : "Ανοίγει σε νέα καρτέλα, όπως θα το δει ο επισκέπτης"} className={`inline-flex items-center gap-1.5 rounded-full border border-eu-line bg-white text-eu-navy font-bold text-[length:var(--fs-14)] px-4 min-h-10 hover:border-eu-navy ${dirty ? "opacity-50 pointer-events-none" : ""}`}><Eye className="size-4" aria-hidden />Προεπισκόπηση</a>
          {draft
            ? <button type="button" disabled={phase === "saving"} onClick={() => void save(true)} className="inline-flex items-center gap-1.5 rounded-full bg-eu-yellow text-eu-navy font-extrabold text-[length:var(--fs-14)] px-5 min-h-10 hover:brightness-95 disabled:opacity-60">{p.publishAt && new Date(p.publishAt) > new Date() ? "Προγραμματισμός" : "Δημοσίευση"}</button>
            : <>
              <button type="button" disabled={phase === "saving"} onClick={() => void save(false)} className="rounded-full border border-eu-line bg-white text-eu-ink-2 font-bold text-[length:var(--fs-14)] px-4 min-h-10 hover:border-eu-navy">Απόσυρση σε πρόχειρο</button>
              <button type="button" disabled={phase === "saving" || !dirty} onClick={() => void save()} className="rounded-full bg-eu-navy text-white font-bold text-[length:var(--fs-14)] px-5 min-h-10 hover:bg-eu-blue disabled:opacity-40">Αποθήκευση αλλαγών</button>
            </>}
        </span>
      </div>
      {note && (
        <div role={note.ok ? "status" : "alert"} className={`rounded-xl px-4 py-3 flex items-start gap-2 text-[length:var(--fs-14)] ${note.ok ? "bg-eu-green/10 text-eu-green" : "bg-eu-red/10 text-eu-red"}`}>
          {note.ok ? <CircleCheck className="size-4 mt-0.5 shrink-0" aria-hidden /> : <AlertTriangle className="size-4 mt-0.5 shrink-0" aria-hidden />}
          <span className="flex-1 font-bold">{note.text}{note.ok && state !== "draft" && <> <a href={`/blog/${p.slug}${state === "live" ? "" : "?preview=1"}`} target="_blank" rel="noopener noreferrer" className="underline">Άνοιγμα στο site</a></>}</span>
          <button type="button" onClick={() => setNote(null)} aria-label="Κλείσιμο μηνύματος" className="size-7 grid place-items-center rounded-full hover:bg-black/5"><X className="size-4" aria-hidden /></button>
        </div>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)_25rem] gap-4 items-start">
        <div className="grid gap-4 min-w-0">
          <Card title="Τίτλος και περίληψη" dataHelp="blog.post.title">
            <Txt label="Τίτλος" value={p.title} onChange={setTitle} max={70} placeholder="π.χ. Πώς διαλέγω κλιματιστικό για το σαλόνι" help="Αυτό που θα διάβαζε κάποιος στη Google. Πες το όφελος, όχι το θέμα." />
            <Area label="Περίληψη" value={p.excerpt} onChange={(v) => set("excerpt", v)} max={180} rows={2} help="Δύο γραμμές κάτω από τον τίτλο, στη λίστα του blog και στην αρχή του άρθρου." />
          </Card>

          <section data-help="blog.post.sections" className="grid gap-3 min-w-0">
            <div className="grid gap-0.5">
              <h3 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-16)]">Ενότητες του άρθρου</h3>
              <p className="m-0 text-eu-ink-3 text-[length:var(--fs-13)] max-w-[75ch]">Το άρθρο διαβάζεται από πάνω προς τα κάτω, με αυτή τη σειρά. Κείμενο, φωτογραφίες και video μπαίνουν εναλλάξ, όπου θέλεις.</p>
            </div>
            {removed && (
              <div role="status" className="rounded-xl bg-eu-chip px-4 py-2.5 flex items-center justify-between gap-3 text-eu-ink text-[length:var(--fs-14)]">
                <span>Η ενότητα «{BLOCK_LABEL[removed.b.type]}» αφαιρέθηκε.</span>
                <button type="button" onClick={() => { const x = [...p.body]; x.splice(Math.min(removed.at, x.length), 0, removed.b); set("body", x); setRemoved(null); }} className="inline-flex items-center gap-1.5 rounded-full bg-white border border-eu-line font-bold text-eu-navy text-[length:var(--fs-13)] px-3 min-h-9"><Undo2 className="size-4" aria-hidden />Αναίρεση</button>
              </div>
            )}
            {p.body.map((b, i) => {
              const I = ICON[b.type];
              const nextText = p.body[i + 1]?.type === "text";
              return (
                <article key={b.id} id={`sec-${b.id}`} aria-label={`Ενότητα ${i + 1}: ${BLOCK_LABEL[b.type]}`} className="@container rounded-xl border border-eu-line bg-white min-w-0">
                  <header className="flex items-center gap-2 px-3 py-1.5 border-b border-eu-line-2">
                    <span className="size-7 grid place-items-center rounded-lg bg-eu-chip text-eu-navy"><I className="size-4" aria-hidden /></span>
                    <b className="text-eu-ink text-[length:var(--fs-14)]">{BLOCK_LABEL[b.type]}</b>
                    <span className="text-eu-muted text-[length:var(--fs-12)] tabular-nums">{i + 1} από {p.body.length}</span>
                    <span className="ml-auto flex items-center">
                      <button type="button" disabled={i === 0} onClick={() => moveBlock(i, -1)} aria-label="Ενότητα πιο πάνω" title="Πιο πάνω" className="size-8 grid place-items-center rounded-full text-eu-ink-3 hover:bg-eu-surface disabled:opacity-25"><ArrowUp className="size-4" aria-hidden /></button>
                      <button type="button" disabled={i === p.body.length - 1} onClick={() => moveBlock(i, 1)} aria-label="Ενότητα πιο κάτω" title="Πιο κάτω" className="size-8 grid place-items-center rounded-full text-eu-ink-3 hover:bg-eu-surface disabled:opacity-25"><ArrowDown className="size-4" aria-hidden /></button>
                      <button type="button" onClick={() => { setRemoved({ b, at: i }); set("body", p.body.filter((x) => x.id !== b.id)); }} aria-label="Αφαίρεση ενότητας" title="Αφαίρεση (αναιρείται)" className="size-8 grid place-items-center rounded-full text-eu-red hover:bg-eu-red/10"><Trash2 className="size-4" aria-hidden /></button>
                    </span>
                  </header>
                  <div className="p-3 grid gap-3">
                    {b.type === "text" && <RichText value={b.doc} label={`Κείμενο ενότητας ${i + 1}`} onChange={(doc) => setBlock({ ...b, doc })} />}
                    {b.type === "photos" && <>
                      <div className="grid gap-1">
                        <span className="font-bold text-eu-ink text-[length:var(--fs-14)]">Διάταξη</span>
                        <Seg label="Διάταξη φωτογραφιών" value={b.layout} onChange={(layout: PhotoLayout) => setBlock({ ...b, layout })} options={(Object.keys(PHOTO_LAYOUTS) as PhotoLayout[]).map((k) => ({ value: k, label: PHOTO_LAYOUTS[k].label, title: PHOTO_LAYOUTS[k].help }))} />
                        <span className="text-eu-ink-3 text-[length:var(--fs-13)]">{PHOTO_LAYOUTS[b.layout].help}</span>
                        {b.layout === "aside" && !nextText && <span className="inline-flex items-center gap-1.5 text-eu-amber font-bold text-[length:var(--fs-13)]"><CircleAlert className="size-4" aria-hidden />Βάλε αμέσως μετά μια ενότητα «Κείμενο»: αλλιώς η φωτογραφία δείχνει μόνη της, σε όλο το πλάτος.</span>}
                        {b.layout === "aside" && b.images.length > 1 && <span className="text-eu-ink-3 text-[length:var(--fs-13)]">Δίπλα στο κείμενο μπαίνει μόνο η πρώτη φωτογραφία.</span>}
                      </div>
                      <ImagesField images={b.images} onChange={(images) => setBlock({ ...b, images })} max={24} />
                    </>}
                    {b.type === "video" && <VideoFields v={b} onChange={(v) => setBlock({ id: b.id, type: "video", ...v })} posterHelp="Η εικόνα που φαίνεται πριν πατηθεί η αναπαραγωγή. Χωρίς αυτή το YouTube δείχνει τη δική του και το αρχείο ένα μαύρο πλαίσιο." />}
                    {b.type === "products" && <>
                      <Txt label="Τίτλος πάνω από τα προϊόντα" value={b.title ?? ""} onChange={(title) => setBlock({ ...b, title: title || undefined })} max={60} placeholder="π.χ. Τα κλιματιστικά του οδηγού" />
                      <ProductList label="Προϊόντα" help="Έως 12. Δείχνουν με την τρέχουσα τιμή και διαθεσιμότητα του καταστήματος." ids={b.productIds} info={info} onInfo={onInfo} brandId={null} brandName="Euronics" max={12} onChange={(productIds) => setBlock({ ...b, productIds })} />
                    </>}
                    {b.type === "quote" && <>
                      <Area label="Φράση" value={b.text} onChange={(text) => setBlock({ ...b, text })} max={240} rows={2} help="Μία ή δύο προτάσεις που αξίζει να ξεχωρίσουν. Δείχνει με μεγάλα γράμματα." />
                      <Txt label="Ποιος το λέει" value={b.by ?? ""} onChange={(by) => setBlock({ ...b, by: by || undefined })} max={60} help="Προαιρετικό." />
                    </>}
                  </div>
                </article>
              );
            })}
            <div className="rounded-xl border border-dashed border-eu-ink-3/40 bg-white/60 p-3 grid gap-2">
              <span className="inline-flex items-center gap-1.5 font-bold text-eu-ink text-[length:var(--fs-14)]"><Plus className="size-4 text-eu-blue" aria-hidden />Πρόσθεσε ενότητα στο τέλος</span>
              <div className="grid grid-cols-5 gap-2">
                {(Object.keys(BLOCK_LABEL) as BlogBlock["type"][]).map((t) => {
                  const I = ICON[t];
                  return <button key={t} type="button" onClick={() => add(t)} className="grid justify-items-start gap-0.5 rounded-xl border border-eu-line bg-white px-3 py-2.5 text-left hover:border-eu-navy hover:bg-eu-chip/40"><I className="size-5 text-eu-blue" aria-hidden /><b className="text-eu-ink text-[length:var(--fs-14)]">{BLOCK_LABEL[t]}</b><span className="text-eu-ink-3 text-[length:var(--fs-12)] leading-snug">{ADD_HELP[t]}</span></button>;
                })}
              </div>
            </div>
          </section>
        </div>

        <aside className="grid gap-4 min-w-0">
          <section ref={checkRef} data-help="blog.post.check" className={`rounded-xl border p-4 grid gap-2 ${errors.length ? "border-eu-red/40 bg-eu-red/5" : "border-eu-green/40 bg-eu-green/5"}`}>
            <h3 className="m-0 inline-flex items-center gap-1.5 font-heading font-bold text-eu-ink text-[length:var(--fs-15)]">{errors.length ? <CircleAlert className="size-5 text-eu-red" aria-hidden /> : <CircleCheck className="size-5 text-eu-green" aria-hidden />}{errors.length ? `Λείπουν ${errors.length} για τη δημοσίευση` : draft ? "Έτοιμο για δημοσίευση" : "Το άρθρο είναι πλήρες"}</h3>
            <ul className="m-0 p-0 list-none grid gap-1.5">
              {(serverIssues?.filter((i) => i.level === "error") ?? errors).map((i) => <li key={i.text} className="flex gap-1.5 text-eu-ink text-[length:var(--fs-13)] leading-snug"><X className="size-4 text-eu-red shrink-0 mt-px" aria-hidden />{i.text}</li>)}
              {warns.map((i) => <li key={i.text} className="flex gap-1.5 text-eu-ink-2 text-[length:var(--fs-13)] leading-snug"><CircleAlert className="size-4 text-eu-amber shrink-0 mt-px" aria-hidden />{i.text}</li>)}
              {!issues.length && <li className="text-eu-ink-2 text-[length:var(--fs-13)]">Τίτλος, περίληψη, εικόνα, κείμενο, κατηγορία και συγγραφέας είναι στη θέση τους.</li>}
            </ul>
          </section>

          <Card title="Πρότυπο σελίδας" dataHelp="blog.post.template" help="Πώς στήνεται η σελίδα του άρθρου. Το περιεχόμενο μένει ίδιο, αλλάζει όποτε θέλεις.">
            <div role="radiogroup" aria-label="Πρότυπο σελίδας" className="grid grid-cols-2 gap-2">
              {(Object.keys(TEMPLATES) as BlogTemplate[]).map((t) => (
                <div key={t} className={`rounded-xl border-2 p-2 grid gap-2 content-start ${p.template === t ? "border-eu-navy bg-eu-chip/50" : "border-eu-line"}`}>
                  <button type="button" role="radio" aria-checked={p.template === t} onClick={() => set("template", t)} className="grid gap-1.5 text-left">
                    <Sketch t={t} />
                    <b className="inline-flex items-center gap-1 text-eu-ink text-[length:var(--fs-14)]">{p.template === t && <Check className="size-4 text-eu-navy" aria-hidden />}{TEMPLATES[t].label}</b>
                    <span className="text-eu-ink-3 text-[length:var(--fs-12)] leading-snug">{TEMPLATES[t].help}</span>
                  </button>
                  <a href={preview(t)} target="_blank" rel="noopener noreferrer" className={`inline-flex items-center gap-1 font-bold text-eu-blue text-[length:var(--fs-12)] hover:underline ${dirty ? "opacity-50 pointer-events-none" : ""}`}><Eye className="size-3.5" aria-hidden />Δες το με αυτό</a>
                </div>
              ))}
            </div>
          </Card>

          <Card title="Προβολή" dataHelp="blog.post.publish" help="Πότε και πού φαίνεται το άρθρο.">
            <DateTime label="Προβολή από" value={p.publishAt ?? undefined} onChange={(v) => { set("publishAt", v ?? null); setSlugFree(false); }}
              help={!p.publishAt ? "Κενό: φαίνεται αμέσως μόλις πατήσεις «Δημοσίευση»." : new Date(p.publishAt) > new Date() ? `Μελλοντική: ${draft ? "αφού το δημοσιεύσεις, " : ""}θα εμφανιστεί μόνο του στις ${longDate.format(new Date(p.publishAt))}.` : "Με αυτή την ημερομηνία εμφανίζεται στο άρθρο και στη λίστα."} />
            <label className="grid gap-1">
              <span className="font-bold text-eu-ink text-[length:var(--fs-14)]">Σειρά εμφάνισης</span>
              <span className="flex items-center gap-2"><input type="number" min={1} max={total} value={pos} onChange={(e) => setPos(Math.max(1, Math.min(total, Math.trunc(Number(e.target.value)) || 1)))} className={`${inputCls} w-24 tabular-nums`} /><span className="text-eu-ink-3 text-[length:var(--fs-13)]">από {total} άρθρα</span></span>
              <span className="text-eu-muted text-[length:var(--fs-13)] leading-snug">1 = πρώτο, μεγάλο στην κορυφή του blog. Αλλάζει και με σύρσιμο στη <Link href="/admin/blog" className="text-eu-blue font-bold underline">λίστα άρθρων</Link>.</span>
            </label>
            <SelectField name="category" label="Κατηγορία" value={p.categoryId ?? ""} onChange={(v) => set("categoryId", v || null)} options={[{ value: "", label: "Χωρίς κατηγορία" }, ...cats.map((c) => ({ value: c.id, label: c.off ? `${c.label} (κρυφή)` : c.label }))]} help={cats.length ? "Μία κατηγορία ανά άρθρο." : <>Δεν υπάρχουν κατηγορίες. <Link href="/admin/blog/katigories" className="text-eu-blue font-bold underline">Φτιάξε την πρώτη</Link>.</>} />
            <SelectField name="author" label="Συγγραφέας" value={p.authorId ?? ""} onChange={(v) => set("authorId", v || null)} options={[{ value: "", label: "Χωρίς συγγραφέα" }, ...authors.filter((a) => !a.off || a.id === p.authorId).map((a) => ({ value: a.id, label: a.off ? `${a.label} (ανενεργός)` : a.label }))]} help={authors.length ? undefined : <>Δεν υπάρχουν συγγραφείς. <Link href="/admin/blog/syggrafeis" className="text-eu-blue font-bold underline">Πρόσθεσε έναν</Link>.</>} />
          </Card>

          <Card title="Κεφαλίδα άρθρου" dataHelp="blog.post.header" help="Ό,τι φαίνεται πρώτο, πάνω από το κείμενο. Η πρώτη φωτογραφία γίνεται και η εικόνα του άρθρου στη λίστα.">
            <Seg label="Είδος κεφαλίδας" value={header.kind} onChange={(kind) => setHeader({ kind })} options={(Object.keys(HEADER_LABEL) as BlogHeader["kind"][]).map((k) => ({ value: k, label: HEADER_LABEL[k] }))} />
            {header.kind === "video"
              ? <VideoFields v={header.video ?? { source: "library", src: "" }} onChange={(video) => setHeader({ video })} posterHelp="Απαραίτητη: γίνεται η εικόνα του άρθρου στη λίστα του blog και στις κοινοποιήσεις." />
              : <ImagesField images={header.kind === "photo" ? header.images.slice(0, 1) : header.images} onChange={(images) => setHeader({ images: header.kind === "photo" ? [...images, ...header.images.slice(1)].slice(0, 12) : images })} max={header.kind === "photo" ? 1 : 12} captions={false} />}
            {header.kind === "gallery" && <span className="text-eu-ink-3 text-[length:var(--fs-13)]">Από 3 φωτογραφίες και πάνω φαίνεται ως μωσαϊκό: η πρώτη μεγάλη, οι υπόλοιπες ανοίγουν με ένα πάτημα.</span>}
          </Card>

          <Card title="Google και διεύθυνση" dataHelp="blog.post.seo" help="Προαιρετικά. Αν μείνουν κενά, χρησιμοποιούνται ο τίτλος και η περίληψη.">
            <Txt label="Διεύθυνση" value={p.slug} onChange={(v) => { setSlugFree(false); set("slug", slugify(v)); }} mono help={<>Η σελίδα του άρθρου: <b className="font-mono text-eu-ink-2 break-all">/blog/{p.slug || "…"}</b>{!draft ? ". Αν την αλλάξεις, η παλιά οδηγεί στη νέα." : ""}</>} />
            <Txt label="Τίτλος στη Google" value={p.seoTitle} onChange={(v) => set("seoTitle", v)} max={60} placeholder={p.title} />
            <Area label="Περιγραφή στη Google" value={p.seoDescription} onChange={(v) => set("seoDescription", v)} max={155} rows={3} placeholder={p.excerpt} />
          </Card>

          <div className="grid gap-2">
            {confirmDelete ? (
              <div role="alertdialog" aria-label="Επιβεβαίωση διαγραφής" className="grid gap-2 rounded-xl bg-eu-red/10 p-3">
                <span className="font-bold text-eu-ink text-[length:var(--fs-14)]">Να διαγραφεί το άρθρο; Δεν αναιρείται{state === "live" ? " και θα χαθεί από το site" : ""}.</span>
                <span className="flex gap-2">
                  <button type="button" onClick={async () => { const r = await deletePostAction(id); if (r.ok) router.push("/admin/blog"); else setNote({ ok: false, text: r.message }); }} className="rounded-full bg-eu-red text-white font-bold text-[length:var(--fs-13)] px-4 min-h-9">Διαγραφή</button>
                  <button type="button" onClick={() => setConfirmDelete(false)} className="rounded-full border border-eu-line bg-white font-bold text-eu-ink-2 text-[length:var(--fs-13)] px-4 min-h-9">Άκυρο</button>
                </span>
              </div>
            ) : <button type="button" onClick={() => setConfirmDelete(true)} className="justify-self-start inline-flex items-center gap-1.5 rounded-full px-3 min-h-9 font-bold text-eu-red text-[length:var(--fs-13)] hover:bg-eu-red/10"><Trash2 className="size-4" aria-hidden />Διαγραφή άρθρου</button>}
          </div>
        </aside>
      </div>
    </div>
  );
}
