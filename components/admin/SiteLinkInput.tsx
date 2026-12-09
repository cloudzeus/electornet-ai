"use client";
import { useEffect, useId, useState } from "react";
import { Check } from "lucide-react";
import { matchPages, type LinkPage } from "@/lib/promo/banner-wizard-core";
import { cleanHref } from "@/lib/href";
import { productPagesAction, sitePagesAction } from "@/app/admin/(shell)/site-pages-actions";

let cached: Promise<LinkPage[]> | null = null;
const loadPages = () => (cached ??= sitePagesAction().catch(() => { cached = null; return []; }));
// «/https://…» και «/www…» δεν είναι σελίδα του site: περνούσαν ως διαδρομή και έβγαζαν 404
const okHref = (h: string) => !h || /^\/(?!\/|https?:|www\.)\S*$/.test(h) || /^https:\/\/\S+$/.test(h) || /^mailto:\S+@\S+$/i.test(h);

/**
 * Πεδίο συνδέσμου με τις σελίδες του site: γράφεις «/» και βγαίνουν όλες (βασικές, landing, κατηγορίες, μάρκες, καταστήματα,
 * υπηρεσίες, κατηγορίες και άρθρα του blog)· γράφεις λέξη και φιλτράρονται, μαζί με προϊόντα που ταιριάζουν. Πατάς μία και μπαίνει η διεύθυνσή της.
 * Δέχεται και δική σου διεύθυνση (/…, https://…, mailto:).
 */
export function SiteLinkInput({ value, onChange, label = "Σύνδεσμος", inputClass, help, quick }: { value: string; onChange: (v: string) => void; label?: string; inputClass: string; help?: string; /** έτοιμη επιλογή με ένα πάτημα, π.χ. η σελίδα του προϊόντος που έχει ήδη το slide */ quick?: { label: string; href: string } | null }) {
  const id = useId();
  const [pages, setPages] = useState<LinkPage[]>([]);
  const [products, setProducts] = useState<LinkPage[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  useEffect(() => { let on = true; void loadPages().then((p) => { if (on) setPages(p); }); return () => { on = false; }; }, []);
  const now = pages.find((p) => p.href === value) ?? products.find((p) => p.href === value);
  const q = now ? "" : value;
  const term = q.trim().replace(/^\//, "");
  useEffect(() => {
    let on = true;
    if (!open || term.length < 2 || /^https?:|^mailto:/i.test(q)) return;
    const t = setTimeout(() => { void productPagesAction(term).then((r) => { if (on) setProducts(r); }).catch(() => {}); }, 250);
    return () => { on = false; clearTimeout(t); };
  }, [term, q, open]);
  const all = matchPages(pages, q);
  const shown = term.length >= 2 && !/^https?:|^mailto:/i.test(q) ? products : [];
  const hits = [...all.slice(0, 40), ...shown];
  const pick = (p: LinkPage) => { onChange(p.href); setOpen(false); };
  const show = open && hits.length > 0;
  return (
    <div className="grid gap-1 min-w-0 relative">
      <label htmlFor={id} className="font-bold text-eu-ink-2 text-[length:var(--fs-13)]">{label}</label>
      <input id={id} className={inputClass} value={value} role="combobox" aria-expanded={show} aria-controls={`${id}-l`} aria-autocomplete="list" autoComplete="off" spellCheck={false}
        onChange={(e) => { onChange(e.target.value); setOpen(true); setActive(0); }} onFocus={() => setOpen(true)} onBlur={() => { setOpen(false); const c = cleanHref(value); if (c !== value) onChange(c); }}
        onKeyDown={(e) => {
          if (!show) return;
          if (e.key === "Escape") { e.stopPropagation(); setOpen(false); }
          else if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(hits.length - 1, a + 1)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
          else if (e.key === "Enter") { e.preventDefault(); if (hits[active]) pick(hits[active]); }
        }}
        placeholder="Γράψε / για τις σελίδες του site, ή https://…" />
      {now ? <span className="inline-flex items-center gap-1.5 text-eu-green font-bold text-[length:var(--fs-12)]"><Check className="size-4" aria-hidden />{now.kind}: {now.label}</span>
        : !okHref(value) && !show ? <span role="alert" className="text-eu-red font-bold text-[length:var(--fs-12)]">Ο σύνδεσμος ξεκινά με / (σελίδα του site), https:// ή mailto:. Γράψε / και διάλεξε σελίδα.</span>
        : <span className="text-eu-muted text-[length:var(--fs-12)]">{help ?? "Γράψε / για να δεις όλες τις σελίδες, ή το όνομά τους."}</span>}
      {quick && (
        // ένα πάτημα βάζει τη διεύθυνση του προϊόντος που έχει ήδη το slide· ξετσεκάρισμα αδειάζει το πεδίο
        <label className="inline-flex items-start gap-1.5 cursor-pointer text-[length:var(--fs-12)]">
          <input type="checkbox" checked={quick.href === value} onChange={(e) => { onChange(e.target.checked ? quick.href : ""); setOpen(false); }} className="mt-0.5 size-4 accent-eu-navy cursor-pointer" />
          <span className="font-bold text-eu-ink-2">{quick.label}</span>
        </label>
      )}
      {show && (
        <ul id={`${id}-l`} role="listbox" aria-label="Σελίδες του site" className="absolute z-30 left-0 right-0 top-full mt-1 m-0 p-1 list-none grid gap-0.5 rounded-xl border border-eu-line bg-white shadow-lg max-h-72 overflow-auto overscroll-contain">
          {hits.map((p, i) => (
            // onMouseDown: η επιλογή γίνεται πριν φύγει η εστίαση από το πεδίο (αλλιώς η λίστα κλείνει πριν το κλικ)
            <li key={`${p.kind}${p.href}`} role="option" aria-selected={i === active}><button type="button" tabIndex={-1} onMouseEnter={() => setActive(i)} onMouseDown={(e) => { e.preventDefault(); pick(p); }} className={`w-full grid grid-cols-[1fr_auto] gap-x-2 rounded-lg px-2.5 py-1.5 text-left cursor-pointer ${i === active ? "bg-eu-chip" : ""}`}>
              <span className="font-bold text-eu-ink text-[length:var(--fs-13)] truncate">{p.label}</span>
              <span className="text-eu-muted text-[length:var(--fs-12)]">{p.kind}</span>
              <span className="font-mono text-eu-ink-3 text-[length:var(--fs-12)] truncate col-span-2">{p.href}</span>
            </button></li>
          ))}
          {all.length > 40 && <li className="px-2.5 py-1.5 text-eu-muted text-[length:var(--fs-12)]">και άλλες {all.length - 40}· γράψε λίγα γράμματα για να τις βρεις</li>}
        </ul>
      )}
    </div>
  );
}
