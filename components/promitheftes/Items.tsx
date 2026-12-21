"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Camera, Check } from "lucide-react";
import { Card, focusRing } from "@/components/synergaton/ui";
import { itemMisses, MISS_LABEL, missCount, products, type ItemLine, type Miss } from "@/lib/suppliers/core";

const MISSES: Miss[] = ["photos", "text", "specs"];

/**
 * Ο κατάλογος του προμηθευτή, ένα προϊόν ανά γραμμή: πράσινο ✓ σε ό,τι έχουμε, κίτρινο «Λείπει» σε ό,τι ζητάμε. Πρώτα
 * τα σύνολα («97 είναι πλήρη»), ώστε να δει τη δουλειά που μένει πριν διαβάσει γραμμές. Το φιλτράρισμα γίνεται εδώ:
 * οι γραμμές έχουν ήδη έρθει με τη σελίδα.
 */
export function Items({ lines, total, photosHref }: { lines: ItemLine[]; total: number; photosHref: string }) {
  const [only, setOnly] = useState<Miss | "gap" | "all">("gap");
  const rows = useMemo(() => lines.map((l) => ({ l, m: itemMisses(l) })), [lines]);
  const counts = useMemo(() => ({
    gap: rows.filter((r) => missCount(r.l)).length,
    full: rows.filter((r) => !missCount(r.l)).length,
    ...Object.fromEntries(MISSES.map((k) => [k, rows.filter((r) => r.m[k]).length])) as Record<Miss, number>,
  }), [rows]);
  const shown = rows.filter((r) => only === "all" || (only === "gap" ? missCount(r.l) > 0 : r.m[only]));

  const tile = (n: number, label: string, tone: "" | "ok" | "gap") => (
    <div key={label} className="rounded-xl border border-eu-line bg-white p-3">
      <div className={`font-heading font-extrabold text-[length:var(--fs-22)] leading-none tabular-nums ${tone === "ok" ? "text-eu-green" : tone === "gap" ? "text-eu-amber" : "text-eu-ink"}`}>{n.toLocaleString("el-GR")}</div>
      <div className="mt-1 text-eu-muted text-[length:var(--fs-12)]">{label}</div>
    </div>
  );
  const chip = (key: Miss | "gap" | "all", label: string, n: number) => (
    <button key={key} type="button" onClick={() => setOnly(key)} aria-pressed={only === key}
      className={`min-h-9 rounded-full border px-3 font-bold text-[length:var(--fs-13)] ${focusRing} ${only === key ? "border-eu-blue/30 bg-eu-chip text-eu-navy" : "border-eu-line bg-white text-eu-ink-3"}`}>
      {label} · {n.toLocaleString("el-GR")}
    </button>
  );

  return (
    <Card className="grid gap-4 p-4 sm:p-5" data-help="portal.items">
      <div className="grid gap-1">
        <h2 className="m-0 font-heading font-extrabold text-eu-ink text-[length:var(--fs-18)]">Τα προϊόντα σας, ένα‑ένα</h2>
        <p className="m-0 text-eu-ink-3 text-[length:var(--fs-15)]">Ό,τι έχουμε σήμερα στο euronics.gr από εσάς. Τα κίτρινα είναι αυτά που σας ζητάμε — τα ίδια ακριβώς θα βρείτε και στο Excel. Την <b>τιμή χονδρικής και τη διαθεσιμότητα</b> τις ζητάμε για όλα, στο Excel.</p>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {tile(total, "προϊόντα σας", "")}
        {tile(counts.full, "είναι πλήρη", "ok")}
        {tile(counts.gap, "τους λείπει κάτι", "gap")}
        {tile(counts.photos, "χωρίς φωτογραφίες", "gap")}
        {tile(counts.text, "χωρίς περιγραφή", "gap")}
      </div>
      <div className="flex flex-wrap gap-2">
        {chip("gap", "Λείπει κάτι", counts.gap)}
        {chip("all", "Όλα", rows.length)}
        {MISSES.map((k) => chip(k, MISS_LABEL[k], counts[k]))}
      </div>
      {shown.length === 0 ? (
        <p className="m-0 rounded-xl bg-eu-surface p-4 text-eu-ink-2 text-[length:var(--fs-15)]">Δεν υπάρχει προϊόν σε αυτή την κατηγορία. Ευχαριστούμε!</p>
      ) : (
        <div className="eu-scroll-inset max-h-[32rem] overflow-auto rounded-xl border border-eu-line">
          <table className="w-full border-collapse text-[length:var(--fs-14)]">
            <thead>
              <tr>
                <th scope="col" className="sticky top-0 z-1 border-eu-line border-b bg-white px-3 py-2 text-left font-bold text-eu-muted text-[length:var(--fs-12)]">Προϊόν</th>
                {MISSES.map((k) => <th key={k} scope="col" className="sticky top-0 z-1 border-eu-line border-b bg-white px-3 py-2 text-left font-bold text-eu-muted text-[length:var(--fs-12)]">{MISS_LABEL[k]}</th>)}
                <th scope="col" className="sticky top-0 z-1 border-eu-line border-b bg-white px-3 py-2" />
              </tr>
            </thead>
            <tbody>
              {shown.map(({ l, m }) => (
                <tr key={l.code} className="border-eu-line border-b last:border-0">
                  <td className="px-3 py-2">
                    <b className="block font-bold text-eu-ink">{l.title}</b>
                    <span className="text-eu-muted text-[length:var(--fs-12)]">Κωδ. {l.code}{l.barcode ? ` · ${l.barcode}` : ""}{l.brand ? ` · ${l.brand}` : ""}</span>
                  </td>
                  {MISSES.map((k) => (
                    <td key={k} className="px-3 py-2 align-middle">
                      {m[k]
                        ? <span className="inline-flex items-center rounded-full bg-eu-amber/10 px-2 py-0.5 font-extrabold text-eu-amber text-[length:var(--fs-12)]">{k === "photos" && l.photos ? `${l.photos} από 3` : "Λείπει"}</span>
                        : <span className="inline-flex items-center gap-1 font-extrabold text-eu-green text-[length:var(--fs-13)]"><Check className="size-4" aria-hidden />{k === "photos" ? l.photos : k === "specs" ? l.specs : ""}</span>}
                    </td>
                  ))}
                  <td className="px-3 py-2 text-right">
                    {m.photos && <Link href={photosHref} className={`inline-flex min-h-9 items-center gap-1 whitespace-nowrap rounded-full border border-eu-line px-3 font-bold text-eu-blue text-[length:var(--fs-12)] ${focusRing}`}><Camera className="size-4" aria-hidden />Ανέβασε φωτό</Link>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="m-0 text-eu-muted text-[length:var(--fs-13)]">
        {total > lines.length ? `Δείχνουμε τα πρώτα ${products(lines.length)} από ${total.toLocaleString("el-GR")}· το Excel τα έχει όλα. ` : ""}
        Οι δικές μας τιμές πώλησης δεν φαίνονται εδώ.
      </p>
    </Card>
  );
}
