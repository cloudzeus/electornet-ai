"use client";

import { Fragment, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { DndContext, KeyboardSensor, PointerSensor, useDraggable, useDroppable, useSensor, useSensors } from "@dnd-kit/core";
import { ArrowDown, ArrowUp, EyeOff, GripVertical, Lock, Pencil } from "lucide-react";
import { underPointer } from "@/components/admin/blog/dnd";
import type { PickProduct } from "@/app/admin/(shell)/cms/brand-stores/actions";
import { WL_SECTION_LABEL, type WellnessDoc, type WlSection } from "@/lib/wellness/model";

/** Άρθρο για τις κάρτες της βιτρίνας στη μικρογραφία. */
export type WlArt = { cat: string; slug: string; title: string; cover: string | null; at: number };
export type SelKey = "hero" | WlSection;

const price = (n: number | null) => (n == null ? "" : n.toLocaleString("el-GR", { minimumFractionDigits: n % 1 ? 2 : 0 }) + " €");

/** Η σελίδα /wellness σε μικρογραφία: πατάς ένα κομμάτι και το ρυθμίζεις δίπλα· σέρνεις την ετικέτα του για να αλλάξεις τη σειρά. */
export function Miniature({ doc, info, arts, magazine, sel, onSel, onSections }: {
  doc: WellnessDoc;
  info: Record<string, PickProduct>;
  arts: WlArt[];
  magazine: { title: string; live: boolean } | null;
  sel: SelKey;
  onSel: (k: SelKey) => void;
  onSections: (s: WlSection[]) => void;
}) {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(KeyboardSensor));
  const [active, setActive] = useState<WlSection | null>(null);
  const move = (from: number, to: number) => {
    if (from < 0 || to < 0 || to >= doc.sections.length || from === to) return;
    const next = [...doc.sections];
    next.splice(to, 0, ...next.splice(from, 1));
    onSections(next);
  };

  const prods = doc.showcaseIds.flatMap((id) => (info[id] ? [info[id]] : []));
  const cards = useMemo(() => {
    const seen = new Set<string>();
    return arts.filter((a) => doc.blogCategories.includes(a.cat) && !seen.has(a.slug) && !!seen.add(a.slug)).sort((a, b) => b.at - a.at).slice(0, 5);
  }, [arts, doc.blogCategories]);

  const missingHref = doc.themes.filter((t) => !t.href).length;
  const bodies: Record<WlSection, { node: ReactNode; status: string; warn?: boolean }> = {
    themes: {
      node: (
        <div className="grid grid-cols-4 gap-2">
          {doc.themes.map((t, i) => (
            <div key={i} className="overflow-hidden rounded-lg bg-eu-surface">
              <div className="relative h-16 bg-eu-chip">{t.image && <img src={t.image} alt="" className="absolute inset-0 size-full object-cover" />}</div>
              <p className="m-0 px-2 py-1.5 font-bold text-eu-ink text-[length:var(--fs-12)] leading-tight line-clamp-2">{t.title}</p>
            </div>
          ))}
        </div>
      ),
      status: missingHref ? `${missingHref} κάρτες χωρίς σύνδεσμο` : "✓ και οι 4 με σύνδεσμο",
      warn: missingHref > 0,
    },
    showcase: {
      node: <VitrinaBody prods={prods} cards={cards} />,
      status: `${prods.length} προϊόντα + ${cards.length} άρθρα (αυτόματα από το Blog)`,
      warn: prods.length === 0,
    },
    calc: {
      node: (
        <div className="grid grid-cols-[1.3fr_1fr] gap-2.5">
          <div className="grid content-center gap-1.5 rounded-xl bg-eu-navy p-4">
            <h4 className="m-0 font-heading font-bold text-white text-[length:var(--fs-14)]">{doc.calc.title}</h4>
            <p className="m-0 text-white/70 text-[length:var(--fs-12)] line-clamp-2">{doc.calc.text}</p>
            <div className="flex flex-wrap gap-1.5">
              {["BMI", "Θερμίδες", "Μέση/ύψος"].map((c) => <span key={c} className="rounded-full bg-white/15 px-2.5 py-0.5 font-bold text-white text-[length:var(--fs-12)]">{c}</span>)}
            </div>
          </div>
          <div className="grid content-center gap-1 rounded-xl border border-eu-line p-3 text-center text-[length:var(--fs-12)] text-eu-muted">
            Περιοδικό Wellness
            {magazine ? <b className={magazine.live ? "text-eu-ink" : "text-eu-amber"}>{magazine.title}{magazine.live ? "" : " (μη δημοσιευμένο)"}</b> : <b className="text-eu-amber">χωρίς τεύχος — δεν θα φανεί</b>}
          </div>
        </div>
      ),
      status: !magazine ? "διάλεξε τεύχος περιοδικού" : !magazine.live ? "το τεύχος δεν είναι δημοσιευμένο" : "✓ με περιοδικό: " + magazine.title,
      warn: !magazine || !magazine.live,
    },
  };

  return (
    <DndContext id="wl-mini" collisionDetection={underPointer} sensors={sensors}
      onDragStart={(e) => setActive(e.active.id as WlSection)}
      onDragCancel={() => setActive(null)}
      onDragEnd={(e) => { setActive(null); if (e.over && e.over.id !== e.active.id) move(doc.sections.indexOf(e.active.id as WlSection), doc.sections.indexOf(e.over.id as WlSection)); }}>
      <div className="grid gap-4 pt-1.5">
        <Frame k="hero" title="Hero — πάντα πρώτο" locked sel={sel === "hero"} onSel={() => onSel("hero")}
          status={doc.visible ? "✓ δημόσια ορατή ενότητα" : "κρυμμένη από τον κόσμο"} warn={!doc.visible}>
          <div className="relative h-36 overflow-hidden rounded-xl bg-eu-navy">
            {doc.hero.image && <img src={doc.hero.image} alt="" className="absolute inset-0 size-full object-cover" />}
            <div className="absolute inset-0 bg-gradient-to-r from-[rgb(13_23_48/0.85)] via-[rgb(13_23_48/0.4)] to-transparent" />
            {!doc.visible && <span className="absolute top-2 right-2 inline-flex items-center gap-1 rounded-full bg-white/90 px-2.5 py-1 font-bold text-eu-ink-2 text-[length:var(--fs-12)]"><EyeOff className="size-3.5" aria-hidden /> κρυφή</span>}
            <div className="relative grid h-full max-w-sm content-center gap-1 px-5">
              <h4 className="m-0 font-heading font-bold text-white text-[length:var(--fs-20)]">{doc.hero.title}</h4>
              <p className="m-0 text-white/80 text-[length:var(--fs-12)] line-clamp-2">{doc.hero.sub}</p>
            </div>
          </div>
        </Frame>

        <Zone label="Κάτω από το hero" />

        {doc.sections.map((s, i) => (
          <Fragment key={s}>
            <Frame k={s} n={i + 1} title={WL_SECTION_LABEL[s]} sel={sel === s} dim={active === s} onSel={() => onSel(s)}
              status={bodies[s].status} warn={bodies[s].warn}
              moveUp={i > 0 ? () => move(i, i - 1) : undefined} moveDown={i < doc.sections.length - 1 ? () => move(i, i + 1) : undefined}>
              {bodies[s].node}
            </Frame>
            {s === "showcase" && <Zone label="Μετά τη βιτρίνα" />}
          </Fragment>
        ))}

        <Zone label="Τέλος σελίδας" />
      </div>
    </DndContext>
  );
}

