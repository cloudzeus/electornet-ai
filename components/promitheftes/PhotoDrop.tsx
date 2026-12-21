"use client";
import { useEffect, useRef, useState, type DragEvent, type ReactNode } from "react";
import { Check, FolderUp, ImagePlus, Loader2 } from "lucide-react";
import { btn, focusRing } from "@/components/synergaton/ui";
import { ProgressLine } from "@/components/synergaton/wizard";
import { photosText } from "@/lib/suppliers/core";
import { fileName, isJunk, isPhoto, PHOTO_ACCEPT, PHOTO_MB } from "@/lib/suppliers/photo-core";

/**
 * Φάκελος, ZIP ή σκόρπιες φωτογραφίες → μία μία στον server. Τον φάκελο και το ZIP τα ανοίγει ο browser: στον server δεν
 * αποσυμπιέζεται τίποτα. Ό,τι έχει ήδη ανέβει αναγνωρίζεται, οπότε ανέβασμα που κόπηκε συνεχίζεται με τον ίδιο φάκελο.
 */
type Picked = { path: string; file: File };
type Job = { path: string; size?: number; get: () => Promise<Blob> };
export interface Result { added: number; dup: number; bad: { name: string; error: string }[]; /** δεν είναι φωτογραφίες */ other: string[]; stopped: boolean }
const ZIP_MB = 1000, AT_ONCE = 3;

