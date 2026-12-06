"use client";

import { useState } from "react";
import { DndContext, KeyboardSensor, PointerSensor, useDraggable, useDroppable, useSensor, useSensors } from "@dnd-kit/core";
import { ArrowDown, ArrowUp, GripVertical } from "lucide-react";
import { underPointer } from "@/components/admin/blog/dnd";
import { WL_SECTION_LABEL, type WlSection } from "@/lib/wellness/model";

/** Σειρά ενοτήτων της σελίδας /wellness: σύρσιμο από τη λαβή ή βέλη. Το hero μένει πάντα πρώτο. */
export function SectionOrder({ order, onChange }: { order: WlSection[]; onChange: (o: WlSection[]) => void }) {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(KeyboardSensor));
  const [active, setActive] = useState<WlSection | null>(null);
  const move = (from: number, to: number) => {
    if (from < 0 || to < 0 || to >= order.length || from === to) return;
    const next = [...order];
    next.splice(to, 0, ...next.splice(from, 1));
    onChange(next);
  };
  return (
    <DndContext id="wl-sections" collisionDetection={underPointer} sensors={sensors}
      onDragStart={(e) => setActive(e.active.id as WlSection)}
      onDragCancel={() => setActive(null)}
      onDragEnd={(e) => { setActive(null); if (e.over && e.over.id !== e.active.id) move(order.indexOf(e.active.id as WlSection), order.indexOf(e.over.id as WlSection)); }}>
      <ol className="m-0 p-0 list-none grid gap-1.5">
        {order.map((s, i) => <Row key={s} id={s} i={i} n={order.length} dim={active === s} move={move} />)}
      </ol>
    </DndContext>
  );
}

function Row({ id, i, n, dim, move }: { id: WlSection; i: number; n: number; dim: boolean; move: (f: number, t: number) => void }) {
  const { setNodeRef: dropRef, isOver } = useDroppable({ id });
  const { setNodeRef: dragRef, attributes, listeners } = useDraggable({ id });
  return (
    <li ref={dropRef} className={`flex items-center gap-2 rounded-xl border-2 bg-white px-2 min-h-12 ${isOver ? "border-eu-blue" : "border-eu-line"} ${dim ? "opacity-50" : ""}`}>
      <button type="button" ref={dragRef} {...attributes} {...listeners} aria-label={`Μετακίνηση: ${WL_SECTION_LABEL[id]}`}
        className="grid place-items-center size-9 rounded-lg text-eu-muted hover:bg-eu-surface cursor-grab active:cursor-grabbing touch-none">
        <GripVertical className="size-5" aria-hidden />
      </button>
      <span className="grid size-7 shrink-0 place-items-center rounded-full bg-eu-chip font-extrabold text-eu-navy text-[length:var(--fs-13)]">{i + 1}</span>
      <span className="flex-1 min-w-0 truncate font-bold text-eu-ink text-[length:var(--fs-14)]">{WL_SECTION_LABEL[id]}</span>
      <button type="button" aria-label={`Πιο πάνω: ${WL_SECTION_LABEL[id]}`} disabled={i === 0} onClick={() => move(i, i - 1)}
        className="grid place-items-center size-9 rounded-lg text-eu-ink-2 hover:bg-eu-surface disabled:opacity-30"><ArrowUp className="size-4" aria-hidden /></button>
      <button type="button" aria-label={`Πιο κάτω: ${WL_SECTION_LABEL[id]}`} disabled={i === n - 1} onClick={() => move(i, i + 1)}
        className="grid place-items-center size-9 rounded-lg text-eu-ink-2 hover:bg-eu-surface disabled:opacity-30"><ArrowDown className="size-4" aria-hidden /></button>
    </li>
  );
}