function VitrinaBody({ prods, cards }: { prods: PickProduct[]; cards: WlArt[] }) {
  if (!prods.length && !cards.length) return <p className="m-0 rounded-xl bg-eu-surface p-4 text-eu-muted text-[length:var(--fs-13)]">Άδεια βιτρίνα — πρόσθεσε προϊόντα και τσέκαρε κατηγορίες Blog στις ρυθμίσεις δίπλα.</p>;
  const cells: ReactNode[] = [];
  let c = 0;
  prods.slice(0, 6).forEach((p, i) => {
    cells.push(
      <div key={p.id} className="grid content-start gap-1 rounded-lg border border-eu-line bg-white p-2">
        <div className="relative h-14">{p.image && <img src={p.image} alt="" className="absolute inset-0 size-full object-contain" />}</div>
        <p className="m-0 font-bold text-eu-ink text-[length:var(--fs-12)] leading-tight line-clamp-2">{p.title}</p>
        <b className="text-eu-navy text-[length:var(--fs-12)] tabular-nums">{price(p.price)}</b>
      </div>,
    );
    if (i % 2 === 1 && c < cards.length) {
      const a = cards[c++];
      cells.push(
        <div key={a.slug} className="relative grid min-h-24 content-end overflow-hidden rounded-lg bg-eu-navy">
          {a.cover && <img src={a.cover} alt="" className="absolute inset-0 size-full object-cover" />}
          <span className="absolute top-1.5 left-1.5 rounded-full bg-eu-yellow px-2 py-0.5 font-bold text-eu-navy text-[length:var(--fs-12)]">Άρθρο</span>
          <p className="relative m-0 bg-gradient-to-t from-[rgb(13_23_48/0.9)] to-transparent p-2 pt-5 font-bold text-white text-[length:var(--fs-12)] leading-tight line-clamp-2">{a.title}</p>
        </div>,
      );
    }
  });
  const extra = prods.length - 6 + (cards.length - c);
  if (extra > 0) cells.push(<div key="more" className="grid place-items-center rounded-lg bg-eu-surface font-bold text-eu-muted text-[length:var(--fs-13)]">+{extra} ακόμη</div>);
  return <div className="grid grid-cols-4 gap-2">{cells}</div>;
}