const readAll = (d: FileSystemDirectoryEntry) => new Promise<FileSystemEntry[]>((ok, no) => { const r = d.createReader(), all: FileSystemEntry[] = []; const next = () => r.readEntries((e) => { if (!e.length) return ok(all); all.push(...e); next(); }, no); next(); }); // δίνει έως 100 τη φορά
async function walk(e: FileSystemEntry): Promise<Picked[]> {
  if (e.isFile) return [{ path: e.fullPath.replace(/^\//, ""), file: await new Promise<File>((ok, no) => (e as FileSystemFileEntry).file(ok, no)) }];
  const out: Picked[] = [];
  for (const x of await readAll(e as FileSystemDirectoryEntry)) if (!isJunk(x.name)) out.push(...(await walk(x)));
  return out;
}
/** Οι εγγραφές πρέπει να διαβαστούν μέσα στο ίδιο γεγονός: μετά το πρώτο await ο browser τις αδειάζει. */
export function dropped(dt: DataTransfer): Promise<Picked[]> {
  const entries = [...dt.items].flatMap((i) => (i.kind === "file" ? [i.webkitGetAsEntry?.() ?? i.getAsFile()] : []));
  return Promise.all(entries.map((e) => (!e ? [] : e instanceof File ? [{ path: e.name, file: e }] : walk(e)))).then((x) => x.flat());
}
const chosen = (l: FileList | null): Picked[] => [...(l ?? [])].map((file) => ({ path: file.webkitRelativePath || file.name, file }));

async function unzip(p: Picked): Promise<Job[]> {
  if (p.file.size > ZIP_MB * 1024 * 1024) throw new Error("Είναι πάνω από 1 GB. Ανοίξτε το στον υπολογιστή σας και σύρετε εδώ τον φάκελο.");
  const { default: JSZip } = await import("jszip");
  const zip = await JSZip.loadAsync(p.file).catch(() => { throw new Error("Δεν ανοίγει. Αν έχει κωδικό, ανοίξτε το στον υπολογιστή σας και σύρετε τον φάκελο."); });
  const base = p.path.replace(/\.zip$/i, "");
  return Object.values(zip.files).filter((f) => !f.dir).map((f) => ({ path: `${base}/${f.name}`, get: () => f.async("blob") }));
}

async function send(requestId: string, path: string, data: Blob): Promise<{ dup?: boolean; error?: string; stop?: boolean }> {
  const body = new FormData();
  body.set("requestId", requestId); body.set("path", path); body.set("file", data, fileName(path));
  for (let i = 0; ; i++) {
    const res = await fetch("/api/promitheftes/foto", { method: "POST", body }).catch(() => null);
    if (res && res.status < 500) return res.json().catch(() => ({ error: "Δεν ανέβηκε." }));
    if (i === 2) return { error: "Κόπηκε η σύνδεση. Ανεβάστε ξανά τον ίδιο φάκελο και θα συνεχίσουμε από εδώ." };
    await new Promise((r) => setTimeout(r, 1500 * (i + 1)));
  }
}

/** `docs`: Excel, CSV ή XML που βρέθηκαν ανάμεσα και έχουν τον δικό τους δρόμο. */
export function usePhotoUpload(requestId: string, on: { done: (r: Result) => void; docs?: (files: File[]) => void }) {
  const [at, setAt] = useState<{ done: number; all: number } | null>(null), [result, setResult] = useState<Result | null>(null), stop = useRef(false);
  useEffect(() => { if (!at) return; const ask = (e: BeforeUnloadEvent) => e.preventDefault(); addEventListener("beforeunload", ask); return () => removeEventListener("beforeunload", ask); }, [at]);
  const take = async (from: Picked[] | Promise<Picked[]>) => {
    if (at) return;
    stop.current = false; setResult(null); setAt({ done: 0, all: 0 });
    const r: Result = { added: 0, dup: 0, bad: [], other: [], stopped: false }, jobs: Job[] = [], docs: File[] = [];
    try {
      for (const p of await from) {
        if (isJunk(p.path)) continue;
        if (/\.zip$/i.test(p.path)) { try { jobs.push(...(await unzip(p))); } catch (e) { r.bad.push({ name: fileName(p.path), error: (e as Error).message }); } }
        else if (on.docs && /\.(xlsx|xls|csv|xml)$/i.test(p.path)) docs.push(p.file);
        else jobs.push({ path: p.path, size: p.file.size, get: async () => p.file });
      }
    } catch { r.bad.push({ name: "Φάκελος", error: "Ο browser δεν μπόρεσε να τον διαβάσει. Διαλέξτε τις φωτογραφίες με το κουμπί." }); }
    const todo = jobs.filter((j) => !isJunk(j.path) && (isPhoto(j.path) || (r.other.push(fileName(j.path)), false)));
    let done = 0, next = 0;
    setAt({ done, all: todo.length });
    await Promise.all(Array.from({ length: AT_ONCE }, async () => {
      while (next < todo.length && !stop.current) {
        const j = todo[next++], data = (j.size ?? 0) > PHOTO_MB * 1024 * 1024 ? null : await j.get().catch(() => null);
        const x = !data || data.size > PHOTO_MB * 1024 * 1024 ? { error: data || j.size ? `Ξεπερνά τα ${PHOTO_MB} MB.` : "Δεν ανοίγει." } : await send(requestId, j.path, data);
        if (x.error) r.bad.push({ name: fileName(j.path), error: x.error }); else if ("dup" in x && x.dup) r.dup++; else r.added++;
        if ("stop" in x && x.stop) stop.current = true;
        setAt({ done: ++done, all: todo.length });
      }
    }));
    r.stopped = stop.current;
    setAt(null); setResult(r);
    if (docs.length) on.docs?.(docs);
    on.done(r);
  };
  return { at, result, take, stop: () => { stop.current = true; }, clear: () => setResult(null) };
}
type Upload = ReturnType<typeof usePhotoUpload>;

/** Τα δύο κουμπιά. Φάκελο διαλέγει κανείς μόνο από υπολογιστή. */
export function PhotoButtons({ up, primary }: { up: Upload; primary: boolean }) {
  const files = useRef<HTMLInputElement>(null), folder = useRef<HTMLInputElement>(null);
  return (
    <>
      <input ref={files} type="file" multiple accept={PHOTO_ACCEPT} aria-label="Φωτογραφίες ή ZIP" tabIndex={-1} className="sr-only" onChange={(e) => { void up.take(chosen(e.target.files)); e.target.value = ""; }} />
      <input ref={folder} type="file" {...{ webkitdirectory: "" }} aria-label="Φάκελος με φωτογραφίες" tabIndex={-1} className="sr-only" onChange={(e) => { void up.take(chosen(e.target.files)); e.target.value = ""; }} />
      <button type="button" onClick={() => files.current?.click()} className={btn(primary ? "primary" : "secondary")}><ImagePlus className="size-5" aria-hidden />Διαλέξτε φωτογραφίες ή ZIP</button>
      <button type="button" onClick={() => folder.current?.click()} className={`${btn("secondary")} hidden md:inline-flex`}><FolderUp className="size-5" aria-hidden />Διαλέξτε φάκελο</button>
    </>
  );
}

export function UploadState({ up }: { up: Upload }) {
  if (!up.at) return null;
  const { done, all } = up.at;
  return (
    <div className="grid gap-2">
      <p role="status" className="m-0 flex items-center gap-2 font-bold text-eu-ink text-[length:var(--fs-15)]"><Loader2 className="size-4 shrink-0 animate-spin" aria-hidden />{all ? `Ανεβαίνουν: ${done.toLocaleString("el-GR")} από ${photosText(all)}` : "Ανοίγουμε τα αρχεία σας"}</p>
      <ProgressLine pct={all ? (done / all) * 100 : 2} />
      <div className="flex flex-wrap items-center gap-3"><p className="m-0 text-eu-ink-3 text-[length:var(--fs-14)]">Αφήστε τη σελίδα ανοιχτή μέχρι να τελειώσουν.</p><button type="button" onClick={up.stop} className={btn("ghost", "sm")}>Σταματήστε</button></div>
    </div>
  );
}

const some = (names: string[]) => `${names.slice(0, 3).join(", ")}${names.length > 3 ? ` και άλλα ${names.length - 3}` : ""}`;
export function UploadResult({ r, action }: { r: Result | null; action?: ReactNode }) {
  if (!r) return null;
  const same = new Map<string, string[]>();
  for (const b of r.bad) same.set(b.error, [...(same.get(b.error) ?? []), b.name]);
  const good = r.added || r.dup;
  return (
    <div role="status" className="grid gap-2 text-[length:var(--fs-15)]">
      {good > 0 && <p className="m-0 flex items-start gap-2 font-bold text-eu-green"><Check className="mt-0.5 size-5 shrink-0" aria-hidden /><span>{r.added ? `Ανέβηκαν ${photosText(r.added)}.` : ""}{r.dup ? ` ${photosText(r.dup)} τις είχαμε ήδη.` : ""}{r.stopped ? " Σταματήσατε πριν τελειώσουν." : ""}</span></p>}
      {[...same].map(([error, names]) => <p key={error} className="m-0 font-bold text-[#b3261e] [overflow-wrap:anywhere]">{some(names)}: {error}</p>)}
      {r.other.length > 0 && <p className="m-0 text-eu-ink-2 [overflow-wrap:anywhere]">Δεν είναι JPG, PNG ή WebP και έμειναν έξω: {some(r.other)}.</p>}
      {!good && !r.bad.length && !r.other.length && <p className="m-0 font-bold text-[#8a5a0f]">Δεν βρήκαμε φωτογραφίες εκεί μέσα.</p>}
      {action}
    </div>
  );
}

/** Ολόκληρη ζώνη: σύρε και άφησε, ή κουμπί. */
export function PhotoDrop({ up, compact }: { up: Upload; compact: boolean }) {
  const [over, setOver] = useState(false);
  const drop = { onDragOver: (e: DragEvent) => { e.preventDefault(); setOver(true); }, onDragLeave: () => setOver(false), onDrop: (e: DragEvent) => { e.preventDefault(); setOver(false); void up.take(dropped(e.dataTransfer)); } };
  return (
    <section {...drop} aria-label="Ανέβασμα φωτογραφιών" className={`grid gap-4 rounded-2xl border-2 border-dashed p-4 transition-colors duration-150 sm:p-4 ${focusRing} ${over ? "border-eu-blue bg-eu-chip" : "border-[#b9c9e8] bg-white"}`}>
      {up.at ? <UploadState up={up} /> : (
        <div className={`grid gap-3 ${compact ? "" : "justify-items-center py-4 text-center sm:py-8"}`}>
          {!compact && <ImagePlus className="size-10 text-eu-blue" aria-hidden />}
          <div className="grid gap-1"><h2 className="m-0 font-heading font-extrabold text-eu-ink text-[length:var(--fs-20)]">{compact ? "Προσθέστε κι άλλες" : <><span className="md:hidden">Ανεβάστε τις φωτογραφίες σας</span><span className="hidden md:inline">Σύρετε εδώ φωτογραφίες, φάκελο ή ZIP</span></>}</h2><p className="m-0 text-eu-ink-3 text-[length:var(--fs-15)]">JPG, PNG ή WebP, έως {PHOTO_MB} MB η καθεμία. Ιδανικά 1500 έως 2500 pixel.</p></div>
          <div className={`flex flex-wrap gap-2 ${compact ? "" : "justify-center"}`}><PhotoButtons up={up} primary={!compact} /></div>
        </div>
      )}
      <UploadResult r={up.result} />
    </section>
  );
}
