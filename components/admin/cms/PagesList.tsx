"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChevronRight, CircleAlert, Copy, ExternalLink, Loader2, Plus, Search, TriangleAlert, X } from "lucide-react";
import { slugify } from "@/lib/slug";
import { slugProblem } from "@/lib/cms/custom-pages-core";
import { STARTERS, starterPage, type Starter } from "@/lib/cms/custom-pages-starter";
import { createPageAction, duplicatePageAction } from "@/app/admin/(shell)/cms/pages/actions";
import { StatusPill } from "@/components/admin/settings/ui";

export type PageType = "home" | "landing" | "promo" | "brand" | "info";
export type PageRow = {
  key: string; name: string; path: string; type: PageType;
  /** ok = το site δείχνει ό,τι έχει ο editor · pend = δημοσιευμένη με αλλαγές που δεν έχουν βγει · draft = δεν φαίνεται στο site */
  status: "ok" | "pend" | "draft";
  /** τελευταία αλλαγή, έτοιμη για εμφάνιση (π.χ. «28 Δεκ») */
  at: string | null;
  needs?: string; bad?: boolean; edit: string;
};
const TYPES: Record<PageType, string> = { home: "Αρχική", landing: "Αυτόνομη", promo: "Προσφοράς", brand: "Μάρκας", info: "Πληροφοριακή" };
const STATUS = { ok: ["live", "Δημοσιευμένη"], pend: ["incomplete", "Αλλαγές που δεν έχουν βγει"], draft: ["off", "Πρόχειρη"] } as const;
const TILES: { key: string; label: string; what: string; test: (r: PageRow) => boolean; tone?: "warn" | "bad" }[] = [
  { key: "live", label: "Στο site", what: "τις βλέπουν οι επισκέπτες", test: (r) => r.status !== "draft" },
  { key: "draft", label: "Πρόχειρες", what: "δεν φαίνονται ακόμη", test: (r) => r.status === "draft" },
  { key: "pend", label: "Με αλλαγές που δεν έχουν βγει", what: "άνοιξέ τες: δημοσίευσε ή ακύρωσε", test: (r) => r.status === "pend", tone: "warn" },
  { key: "bad", label: "Θέλουν προσοχή", what: "δες τη στήλη «Τι θέλει»", test: (r) => !!r.bad, tone: "bad" },
];
const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Όλες οι σελίδες του site που αλλάζει ο διαχειριστής, σε μία λίστα: τι είναι, αν φαίνεται, τι θέλει, και άνοιγμα στον editor της. */
export function PagesList({ rows }: { rows: PageRow[] }) {
  const [q, setQ] = useState("");
  const [type, setType] = useState<PageType | "">("");
  const [tile, setTile] = useState("");
  const [adding, setAdding] = useState(false);
  const [copying, setCopying] = useState<PageRow | null>(null);
  const shown = rows.filter((r) => (!type || r.type === type) && (!tile || TILES.find((t) => t.key === tile)!.test(r)) && (!q || norm(`${r.name} ${r.path}`).includes(norm(q))));
  const types = (Object.keys(TYPES) as PageType[]).filter((t) => rows.some((r) => r.type === t));

  return (
    <div className="grid gap-3 min-w-0">
      <div data-help="pages.tiles" className="grid grid-cols-4 gap-2">
        {TILES.map((t) => {
          const n = rows.filter(t.test).length, on = tile === t.key;
          // ο αριθμός χρωματίζεται μόνο όταν υπάρχει κάτι να γίνει
          const tone = n && t.tone === "bad" ? "text-eu-red" : n && t.tone === "warn" ? "text-eu-amber" : "text-eu-ink";
          return (
            <button key={t.key} type="button" aria-pressed={on} onClick={() => setTile(on ? "" : t.key)} className={`grid gap-0.5 text-left rounded-xl border bg-white px-3 py-2 hover:border-eu-navy ${on ? "border-eu-navy ring-2 ring-eu-navy/25" : "border-eu-line"}`}>
              <span className="text-eu-ink-3 text-[length:var(--fs-12)] leading-tight">{t.label}</span>
              <b className={`font-heading font-extrabold text-[length:var(--fs-20)] leading-none tabular-nums ${tone}`}>{n}</b>
              <span className="text-eu-muted text-[length:var(--fs-12)] leading-tight">{n ? t.what : "καμία"}</span>
            </button>
          );
        })}
      </div>

      <div data-help="pages.filters" className="flex flex-wrap items-center gap-2">
        <label className="relative"><span className="sr-only">Αναζήτηση σε όνομα ή διεύθυνση</span><Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-4 text-eu-muted" aria-hidden />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Όνομα ή διεύθυνση" className="w-60 rounded-full border border-eu-line bg-white pl-8 pr-3 min-h-9 text-[length:var(--fs-13)]" /></label>
        <div role="group" aria-label="Είδος σελίδας" className="flex flex-wrap gap-0.5 rounded-full border border-eu-line bg-white p-0.5">
          {(["", ...types] as const).map((t) => <button key={t} type="button" aria-pressed={type === t} onClick={() => setType(t)} className={`rounded-full px-3 min-h-8 font-bold text-[length:var(--fs-13)] ${type === t ? "bg-eu-navy text-white" : "text-eu-ink-2 hover:bg-eu-surface"}`}>{t ? TYPES[t] : "Όλες"}</button>)}
        </div>
        <button data-help="pages.new" type="button" onClick={() => setAdding(true)} className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-eu-navy text-white font-bold text-[length:var(--fs-13)] px-4 min-h-9 hover:bg-eu-blue"><Plus className="size-4" aria-hidden />Νέα σελίδα</button>
      </div>

      <div data-help="zones.list" className="rounded-xl border border-eu-line bg-white overflow-hidden">
        <div className="grid grid-cols-[minmax(0,1.4fr)_7rem_13rem_4.5rem_minmax(0,1.3fr)_8.5rem] gap-x-3 px-3 py-1.5 bg-eu-surface/70 border-b border-eu-line text-eu-ink-3 font-bold text-[length:var(--fs-12)]">
          <span>Σελίδα</span><span>Είδος</span><span>Κατάσταση</span><span>Αλλαγή</span><span>Τι θέλει</span><span className="sr-only">Ενέργειες</span>
        </div>
        {shown.length === 0
          ? <p className="m-0 px-3 py-6 text-center text-eu-muted text-[length:var(--fs-13)]">Καμία σελίδα με αυτά τα φίλτρα. <button type="button" onClick={() => { setQ(""); setType(""); setTile(""); }} className="text-eu-blue font-bold underline">Δείξε όλες</button></p>
          : (
            <ul className="m-0 p-0 list-none divide-y divide-eu-line-2">
              {shown.map((r) => (
                <li key={r.key} className="grid grid-cols-[minmax(0,1.4fr)_7rem_13rem_4.5rem_minmax(0,1.3fr)_8.5rem] items-center gap-x-3 px-3 py-1.5">
                  <span className="grid min-w-0">
                    <Link href={r.edit} className="font-bold text-eu-ink text-[length:var(--fs-14)] hover:text-eu-blue hover:underline truncate">{r.name}</Link>
                    <span className="font-mono text-eu-muted text-[length:var(--fs-12)] truncate">{r.path}</span>
                  </span>
                  <span className="text-eu-ink-2 text-[length:var(--fs-13)]">{TYPES[r.type]}</span>
                  <span><StatusPill status={STATUS[r.status][0]} text={STATUS[r.status][1]} /></span>
                  <span className="text-eu-ink-3 text-[length:var(--fs-12)] tabular-nums">{r.at ?? "-"}</span>
                  <span className={`flex items-start gap-1.5 min-w-0 text-[length:var(--fs-13)] ${r.needs ? (r.bad ? "text-eu-red font-bold" : "text-eu-ink-2") : "text-eu-muted"}`}>
                    {r.needs && (r.bad ? <CircleAlert className="size-4 mt-px shrink-0" aria-hidden /> : <TriangleAlert className="size-4 mt-px shrink-0 text-eu-amber" aria-hidden />)}
                    <span className="line-clamp-2">{r.needs ?? "Τίποτα"}</span>
                  </span>
                  <span className="flex items-center gap-1 justify-end">
                    {r.status !== "draft" && <a href={r.path} target="_blank" rel="noopener noreferrer" aria-label={`${r.name} στο site`} title="Στο site" className="size-8 grid place-items-center rounded-full text-eu-ink-3 hover:bg-eu-surface hover:text-eu-navy"><ExternalLink className="size-4" aria-hidden /></a>}
                    {r.type === "landing" && <button type="button" onClick={() => setCopying(r)} aria-label={`Αντίγραφο της σελίδας «${r.name}»`} title="Αντίγραφο σε νέα διεύθυνση" className="size-8 grid place-items-center rounded-full text-eu-ink-3 hover:bg-eu-surface hover:text-eu-navy"><Copy className="size-4" aria-hidden /></button>}
                    <Link href={r.edit} className="inline-flex items-center gap-0.5 rounded-full border border-eu-line bg-white text-eu-navy font-bold text-[length:var(--fs-13)] pl-3 pr-2 min-h-8 hover:border-eu-navy">Άνοιγμα <ChevronRight className="size-4" aria-hidden /></Link>
                  </span>
                </li>
              ))}
            </ul>
          )}
      </div>
      {adding && <NewPageDialog onClose={() => setAdding(false)} />}
      {copying && <NewPageDialog key={copying.key} from={copying} onClose={() => setCopying(null)} />}
    </div>
  );
}