function Zone({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-1.5 rounded-xl border-2 border-dashed border-eu-line bg-white/70 px-3.5 py-2 text-eu-muted text-[length:var(--fs-13)]">
      <span className="font-bold text-eu-navy">Ζώνη banners</span> · {label}
      <Link href="/admin/cms/pages/wellness" className="ml-auto font-bold text-eu-blue hover:underline">Άνοιξέ τη →</Link>
    </div>
  );
}

function Frame({ k, n, title, locked, sel, dim, status, warn, moveUp, moveDown, onSel, children }: {
  k: SelKey; n?: number; title: string; locked?: boolean; sel: boolean; dim?: boolean; status: string; warn?: boolean;
  moveUp?: () => void; moveDown?: () => void; onSel: () => void; children: ReactNode;
}) {
  const { setNodeRef: dropRef, isOver } = useDroppable({ id: k, disabled: locked });
  const { setNodeRef: dragRef, attributes, listeners } = useDraggable({ id: k, disabled: locked });
  return (
    <div ref={dropRef} onClick={onSel}
      className={`relative rounded-2xl border-2 bg-white cursor-pointer ${sel ? "border-eu-blue shadow-[0_0_0_3px_rgb(31_79_216/0.12)]" : isOver ? "border-eu-blue" : "border-eu-line/60 hover:border-eu-blue/50"} ${dim ? "opacity-50" : ""}`}>
      <span className={`absolute -top-3 left-3 z-10 inline-flex items-center gap-0.5 rounded-full py-0.5 pl-1.5 pr-3 font-bold text-white text-[length:var(--fs-12)] ${sel ? "bg-eu-blue" : "bg-eu-navy"}`}>
        {locked ? <Lock className="mx-1 size-3.5" aria-hidden /> : (
          <>
            <button type="button" ref={dragRef} {...attributes} {...listeners} aria-label={`Μετακίνηση: ${title}`}
              className="grid size-6 cursor-grab place-items-center rounded-full hover:bg-white/20 active:cursor-grabbing touch-none"><GripVertical className="size-4" aria-hidden /></button>
            <button type="button" disabled={!moveUp} onClick={(e) => { e.stopPropagation(); moveUp?.(); }} aria-label={`Πιο πάνω: ${title}`}
              className="grid size-6 place-items-center rounded-full hover:bg-white/20 disabled:opacity-30"><ArrowUp className="size-3.5" aria-hidden /></button>
            <button type="button" disabled={!moveDown} onClick={(e) => { e.stopPropagation(); moveDown?.(); }} aria-label={`Πιο κάτω: ${title}`}
              className="grid size-6 place-items-center rounded-full hover:bg-white/20 disabled:opacity-30"><ArrowDown className="size-3.5" aria-hidden /></button>
          </>
        )}
        <span className="ml-1">{n != null ? `${n} · ` : ""}{title}</span>
      </span>
      <button type="button" onClick={onSel} aria-pressed={sel}
        className="absolute -top-3 right-3 z-10 inline-flex items-center gap-1.5 rounded-full border border-eu-line bg-white px-3 py-1 font-bold text-eu-navy shadow-sm text-[length:var(--fs-12)] hover:border-eu-blue">
        <Pencil className="size-3.5" aria-hidden /> Αλλαγή
      </button>
      <div className="p-2.5 pt-4">{children}</div>
      <span className={`absolute -bottom-2.5 right-3 rounded-full border border-eu-line bg-white px-2.5 py-0.5 font-bold text-[length:var(--fs-12)] ${warn ? "text-eu-amber" : "text-eu-green"}`}>{warn ? "⚠ " : ""}{status}</span>
    </div>
  );
}
