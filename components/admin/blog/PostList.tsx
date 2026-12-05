"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { DndContext, DragOverlay, KeyboardSensor, PointerSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent, type DragMoveEvent } from "@dnd-kit/core";
import { ArrowDown, ArrowUp, ChevronRight, ExternalLink, GripVertical, ImageOff, Info, Newspaper, Search } from "lucide-react";
import { TEMPLATES, type BlogTemplate, type PostState } from "@/lib/blog/model";
import { dragY, underPointer } from "./dnd";
import { reorderPostsAction, setTemplateAction } from "@/app/admin/(shell)/blog/actions";
import { ResultBanner, StatusPill } from "@/components/admin/settings/ui";

export type PostRow = { id: string; slug: string; title: string; cover: string | null; template: BlogTemplate; state: PostState; publishAt: string | null; category: string | null; categoryId: string | null; author: string | null; minutes: number };
const fmt = new Intl.DateTimeFormat("el-GR", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Athens" });
const when = (iso: string | null) => (iso ? fmt.format(new Date(iso)) : null);
const STATE: Record<PostState, { pill: "live" | "ready" | "off"; text: string }> = { live: { pill: "live", text: "Στο site" }, scheduled: { pill: "ready", text: "Προγραμματισμένο" }, draft: { pill: "off", text: "Πρόχειρο" } };
// Σταθερά πλάτη παντού εκτός από τον τίτλο, ώστε η κεφαλίδα και οι γραμμές να στοιχίζονται και ο τίτλος να παίρνει όλο τον υπόλοιπο χώρο.
const COLS = "grid-cols-[2.25rem_2rem_3.5rem_minmax(0,1fr)_10.5rem_10.5rem_12.75rem]";

export function PostList({ posts, cats }: { posts: PostRow[]; cats: { id: string; label: string }[] }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [state, setState] = useState<"" | PostState>("");
  const [cat, setCat] = useState("");
  const [order, setOrder] = useState<string[] | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [drop, setDrop] = useState<{ over: string; after: boolean } | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, start] = useTransition();

  const byId = useMemo(() => new Map(posts.map((p) => [p.id, p])), [posts]);
  const all = useMemo(() => (order ? order.flatMap((id) => byId.get(id) ?? []) : posts), [order, posts, byId]);
  const needle = q.trim().toLocaleLowerCase("el");
  const filtered = !!(needle || state || cat);
  const shown = all.filter((p) => (!needle || p.title.toLocaleLowerCase("el").includes(needle)) && (!state || p.state === state) && (!cat || p.categoryId === cat));

  const commit = (ids: string[]) => { setOrder(ids); start(async () => { const r = await reorderPostsAction(ids); setMsg({ ok: r.ok, text: r.message }); router.refresh(); setOrder(null); }); };
  const place = (id: string, over: string, after: boolean) => { const ids = all.map((p) => p.id).filter((x) => x !== id); ids.splice(ids.indexOf(over) + (after ? 1 : 0), 0, id); if (ids.join() !== all.map((p) => p.id).join()) commit(ids); };
  const nudge = (i: number, d: -1 | 1) => { const ids = all.map((p) => p.id); [ids[i], ids[i + d]] = [ids[i + d], ids[i]]; commit(ids); };
  const target = (e: DragMoveEvent | DragEndEvent) => {
    const y = dragY(e);
    if (!e.over || y === null || e.over.id === e.active.id) return null;
    return { over: String(e.over.id), after: y > e.over.rect.top + e.over.rect.height / 2 };
  };
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor));
  const dragged = dragId ? byId.get(dragId) : null;

  if (!posts.length) return (
    <div className="rounded-xl border border-dashed border-eu-line bg-white px-4 py-12 grid justify-items-center gap-2 text-center">
      <Newspaper className="size-7 text-eu-blue" aria-hidden />
      <b className="text-eu-ink text-[length:var(--fs-15)]">Το blog δεν έχει άρθρα ακόμη</b>
      <span className="text-eu-ink-3 text-[length:var(--fs-13)] max-w-[52ch]">Πάτα «Νέο άρθρο». Γράφεις κείμενο, βάζεις φωτογραφίες και video ανάμεσα, διαλέγεις πρότυπο σελίδας και ορίζεις από πότε θα φαίνεται.</span>
    </div>
  );

  return (
    <div className="grid gap-3 min-w-0">
      {msg && <ResultBanner ok={msg.ok}>{msg.text}</ResultBanner>}
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative flex-1 min-w-[16rem]">
          <span className="sr-only">Αναζήτηση άρθρου</span>
          <Search className="size-4 text-eu-muted absolute left-3 top-1/2 -translate-y-1/2" aria-hidden />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Αναζήτηση στον τίτλο…" className="w-full min-h-10 rounded-full border border-eu-line bg-white pl-9 pr-3 text-[length:var(--fs-14)]" />
        </label>
        <select aria-label="Κατάσταση" value={state} onChange={(e) => setState(e.target.value as "" | PostState)} className="min-h-10 rounded-full border border-eu-line bg-white px-3 font-bold text-eu-ink-2 text-[length:var(--fs-13)]">
          <option value="">Όλες οι καταστάσεις</option><option value="live">Στο site</option><option value="scheduled">Προγραμματισμένα</option><option value="draft">Πρόχειρα</option>
        </select>
        <select aria-label="Κατηγορία" value={cat} onChange={(e) => setCat(e.target.value)} className="min-h-10 rounded-full border border-eu-line bg-white px-3 font-bold text-eu-ink-2 text-[length:var(--fs-13)] max-w-[16rem]">
          <option value="">Όλες οι κατηγορίες</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
        </select>
      </div>
      <p data-help="blog.posts.order" className="m-0 inline-flex items-start gap-1.5 text-eu-ink-3 text-[length:var(--fs-13)]">
        <Info className="size-4 mt-px shrink-0 text-eu-blue" aria-hidden />
        {filtered
          ? <span>Με φίλτρο η σειρά δεν αλλάζει. <button type="button" onClick={() => { setQ(""); setState(""); setCat(""); }} className="font-bold text-eu-blue underline">Καθάρισε τα φίλτρα</button> για να σύρεις άρθρα.</span>
          : <span>Η σειρά εδώ είναι η σειρά στη σελίδα του blog: το πρώτο άρθρο βγαίνει μεγάλο στην κορυφή. Σύρε από τη λαβή <GripVertical className="inline size-3.5" aria-hidden /> ή χρησιμοποίησε τα βέλη.</span>}
      </p>

      <DndContext id="blog-posts" collisionDetection={underPointer} sensors={sensors} onDragStart={(e) => setDragId(String(e.active.id))} onDragMove={(e) => setDrop(target(e))} onDragCancel={() => { setDragId(null); setDrop(null); }}
        onDragEnd={(e) => { const t = target(e); setDragId(null); setDrop(null); if (t) place(String(e.active.id), t.over, t.after); }}>
        <div data-help="blog.posts.list" className="rounded-xl border border-eu-line bg-white">
          <div className={`grid ${COLS} gap-x-3 items-center px-2 py-1.5 bg-eu-surface/70 border-b border-eu-line rounded-t-xl text-eu-ink-3 font-bold text-[length:var(--fs-12)]`}>
            <span className="col-span-2 pl-2">Σειρά</span><span aria-hidden /><span>Άρθρο</span><span>Κατάσταση και προβολή</span><span>Πρότυπο σελίδας</span><span aria-hidden />
          </div>
          <ul className={`m-0 p-0 list-none ${busy ? "opacity-70" : ""}`}>
            {shown.map((p) => {
              const i = all.indexOf(p);
              return <Row key={p.id} p={p} n={i + 1} canDrag={!filtered && !busy} first={i === 0} last={i === all.length - 1} line={drop?.over === p.id ? (drop.after ? "after" : "before") : null} faded={dragId === p.id}
                onUp={() => nudge(i, -1)} onDown={() => nudge(i, 1)}
                onTemplate={(t) => start(async () => { const r = await setTemplateAction(p.id, t); setMsg({ ok: r.ok, text: r.message }); router.refresh(); })} />;
            })}
            {!shown.length && <li className="px-4 py-8 text-center text-eu-ink-3 text-[length:var(--fs-14)]">Κανένα άρθρο δεν ταιριάζει με τα φίλτρα.</li>}
          </ul>
        </div>
        <DragOverlay dropAnimation={null}>
          {dragged && <div className="rounded-xl border-2 border-eu-navy bg-white shadow-lg px-3 py-2.5 font-bold text-eu-ink text-[length:var(--fs-14)] flex items-center gap-2 w-max max-w-[32rem]"><GripVertical className="size-4 text-eu-muted shrink-0" aria-hidden /><span className="truncate">{dragged.title || "Χωρίς τίτλο"}</span></div>}
        </DragOverlay>
      </DndContext>
    </div>
  );
}