/**
 * «Νέα σελίδα»: όνομα → η διεύθυνση βγαίνει μόνη της (αλλάζει αν θες) → με τι ξεκινά. Φτιάχνεται ΠΡΟΧΕΙΡΗ και ανοίγει στον editor.
 * Με `from`: αντίγραφο εκείνης της σελίδας (ίδιες περιοχές και components) σε νέα διεύθυνση.
 */
function NewPageDialog({ onClose, from }: { onClose: () => void; from?: PageRow }) {
  const router = useRouter();
  const ref = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState(from ? `${from.name} (αντίγραφο)` : "");
  const [slug, setSlug] = useState<string | null>(null); // null = ακολουθεί το όνομα
  const [starter, setStarter] = useState<Starter>("landing");
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  // χωρίς close() στο cleanup: στο StrictMode θα έκλεινε αμέσως (βλ. AddDialog)
  useEffect(() => { const d = ref.current; if (d && !d.open) { d.showModal(); d.querySelector("input")?.focus(); } }, []);
  const address = slug ?? slugify(name);
  const problem = address ? slugProblem(address) : null;
  const create = () => {
    if (!name.trim()) { setError("Γράψε όνομα σελίδας."); return; }
    if (!address || problem) { setError(problem ?? "Γράψε διεύθυνση."); return; }
    start(async () => {
      const r = from ? await duplicatePageAction(from.path.slice(1), address, name.trim()) : await createPageAction(address, starterPage(starter, name.trim()));
      if (r.ok) router.push(`/admin/cms/pages/${r.slug}`); else setError(r.message ?? "Η σελίδα δεν φτιάχτηκε.");
    });
  };
  const input = "w-full rounded-lg border border-eu-line bg-white px-3 min-h-10 text-[length:var(--fs-14)] text-eu-ink";
  return (
    <dialog ref={ref} onClose={onClose} onCancel={onClose} aria-label={from ? "Αντίγραφο σελίδας" : "Νέα σελίδα"} className="eu-admin m-auto w-[min(34rem,calc(100vw-2rem))] max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl p-0 backdrop:bg-black/50 bg-white">
      <form onSubmit={(e) => { e.preventDefault(); create(); }} className="grid gap-4 p-4">
        <div className="flex items-start gap-2">
          <div className="grid gap-0.5"><h3 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-18)]">{from ? "Αντίγραφο σελίδας" : "Νέα σελίδα"}</h3>
            <p className="m-0 text-eu-ink-3 text-[length:var(--fs-13)]">{from ? `Ίδιες περιοχές και components με την «${from.name}», σε νέα διεύθυνση. Η αρχική δεν αλλάζει. Το αντίγραφο φτιάχνεται πρόχειρο: δεν φαίνεται στο site μέχρι να πατήσεις «Δημοσίευση».` : "Δική της διεύθυνση, π.χ. για μια ενέργεια όπως η Starlink. Φτιάχνεται πρόχειρη: δεν φαίνεται στο site μέχρι να πατήσεις «Δημοσίευση»."}</p></div>
          <button type="button" onClick={onClose} aria-label="Κλείσιμο" className="ml-auto size-9 shrink-0 grid place-items-center rounded-full text-eu-muted hover:bg-eu-surface"><X className="size-4" aria-hidden /></button>
        </div>
        <label className="grid gap-1"><span className="font-bold text-eu-ink text-[length:var(--fs-13)]">Όνομα σελίδας</span>
          <input value={name} maxLength={120} onChange={(e) => { setName(e.target.value); setError(null); }} placeholder="π.χ. Starlink στην Euronics" className={input} /></label>
        <label className="grid gap-1"><span className="font-bold text-eu-ink text-[length:var(--fs-13)]">Διεύθυνση</span>
          <span className={`flex items-center rounded-lg border bg-white ${problem ? "border-eu-red" : "border-eu-line"}`}><span className="pl-3 font-mono text-eu-muted text-[length:var(--fs-14)]">euronics.gr/</span>
            <input value={address} maxLength={60} spellCheck={false} onChange={(e) => { setSlug(e.target.value.toLowerCase().replace(/\s+/g, "-")); setError(null); }} aria-invalid={!!problem} className="flex-1 min-w-0 bg-transparent pr-3 min-h-10 font-mono text-[length:var(--fs-14)] text-eu-ink outline-none" /></span>
          <span className={`text-[length:var(--fs-12)] ${problem ? "text-eu-red font-bold" : "text-eu-muted"}`}>{problem ?? "Βγαίνει από το όνομα. Διάλεξέ τη προσεκτικά: δεν αλλάζει μετά."}</span></label>
        {!from && <fieldset className="m-0 p-0 border-0 grid gap-1.5"><legend className="p-0 mb-1 font-bold text-eu-ink text-[length:var(--fs-13)]">Ξεκινά με</legend>
          {STARTERS.map((s) => (
            <label key={s.key} className={`flex items-start gap-2.5 rounded-xl border px-3 py-2 cursor-pointer ${starter === s.key ? "border-eu-navy bg-eu-chip/40" : "border-eu-line hover:border-eu-ink-3"}`}>
              <input type="radio" name="starter" checked={starter === s.key} onChange={() => setStarter(s.key)} className="mt-1 accent-eu-navy" />
              <span className="grid"><b className="text-eu-ink text-[length:var(--fs-14)]">{s.label}</b><span className="text-eu-ink-3 text-[length:var(--fs-13)]">{s.help}</span></span>
            </label>
          ))}
        </fieldset>}
        {error && <p role="alert" className="m-0 rounded-lg bg-eu-red/10 text-eu-red font-bold text-[length:var(--fs-13)] px-3 py-2">{error}</p>}
        <div className="flex flex-wrap items-center gap-2">
          {!from && <span className="text-eu-ink-3 text-[length:var(--fs-12)]">Άλλο είδος: <Link href="/admin/prosfores/selides" className="text-eu-blue font-bold underline">σελίδα προσφοράς</Link> · <Link href="/admin/cms/brand-stores" className="text-eu-blue font-bold underline">σελίδα μάρκας</Link></span>}
          <button type="submit" disabled={busy} className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-eu-navy text-white font-bold text-[length:var(--fs-14)] px-4 min-h-10 hover:bg-eu-blue disabled:opacity-45">{busy && <Loader2 className="size-4 animate-spin" aria-hidden />}{from ? "Δημιουργία αντιγράφου" : "Δημιουργία πρόχειρης σελίδας"}</button>
        </div>
      </form>
    </dialog>
  );
}
