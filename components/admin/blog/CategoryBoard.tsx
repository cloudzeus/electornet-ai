"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { DndContext, DragOverlay, KeyboardSensor, PointerSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent, type DragMoveEvent } from "@dnd-kit/core";
import { ArrowDown, ArrowUp, CornerDownRight, EyeOff, ExternalLink, FolderTree, GripVertical, Loader2, Plus, Trash2 } from "lucide-react";
import { buildTree, canMove, flatTree, pathOf, subtreeIds, MAX_DEPTH, type CatNode } from "@/lib/blog/model";
import type { AdminCat } from "@/lib/blog/store";
import { dragY, underPointer } from "./dnd";
import { deleteCategoryAction, moveCategoryAction, saveCategoryAction } from "@/app/admin/(shell)/blog/actions";
import { Area, Txt } from "@/components/admin/cms/brand/fields";
import { ResultBanner, SelectField, ToggleField } from "@/components/admin/settings/ui";
import { slugify } from "@/lib/slug";

type Mode = "before" | "inside" | "after";
type Drop = { over: string; mode: Mode; parentId: string | null; index: number; ok: boolean; why?: string };
const INDENT = ["", "pl-0", "pl-8", "pl-16"];


export function CategoryBoard({ cats }: { cats: AdminCat[] }) {
  const router = useRouter();
  const [sel, setSel] = useState<string | "new" | null>(cats[0]?.id ?? "new");
  const [newParent, setNewParent] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [drop, setDrop] = useState<Drop | null>(null);
  const [busy, start] = useTransition();
  const rows = useMemo(() => flatTree(buildTree(cats)), [cats]);
  const byId = useMemo(() => new Map(rows.map((r) => [r.id, r])), [rows]);
  const sibs = (parentId: string | null, without?: string) => rows.filter((r) => r.parentId === parentId && r.id !== without);

  const run = (fn: () => Promise<{ ok: boolean; message: string }>, after?: () => void) => start(async () => {
    const r = await fn();
    setMsg({ ok: r.ok, text: r.message });
    if (r.ok) { after?.(); router.refresh(); }
  });
  const move = (id: string, parentId: string | null, index: number) => run(() => moveCategoryAction(id, parentId, index));

  /** Πού θα πέσει: πάνω τέταρτο της γραμμής = πριν, κάτω τέταρτο = μετά, στη μέση = μέσα της (υποκατηγορία). */
  const target = (e: DragMoveEvent | DragEndEvent): Drop | null => {
    const a = String(e.active.id), o = e.over ? byId.get(String(e.over.id)) : undefined, y = dragY(e);
    if (!o || y === null || !e.over || o.id === a) return null;
    const ratio = (y - e.over.rect.top) / e.over.rect.height;
    const mode: Mode = ratio < 0.28 ? "before" : ratio > 0.72 ? "after" : "inside";
    const parentId = mode === "inside" ? o.id : o.parentId;
    const list = sibs(parentId, a);
    const index = mode === "inside" ? list.length : list.findIndex((s) => s.id === o.id) + (mode === "after" ? 1 : 0);
    const can = canMove(cats, a, parentId);
    return { over: o.id, mode, parentId, index, ok: can.ok, why: can.ok ? undefined : can.why };
  };
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor));
  const dragged = dragId ? byId.get(dragId) : null;
  const hint = !dragged ? null : !drop ? "Άφησέ την πάνω σε άλλη κατηγορία." : !drop.ok ? drop.why! : drop.mode === "inside" ? `Υποκατηγορία της «${byId.get(drop.over)!.name}»` : `${drop.mode === "before" ? "Πριν από" : "Μετά από"} την «${byId.get(drop.over)!.name}»`;

  const nudge = (r: CatNode<AdminCat>, d: -1 | 1) => { const list = sibs(r.parentId); const i = list.findIndex((s) => s.id === r.id) + d; if (i >= 0 && i < list.length) move(r.id, r.parentId, i); };
  const current = sel && sel !== "new" ? byId.get(sel) ?? null : null;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_26rem] gap-4 items-start min-w-0">
      <section className="grid gap-2 min-w-0">
        {msg && <ResultBanner ok={msg.ok}>{msg.text}</ResultBanner>}
        <div className="flex items-center justify-between gap-3">
          <p className="m-0 text-eu-ink-3 text-[length:var(--fs-13)] max-w-[60ch]">Σύρε από τη λαβή <GripVertical className="inline size-3.5" aria-hidden />: στη <b>μέση</b> μιας γραμμής γίνεται υποκατηγορία της, στην <b>άκρη</b> της (πάνω ή κάτω) αλλάζει σειρά. Έως {MAX_DEPTH} επίπεδα.</p>
          <button type="button" onClick={() => { setNewParent(null); setSel("new"); setMsg(null); }} className="shrink-0 inline-flex items-center gap-1.5 rounded-full bg-eu-navy text-white font-bold text-[length:var(--fs-14)] px-4 min-h-10 hover:bg-eu-blue"><Plus className="size-4" aria-hidden />Νέα κατηγορία</button>
        </div>
        {!rows.length ? (
          <div className="rounded-xl border border-dashed border-eu-line bg-white px-4 py-10 grid justify-items-center gap-2 text-center">
            <FolderTree className="size-7 text-eu-blue" aria-hidden />
            <b className="text-eu-ink text-[length:var(--fs-15)]">Δεν υπάρχουν κατηγορίες ακόμη</b>
            <span className="text-eu-ink-3 text-[length:var(--fs-13)] max-w-[46ch]">Οι κατηγορίες γίνονται τα φίλτρα στη σελίδα του blog. Φτιάξε την πρώτη στη φόρμα δεξιά, π.χ. «Οδηγοί αγοράς».</span>
          </div>
        ) : (
          <DndContext id="blog-cats" collisionDetection={underPointer} sensors={sensors} onDragStart={(e) => setDragId(String(e.active.id))} onDragMove={(e) => setDrop(target(e))}
            onDragCancel={() => { setDragId(null); setDrop(null); }}
            onDragEnd={(e) => { const t = target(e); setDragId(null); setDrop(null); if (!t) return; if (!t.ok) { setMsg({ ok: false, text: t.why! }); return; } move(String(e.active.id), t.parentId, t.index); }}>
            <ul data-help="blog.cats.tree" role="tree" aria-label="Δέντρο κατηγοριών blog" className={`m-0 p-0 list-none grid gap-1 ${busy ? "opacity-60" : ""}`}>
              {rows.map((r) => {
                const list = sibs(r.parentId), i = list.findIndex((s) => s.id === r.id);
                return <Row key={r.id} r={r} selected={sel === r.id} drop={drop?.over === r.id ? drop : null} faded={!!dragId && subtreeIds(cats, dragId).includes(r.id)} first={i === 0} last={i === list.length - 1} busy={busy}
                  onSelect={() => { setSel(r.id); setMsg(null); }} onUp={() => nudge(r, -1)} onDown={() => nudge(r, 1)} onAddChild={r.depth < MAX_DEPTH ? () => { setNewParent(r.id); setSel("new"); setMsg(null); } : undefined} />;
              })}
            </ul>
            <DragOverlay dropAnimation={null}>
              {dragged && (
                <div className="grid gap-1 w-max">
                  <div className="rounded-xl border-2 border-eu-navy bg-white shadow-lg px-3 py-2 font-bold text-eu-ink text-[length:var(--fs-14)] inline-flex items-center gap-2"><GripVertical className="size-4 text-eu-muted" aria-hidden />{dragged.name}</div>
                  <span className={`justify-self-start rounded-full px-2.5 py-1 font-bold text-[length:var(--fs-12)] ${drop && !drop.ok ? "bg-eu-red text-white" : "bg-eu-navy text-white"}`}>{hint}</span>
                </div>
              )}
            </DragOverlay>
          </DndContext>
        )}
      </section>

      <aside data-help="blog.cats.form" className="sticky top-3 rounded-xl border border-eu-line bg-white p-4 grid gap-3 min-w-0">
        {/* Κλειδί από την κατηγορία που έχει ήδη φορτώσει: αμέσως μετά τη δημιουργία το `sel` δείχνει σε εγγραφή που δεν έχει έρθει ακόμη, και η φόρμα άνοιγε άδεια. */}
        <CatForm key={current ? current.id : `new-${newParent}`} cat={current} cats={cats} newParent={newParent} busy={busy}
          onSave={(v) => start(async () => { const r = await saveCategoryAction(v); setMsg({ ok: r.ok, text: r.message }); if (r.ok) { if (r.id) setSel(r.id); router.refresh(); } })}
          onMove={(parentId) => current && move(current.id, parentId, sibs(parentId, current.id).length)}
          onDelete={() => current && run(() => deleteCategoryAction(current.id), () => setSel(null))} />
      </aside>
    </div>
  );
}