function Row({ p, n, canDrag, first, last, line, faded, onUp, onDown, onTemplate }: { p: PostRow; n: number; canDrag: boolean; first: boolean; last: boolean; line: "before" | "after" | null; faded: boolean; onUp: () => void; onDown: () => void; onTemplate: (t: BlogTemplate) => void }) {
  const { setNodeRef: dragNode, listeners, attributes } = useDraggable({ id: p.id, disabled: !canDrag });
  const { setNodeRef: dropNode } = useDroppable({ id: p.id });
  const s = STATE[p.state];
  return (
    <li ref={dropNode} className={`relative grid ${COLS} gap-x-3 items-center px-2 py-2 border-b border-eu-line-2 last:border-b-0 ${faded ? "opacity-40" : ""}`}>
      {line && <span aria-hidden className={`absolute left-2 right-2 h-[3px] rounded-full bg-eu-navy z-10 ${line === "before" ? "-top-[2px]" : "-bottom-[2px]"}`} />}
      <button ref={dragNode} type="button" {...listeners} {...attributes} disabled={!canDrag} aria-label={`Μετακίνηση: ${p.title || "Χωρίς τίτλο"}`} title={canDrag ? "Σύρε για αλλαγή σειράς" : "Καθάρισε τα φίλτρα για να αλλάξεις σειρά"} className="h-11 grid place-items-center rounded-lg text-eu-muted cursor-grab active:cursor-grabbing hover:bg-eu-surface hover:text-eu-navy disabled:opacity-30 disabled:cursor-not-allowed touch-none"><GripVertical className="size-4" aria-hidden /></button>
      <span className="font-heading font-extrabold text-eu-ink-3 text-[length:var(--fs-14)] tabular-nums text-center">{n}</span>
      {p.cover
        // eslint-disable-next-line @next/next/no-img-element -- μικρογραφία
        ? <img src={p.cover} alt="" loading="lazy" className="w-14 h-10 rounded-md object-cover bg-eu-surface" />
        : <span className="w-14 h-10 rounded-md bg-eu-surface grid place-items-center text-eu-muted" title="Χωρίς φωτογραφία κεφαλίδας"><ImageOff className="size-4" aria-hidden /></span>}
      <span className="grid min-w-0">
        <Link href={`/admin/blog/${p.id}`} className={`font-bold text-[length:var(--fs-14)] hover:text-eu-blue hover:underline truncate ${p.title ? "text-eu-ink" : "text-eu-muted italic"}`}>{p.title || "Χωρίς τίτλο"}</Link>
        <span className="text-eu-ink-3 text-[length:var(--fs-12)] truncate">{[p.category ?? "Χωρίς κατηγορία", p.author ?? "Χωρίς συγγραφέα", `${p.minutes}′ ανάγνωση`].join(" · ")}</span>
      </span>
      <span className="grid gap-1 justify-items-start min-w-0">
        <StatusPill status={s.pill} text={s.text} />
        <span className={`text-[length:var(--fs-12)] tabular-nums ${p.state === "scheduled" ? "text-eu-blue font-bold" : "text-eu-ink-3"}`}>{when(p.publishAt) ?? "Χωρίς ημερομηνία προβολής"}</span>
      </span>
      <span role="group" aria-label={`Πρότυπο σελίδας: ${p.title}`} className="inline-flex rounded-full border border-eu-line bg-eu-surface p-0.5 justify-self-start">
        {(Object.keys(TEMPLATES) as BlogTemplate[]).map((t) => (
          <button key={t} type="button" aria-pressed={p.template === t} title={TEMPLATES[t].help} onClick={() => p.template !== t && onTemplate(t)} className={`rounded-full px-2.5 min-h-7 font-bold text-[length:var(--fs-12)] ${p.template === t ? "bg-white text-eu-navy shadow-sm" : "text-eu-ink-3 hover:text-eu-navy"}`}>{TEMPLATES[t].label}</button>
        ))}
      </span>
      <span className="flex items-center gap-0.5 justify-end">
        <button type="button" disabled={first || !canDrag} onClick={onUp} aria-label="Πιο πάνω" className="size-8 grid place-items-center rounded-full text-eu-ink-3 hover:bg-eu-surface disabled:opacity-25"><ArrowUp className="size-4" aria-hidden /></button>
        <button type="button" disabled={last || !canDrag} onClick={onDown} aria-label="Πιο κάτω" className="size-8 grid place-items-center rounded-full text-eu-ink-3 hover:bg-eu-surface disabled:opacity-25"><ArrowDown className="size-4" aria-hidden /></button>
        <a href={`/blog/${p.slug}${p.state === "live" ? "" : "?preview=1"}`} target="_blank" rel="noopener noreferrer" aria-label={p.state === "live" ? "Στο site" : "Προεπισκόπηση"} title={p.state === "live" ? "Στο site" : "Προεπισκόπηση (μόνο για προσωπικό)"} className="size-8 grid place-items-center rounded-full text-eu-ink-3 hover:bg-eu-surface hover:text-eu-navy"><ExternalLink className="size-4" aria-hidden /></a>
        <Link href={`/admin/blog/${p.id}`} className="inline-flex items-center gap-0.5 rounded-full border border-eu-line bg-white text-eu-navy font-bold text-[length:var(--fs-13)] pl-3 pr-2 min-h-8 hover:border-eu-navy">Άνοιγμα <ChevronRight className="size-4" aria-hidden /></Link>
      </span>
    </li>
  );
}
