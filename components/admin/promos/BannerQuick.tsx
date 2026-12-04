"use client";

import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Check, Loader2, Plus, Search, X } from "lucide-react";
import { MAX_BANNER_PRODUCTS, type BannerDesign, type BannerProduct } from "@/lib/promo/banner-design";
import { browseProductsAction, type PlacementInput } from "@/app/admin/(shell)/prosfores/actions";
import { bannerPreviewProductsAction } from "@/app/admin/(shell)/prosfores/theseis/actions";
import { Choice } from "./BannerEditor";
import { field } from "./status-ui";

/**
 * Γρήγορη διόρθωση ενός banner μέσα στο παράθυρο της ζώνης: προϊόντα και βασικά στοιχεία (προσφορά, ημερομηνίες, σειρά, όνομα).
 * Το σχέδιο (φόντο, στυλ, θέσεις στοιχείων) μένει στον πλήρη editor.
 */

type Draft = PlacementInput;
type Found = { id: string; title: string; sku: string; brand: string; price: number | null; image: string | null };
const lab = "grid gap-1 min-w-0 font-bold text-eu-ink-2 text-[length:var(--fs-13)]";
const hint = "font-normal text-eu-ink-3 text-[length:var(--fs-13)]";
const eur = (v: number | null) => (v == null ? "χωρίς τιμή" : `${v.toLocaleString("el-GR")} €`);
const localDt = (iso: string | null) => { if (!iso) return ""; const d = new Date(iso); const p = (n: number) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };
const toIso = (v: string) => (v ? new Date(v).toISOString() : null);

/** από τι εξαρτώνται τα προϊόντα που δείχνει το banner· στα «τα διαλέγω εγώ» διαβάζονται όλα και κόβονται εδώ στο «πόσα φαίνονται» */
const pkey = (g: BannerDesign | null, promo: string | null) => (!g ? "" : g.products.source === "manual" ? `m|${g.products.ids.join(",")}` : `${g.products.source}|${g.products.max}|${g.layout}|${promo ?? ""}`);

/**
 * Τα προϊόντα της προεπισκόπησης, ζωντανά: όσο το banner είναι όπως αποθηκεύτηκε, αυτά που ήρθαν από τον server·
 * μόλις αλλάξει η πηγή, η λίστα ή η προσφορά, ξαναδιαβάζονται (με λίγη αναμονή). `all` = όλα τα διαλεγμένα, για τη λίστα.
 */