function Row({ r, selected, drop, faded, first, last, busy, onSelect, onUp, onDown, onAddChild }: { r: CatNode<AdminCat>; selected: boolean; drop: Drop | null; faded: boolean; first: boolean; last: boolean; busy: boolean; onSelect: () => void; onUp: () => void; onDown: () => void; onAddChild?: () => void }) {
  const { setNodeRef: dragNode, listeners, attributes } = useDraggable({ id: r.id });
  const { setNodeRef: dropNode } = useDroppable({ id: r.id });
  const line = drop && drop.mode !== "inside" ? (drop.ok ? "bg-eu-navy" : "bg-eu-red") : null;
  return (
    <li role="treeitem" aria-level={r.depth} aria-selected={selected} className={`${INDENT[r.depth] ?? "pl-16"} ${faded ? "opacity-40" : ""}`}>
      <div ref={dropNode} className={`relative flex items-center gap-1 rounded-xl border bg-white pr-1.5 min-h-12 ${drop?.mode === "inside" ? (drop.ok ? "border-eu-navy ring-2 ring-eu-navy/30 bg-eu-chip" : "border-eu-red ring-2 ring-eu-red/30") : selected ? "border-eu-navy bg-eu-chip/60" : "border-eu-line hover:border-eu-ink-3/50"}`}>
        {line && <span aria-hidden className={`absolute left-2 right-2 h-[3px] rounded-full ${line} ${drop!.mode === "before" ? "-top-[5px]" : "-bottom-[5px]"}`} />}
        <button ref={dragNode} type="button" {...listeners} {...attributes} aria-label={`Μετακίνηση: ${r.name}`} title="Σύρε για αλλαγή θέσης" className="shrink-0 w-9 self-stretch grid place-items-center rounded-l-xl text-eu-muted cursor-grab active:cursor-grabbing hover:bg-eu-surface hover:text-eu-navy touch-none"><GripVertical className="size-4" aria-hidden /></button>
        {r.depth > 1 && <CornerDownRight className="size-3.5 text-eu-muted shrink-0" aria-hidden />}
        <button type="button" onClick={onSelect} className="flex-1 min-w-0 flex items-center gap-2 text-left py-2">
          <span className="font-bold text-eu-ink text-[length:var(--fs-14)] truncate">{r.name}</span>
          {!r.visible && <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-eu-surface text-eu-muted font-bold text-[length:var(--fs-12)] px-2 py-0.5"><EyeOff className="size-3" aria-hidden />Κρυφή</span>}
        </button>
        <span className="shrink-0 text-eu-ink-3 text-[length:var(--fs-13)] tabular-nums px-1" title="Άρθρα σε αυτή την κατηγορία">{r._count.posts} {r._count.posts === 1 ? "άρθρο" : "άρθρα"}</span>
        <button type="button" disabled={first || busy} onClick={onUp} aria-label={`Πιο πάνω: ${r.name}`} className="shrink-0 size-8 grid place-items-center rounded-full text-eu-ink-3 hover:bg-eu-surface disabled:opacity-25"><ArrowUp className="size-4" aria-hidden /></button>
        <button type="button" disabled={last || busy} onClick={onDown} aria-label={`Πιο κάτω: ${r.name}`} className="shrink-0 size-8 grid place-items-center rounded-full text-eu-ink-3 hover:bg-eu-surface disabled:opacity-25"><ArrowDown className="size-4" aria-hidden /></button>
        {onAddChild ? <button type="button" onClick={onAddChild} aria-label={`Νέα υποκατηγορία στην ${r.name}`} title="Νέα υποκατηγορία" className="shrink-0 size-8 grid place-items-center rounded-full text-eu-blue hover:bg-eu-chip"><Plus className="size-4" aria-hidden /></button> : <span className="size-8 shrink-0" aria-hidden />}
      </div>
    </li>
  );
}

function CatForm({ cat, cats, newParent, busy, onSave, onMove, onDelete }: { cat: AdminCat | null; cats: AdminCat[]; newParent: string | null; busy: boolean; onSave: (v: { id?: string; name: string; slug: string; description: string; visible: boolean; parentId?: string | null }) => void; onMove: (parentId: string | null) => void; onDelete: () => void }) {
  const [name, setName] = useState(cat?.name ?? "");
  const [slug, setSlug] = useState(cat?.slug ?? "");
  const [slugEdited, setSlugEdited] = useState(!!cat);
  const [description, setDescription] = useState(cat?.description ?? "");
  const [visible, setVisible] = useState(cat?.visible ?? true);
  const [parentId, setParentId] = useState<string | null>(cat ? cat.parentId : newParent);
  const [confirm, setConfirm] = useState(false);
  const label = (c: AdminCat) => pathOf(cats, c.id).map((x) => x.name).join(" › ");
  // γονικές που επιτρέπονται: όχι η ίδια ή απόγονός της, και να χωρά στα 3 επίπεδα
  const probe = cat ? cats : [...cats, { id: "__new", parentId: null, sortNo: 0, name: "" } as AdminCat];
  const parents = flatTree(buildTree(cats)).filter((c) => canMove(probe, cat?.id ?? "__new", c.id).ok);
  const kids = cat ? cats.filter((c) => c.parentId === cat.id).length : 0;
  const blocked = !cat ? null : kids ? "Έχει υποκατηγορίες: μετακίνησε ή σβήσε πρώτα εκείνες." : cat._count.posts ? `Έχει ${cat._count.posts} άρθρα: άλλαξε πρώτα την κατηγορία τους, ή κρύψε την από το site.` : null;
  const shown = slugEdited ? slug : slugify(name);

  return (
    <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); onSave({ id: cat?.id, name, slug: shown, description, visible, parentId }); }}>
      <h3 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-16)]">{cat ? "Στοιχεία κατηγορίας" : "Νέα κατηγορία"}</h3>
      <Txt label="Όνομα" value={name} onChange={setName} max={40} placeholder="π.χ. Οδηγοί αγοράς" help="Έτσι φαίνεται στα φίλτρα του blog. Σύντομο, μία ή δύο λέξεις." />
      <Txt label="Διεύθυνση" value={shown} onChange={(v) => { setSlug(slugify(v)); setSlugEdited(true); }} mono help={<>Η σελίδα της κατηγορίας: <b className="font-mono text-eu-ink-2">/blog/k/{shown || "…"}</b>{cat && shown !== cat.slug ? " · η παλιά διεύθυνση θα οδηγεί στη νέα" : ""}</>} />
      <SelectField name="parent" label="Ανήκει σε" value={parentId ?? ""} onChange={(v) => { const p = v || null; setParentId(p); if (cat) onMove(p); }}
        options={[{ value: "", label: "Καμία (πρώτο επίπεδο)" }, ...parents.map((c) => ({ value: c.id, label: label(c) }))]} help={cat ? "Αλλάζει και με σύρσιμο στο δέντρο." : "Άφησέ το κενό για κατηγορία πρώτου επιπέδου."} />
      <Area label="Περιγραφή" value={description} onChange={setDescription} max={300} rows={3} help="Μία ή δύο προτάσεις κάτω από τον τίτλο της σελίδας της κατηγορίας. Τη διαβάζει και η Google." />
      <ToggleField name="visible" label="Φαίνεται στο site" help={visible ? "Εμφανίζεται στα φίλτρα και έχει δική της σελίδα." : "Κρυφή: δεν φαίνεται στα φίλτρα. Τα άρθρα της μένουν στη λίστα του blog."} checked={visible} onChange={setVisible} />
      <div className="flex flex-wrap items-center gap-2 pt-1">
        <button type="submit" disabled={busy || !name.trim()} className="inline-flex items-center gap-1.5 rounded-full bg-eu-navy text-white font-bold text-[length:var(--fs-14)] px-5 min-h-11 hover:bg-eu-blue disabled:opacity-50">{busy && <Loader2 className="size-4 animate-spin" aria-hidden />}{cat ? "Αποθήκευση" : "Δημιουργία"}</button>
        {cat?.visible && <a href={`/blog/k/${cat.slug}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-full px-3 min-h-11 font-bold text-eu-ink-3 text-[length:var(--fs-13)] hover:bg-eu-surface">Στο site <ExternalLink className="size-3.5" aria-hidden /></a>}
      </div>
      {cat && (
        <div className="border-t border-eu-line pt-3 grid gap-1.5">
          {confirm ? (
            <div role="alertdialog" aria-label="Επιβεβαίωση διαγραφής" className="grid gap-2 rounded-xl bg-eu-red/10 p-3">
              <span className="font-bold text-eu-ink text-[length:var(--fs-14)]">Να διαγραφεί η «{cat.name}»; Δεν αναιρείται.</span>
              <span className="flex gap-2">
                <button type="button" onClick={onDelete} disabled={busy} className="rounded-full bg-eu-red text-white font-bold text-[length:var(--fs-13)] px-4 min-h-9">Διαγραφή</button>
                <button type="button" onClick={() => setConfirm(false)} className="rounded-full border border-eu-line bg-white font-bold text-eu-ink-2 text-[length:var(--fs-13)] px-4 min-h-9">Άκυρο</button>
              </span>
            </div>
          ) : (
            <button type="button" disabled={!!blocked || busy} onClick={() => setConfirm(true)} className="justify-self-start inline-flex items-center gap-1.5 rounded-full px-3 min-h-9 font-bold text-eu-red text-[length:var(--fs-13)] hover:bg-eu-red/10 disabled:text-eu-muted disabled:hover:bg-transparent"><Trash2 className="size-4" aria-hidden />Διαγραφή κατηγορίας</button>
          )}
          {blocked && <span className="text-eu-ink-3 text-[length:var(--fs-13)]">{blocked}</span>}
        </div>
      )}
    </form>
  );
}
