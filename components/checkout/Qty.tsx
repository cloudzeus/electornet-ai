"use client";

import { Minus, Plus } from "lucide-react";
import { copyOf } from "@/lib/cms/copy";

const c = copyOf("cart");

/** Ποσότητα γραμμής καλαθιού (− / +), ίδια στο καλάθι και στη σύνοψη του checkout. Κουμπιά 44 px για αφή. */
export function Qty({ qty, onChange }: { qty: number; onChange: (q: number) => void }) {
  return (
    <div className="inline-flex items-center border-2 border-eu-line rounded-full bg-white">
      <button type="button" aria-label={c.ligotera} onClick={() => onChange(qty - 1)} className="size-11 inline-flex items-center justify-center rounded-l-full hover:bg-eu-surface">
        <Minus className="size-4" aria-hidden />
      </button>
      <span className="w-8 text-center font-extrabold tabular-nums text-[length:var(--fs-16)]">{qty}</span>
      <button type="button" aria-label={c.perissotera} onClick={() => onChange(qty + 1)} className="size-11 inline-flex items-center justify-center rounded-r-full hover:bg-eu-surface">
        <Plus className="size-4" aria-hidden />
      </button>
    </div>
  );
}