export function useLiveProducts(draft: Draft | null, saved: Draft, savedProducts: BannerProduct[]) {
  const g = draft?.design ?? null;
  const key = pkey(g, draft?.promotionId ?? null);
  const [got, setGot] = useState<{ key: string; items: BannerProduct[] } | null>(null);
  const manual = g?.products.source === "manual";
  // αμετάβλητη πηγή «της προσφοράς» = ό,τι ήρθε από τον server· τα διαλεγμένα με το χέρι διαβάζονται πάντα όλα, για τη λίστα
  const same = !!g && !manual && key === pkey(saved.design ?? null, saved.promotionId);
  useEffect(() => {
    if (!g || same || g.products.source === "none") return;
    let on = true;
    const ask = manual ? { ...g, products: { ...g.products, max: MAX_BANNER_PRODUCTS } } : g;
    const t = setTimeout(() => { void bannerPreviewProductsAction(ask, draft?.promotionId ?? null).then((r) => { if (on) setGot({ key, items: r }); }).catch(() => {}); }, 300);
    return () => { on = false; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- μόνο όταν αλλάξει το κλειδί των προϊόντων
  }, [key, same]);
  if (!g) return { preview: savedProducts, all: savedProducts, loading: false };
  if (g.products.source === "none") return { preview: [], all: [], loading: false };
  if (same) return { preview: savedProducts, all: savedProducts, loading: false };
  const fresh = got?.key === key;
  const all = fresh ? got.items : manual ? (got?.items ?? savedProducts).filter((p) => g.products.ids.includes(p.id)) : got?.items ?? savedProducts;
  // η σειρά της λίστας είναι η σειρά στο banner
  const ordered = manual ? g.products.ids.map((id) => all.find((p) => p.id === id)).filter((p): p is BannerProduct => !!p) : all;
  return { preview: manual ? ordered.slice(0, g.products.max) : ordered, all: ordered, loading: !fresh };
}

/** Προϊόντα του banner: από πού έρχονται, ποια, με ποια σειρά και πόσα φαίνονται. */
export function QuickProducts({ draft, setDraft, all, loading, promoName }: { draft: Draft; setDraft: (d: Draft) => void; all: BannerProduct[]; loading: boolean; promoName: string | null }) {
  const g = draft.design!;
  const setP = (p: Partial<BannerDesign["products"]>) => setDraft({ ...draft, design: { ...g, products: { ...g.products, ...p } } });
  const [q, setQ] = useState("");
  const [found, setFound] = useState<{ q: string; total: number; items: Found[] } | null>(null);
  const [names, setNames] = useState<Record<string, Found>>({});
  const term = q.trim();
  useEffect(() => {
    if (term.length < 2) return;
    let on = true;
    const t = setTimeout(() => { void browseProductsAction({ q: term }).then((r) => { if (on) setFound({ q: term, total: r.total, items: r.items.slice(0, 8) }); }).catch(() => {}); }, 300);
    return () => { on = false; clearTimeout(t); };
  }, [term]);
  const ids = g.products.ids, full = ids.length >= MAX_BANNER_PRODUCTS;
  const add = (p: Found) => { if (full || ids.includes(p.id)) return; setNames((m) => ({ ...m, [p.id]: p })); setP({ ids: [...ids, p.id] }); };
  const move = (i: number, by: -1 | 1) => { const j = i + by; if (j < 0 || j >= ids.length) return; const next = [...ids]; [next[i], next[j]] = [next[j], next[i]]; setP({ ids: next }); };
  const counts = g.layout === "posts" ? [1, 2, 3, 4, 5, 6, 8, 10, 12] : [1, 2, 3];
  const results = term.length >= 2 && found?.q === term ? found : null;
  return (
    <fieldset data-help="status.zone-products" className="m-0 p-0 border-0 grid gap-3 min-w-0">
      <legend className="font-heading font-bold text-eu-ink text-[length:var(--fs-15)] mb-2">Προϊόντα</legend>
      <Choice label="Ποια προϊόντα δείχνει" value={g.products.source} options={[
        { key: "none", label: "Κανένα", help: "Μόνο κείμενο και φόντο." },
        { key: "promotion", label: "Της προσφοράς", help: promoName ? `Τα προϊόντα της προσφοράς «${promoName}» με τη μεγαλύτερη έκπτωση. Αλλάζουν μόνα τους.` : "Τα προϊόντα της προσφοράς του banner με τη μεγαλύτερη έκπτωση. Αλλάζουν μόνα τους." },
        { key: "manual", label: "Τα διαλέγω εγώ", help: `Έως ${MAX_BANNER_PRODUCTS} προϊόντα του καταλόγου, με τη σειρά που τα βάζεις.` },
      ]} onChange={(v) => setP({ source: v })} />
      {g.products.source === "promotion" && !draft.promotionId && <p role="status" className="m-0 rounded-lg bg-eu-amber/15 px-3 py-2 font-semibold text-eu-ink text-[length:var(--fs-13)]">Το banner δεν έχει προσφορά, άρα δεν θα δείξει προϊόντα. Διάλεξε προσφορά πιο κάτω, στο «Πότε και πού».</p>}
      {g.products.source === "manual" && (
        <div className="grid gap-2">
          {ids.length > 0 && (
            <ol className="m-0 p-0 list-none grid gap-1.5">{ids.map((id, i) => { const p = all.find((x) => x.id === id), f = names[id]; const shown = i < g.products.max; return (
              <li key={id} className={`flex items-center gap-2 rounded-lg border px-2 py-1.5 ${shown ? "border-eu-line bg-white" : "border-eu-line-2 bg-eu-surface-2"}`}>
                <span className="w-5 shrink-0 text-center font-bold text-eu-ink-3 tabular-nums text-[length:var(--fs-13)]">{i + 1}</span>
                {(p?.image ?? f?.image) ? <img src={(p?.image ?? f?.image)!} alt="" className="size-10 shrink-0 rounded-md bg-white object-contain" /> : <span className="size-10 shrink-0 rounded-md bg-eu-surface" aria-hidden />}
                <span className="grid flex-1 min-w-0">
                  <span className="truncate font-bold text-eu-ink text-[length:var(--fs-13)]">{p?.title ?? f?.title ?? (loading ? "Φόρτωση…" : "Δεν πωλείται τώρα: δεν θα φανεί")}</span>
                  <span className="text-eu-ink-3 tabular-nums text-[length:var(--fs-13)]">{p ? `${eur(p.price)} τώρα` : f ? eur(f.price) : ""}{!shown && " · περισσεύει: δεν φαίνεται με το «πόσα φαίνονται» που έχεις"}</span>
                </span>
                <button type="button" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Πιο πάνω" title="Πιο πάνω" className="size-9 shrink-0 grid place-items-center rounded-full hover:bg-eu-surface disabled:opacity-30"><ArrowUp className="size-4" aria-hidden /></button>
                <button type="button" disabled={i === ids.length - 1} onClick={() => move(i, 1)} aria-label="Πιο κάτω" title="Πιο κάτω" className="size-9 shrink-0 grid place-items-center rounded-full hover:bg-eu-surface disabled:opacity-30"><ArrowDown className="size-4" aria-hidden /></button>
                <button type="button" onClick={() => setP({ ids: ids.filter((x) => x !== id) })} aria-label="Αφαίρεση" title="Αφαίρεση από το banner" className="size-9 shrink-0 grid place-items-center rounded-full text-eu-red hover:bg-eu-red/10"><X className="size-4" aria-hidden /></button>
              </li>
            ); })}</ol>
          )}
          {!ids.length && <p role="status" className="m-0 rounded-lg bg-eu-amber/15 px-3 py-2 font-semibold text-eu-ink text-[length:var(--fs-13)]">Δεν έχεις διαλέξει κανένα προϊόν. Ψάξε πιο κάτω και πρόσθεσε τουλάχιστον ένα.</p>}
          <label className={lab}>{full ? `Έχεις ${MAX_BANNER_PRODUCTS} προϊόντα: αφαίρεσε ένα για να βάλεις άλλο` : "Πρόσθεσε προϊόν"}
            <span className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-eu-ink-3" aria-hidden />
              <input type="search" disabled={full} className={`${field} pl-9`} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Τίτλος, κωδικός ή EAN" />
            </span>
            <span className={hint}>Γράψε τουλάχιστον 2 γράμματα. Για να ψάξεις ανά κατηγορία και μάρκα, άνοιξε «Όλες οι ρυθμίσεις».</span>
          </label>
          {term.length >= 2 && !results && <p className={`m-0 inline-flex items-center gap-2 ${hint}`}><Loader2 className="size-4 animate-spin" aria-hidden />Ψάχνω…</p>}
          {results && (
            <ul aria-label="Αποτελέσματα" className="m-0 p-0 list-none grid gap-1">
              {results.items.map((p) => { const on = ids.includes(p.id); return (
                <li key={p.id} className="flex items-center gap-2 rounded-lg border border-eu-line-2 bg-white px-2 py-1.5">
                  {p.image ? <img src={p.image} alt="" className="size-10 shrink-0 rounded-md bg-white object-contain" /> : <span className="size-10 shrink-0 rounded-md bg-eu-surface" aria-hidden />}
                  <span className="grid flex-1 min-w-0"><span className="truncate font-semibold text-eu-ink text-[length:var(--fs-13)]">{p.title}</span><span className="text-eu-ink-3 text-[length:var(--fs-13)]"><b className="text-eu-ink tabular-nums">{eur(p.price)}</b> · {p.brand} · <span className="font-mono">{p.sku}</span></span></span>
                  <button type="button" disabled={on || full} onClick={() => add(p)} className={`shrink-0 inline-flex items-center gap-1 rounded-full border px-3 min-h-9 font-bold text-[length:var(--fs-13)] ${on ? "border-eu-green bg-eu-green/10 text-eu-green" : "border-eu-navy text-eu-navy hover:bg-eu-chip disabled:opacity-45"}`}>{on ? <Check className="size-4" aria-hidden /> : <Plus className="size-4" aria-hidden />}{on ? "Μέσα" : "Προσθήκη"}</button>
                </li>
              ); })}
              {!results.items.length && <li className={hint}>Κανένα ενεργό προϊόν με «{term}».</li>}
              {results.total > results.items.length && <li className={hint}>Βλέπεις τα πρώτα {results.items.length} από {results.total.toLocaleString("el-GR")}. Γράψε περισσότερα για να στενέψει.</li>}
            </ul>
          )}
        </div>
      )}
      {g.products.source !== "none" && g.products.cutout && all.some((p) => p.image && !p.cutout) && <p className={`m-0 ${hint}`}>Όσα προϊόντα φαίνονται τώρα σε λευκό πλαίσιο παίρνουν φωτογραφία χωρίς φόντο με την αποθήκευση (λίγα δευτερόλεπτα το καθένα).</p>}
      {g.products.source !== "none" && <Choice label="Πόσα φαίνονται" value={String(g.products.max)} options={counts.map((k) => ({ key: String(k), label: String(k) }))} onChange={(v) => setP({ max: Number(v) })} />}
    </fieldset>
  );
}

/** Τα βασικά: σε ποια προσφορά ανήκει, πότε φαίνεται, με ποια σειρά, και το όνομά του στη λίστα. */
export function QuickBasics({ draft, setDraft, promos }: { draft: Draft; setDraft: (d: Draft) => void; promos: { id: string; code: string; name: string }[] }) {
  const set = (p: Partial<Draft>) => setDraft({ ...draft, ...p });
  const other = !!draft.promotionId && !promos.some((p) => p.id === draft.promotionId);
  const wrong = !!draft.startsAt && !!draft.endsAt && draft.endsAt <= draft.startsAt;
  return (
    <fieldset data-help="status.zone-basics" className="m-0 p-0 border-0 grid grid-cols-2 gap-3 min-w-0">
      <legend className="font-heading font-bold text-eu-ink text-[length:var(--fs-15)] mb-2">Πότε και πού</legend>
      <label className={`${lab} col-span-2`}>Προσφορά
        <select className={field} value={draft.promotionId ?? ""} onChange={(e) => set({ promotionId: e.target.value || null })}>
          <option value="">Καμία: φαίνεται ανεξάρτητα από προσφορά</option>
          {promos.map((p) => <option key={p.id} value={p.id}>{p.code} · {p.name}</option>)}
          {other && <option value={draft.promotionId!}>Προσφορά άλλης καμπάνιας (μένει όπως είναι)</option>}
        </select>
        <span className={hint}>Το banner φαίνεται μόνο όσο τρέχει η προσφορά του. Όταν λήξει, κρύβεται μόνο του.</span>
      </label>
      <label className={lab}>Φαίνεται από
        <input type="datetime-local" className={field} value={localDt(draft.startsAt)} onChange={(e) => set({ startsAt: toIso(e.target.value) })} />
        <span className={hint}>Κενό = από τώρα.</span>
      </label>
      <label className={lab}>Φαίνεται έως
        <input type="datetime-local" className={`${field} ${wrong ? "border-eu-red" : ""}`} aria-invalid={wrong} value={localDt(draft.endsAt)} onChange={(e) => set({ endsAt: toIso(e.target.value) })} />
        <span className={wrong ? "font-bold text-eu-red text-[length:var(--fs-13)]" : hint}>{wrong ? "Το «έως» είναι πριν από το «από»: έτσι δεν θα φανεί ποτέ." : "Κενό = μέχρι να το σταματήσεις."}</span>
      </label>
      <label className={lab}>Σειρά στη θέση
        <input inputMode="numeric" className={`${field} tabular-nums`} value={draft.priority} onChange={(e) => set({ priority: Math.min(999, Number(e.target.value.replace(/\D/g, "")) || 100) })} />
        <span className={hint}>Από 1 έως 999. Μικρότερος αριθμός = φαίνεται πρώτο.</span>
      </label>
      <label className={lab}>Όνομα στη λίστα
        <input className={field} value={draft.title} maxLength={120} onChange={(e) => set({ title: e.target.value })} />
        <span className={hint}>Μόνο για εσένα. Ο πελάτης δεν το βλέπει.</span>
      </label>
    </fieldset>
  );
}
