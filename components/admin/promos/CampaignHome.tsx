"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { Check, ExternalLink, Loader2, Pencil, Plus, Trash2, TriangleAlert } from "lucide-react";
import { textIssues, type TextCheck } from "@/lib/promo/campaign-status-core";
import type { StatusHome } from "@/lib/promo/campaign-status";
import type { TickerItem } from "@/lib/cms/home-sections";
import { saveTickerLiveAction } from "@/app/admin/(shell)/cms/home/actions";
import { saveSlideTextAction } from "@/app/admin/(shell)/cms/slides/actions";
import { btn, btnPri, card, field, h3, Lamp, secH, TextCheckChip } from "./status-ui";

/**
 * Η κορυφή της αρχικής μέσα στην οθόνη κατάστασης καμπάνιας: η κυλιόμενη λωρίδα και οι 3 ζώνες του hero. Δεν ανήκουν σε
 * μία καμπάνια (τα βλέπει κάθε επισκέπτης), αλλά εκεί γράφεται πρώτα η καμπάνια που τρέχει, γι' αυτό φαίνονται και
 * διορθώνονται από εδώ. Η αποθήκευση αλλάζει το site αμέσως και μόνο το κομμάτι που άλλαξε.
 */
export type HomeKey = "home-ticker" | "home-hero";
export const HOME_TABS: { key: HomeKey; name: string; title: string; where: string }[] = [
  { key: "home-ticker", name: "Λωρίδα", title: "Κυλιόμενη λωρίδα της αρχικής", where: "Αρχική σελίδα, σε όλο το πλάτος · τη βλέπει κάθε επισκέπτης, όποια καμπάνια κι αν τρέχει" },
  { key: "home-hero", name: "Hero", title: "Hero της αρχικής: 3 ζώνες", where: "Αρχική σελίδα, πρώτη οθόνη · slides, προσφορά ημέρας, κοντινό κατάστημα · το βλέπει κάθε επισκέπτης" },
];
export const isHomeKey = (k: string): k is HomeKey => k === "home-ticker" || k === "home-hero";

type Slide = StatusHome["hero"]["slides"][number];
const slideWords = (s: { kicker: string; title: string[]; body: string; primary: { label: string } }) => [s.kicker, s.title.join(" "), s.body, s.primary.label].join(" · ");
const tickerIssues = (items: TickerItem[], c: TextCheck) => [...new Set(items.filter((x) => !x.off).flatMap((x) => textIssues(x.text, c)))];

/** Τι γράφουν λωρίδα και slides που δεν συμφωνεί με την καμπάνια. Μετρά μόνο ό,τι βλέπει τώρα ο πελάτης. */
export function homeIssues(home: StatusHome, c: TextCheck) {
  return {
    ticker: home.ticker.on ? tickerIssues(home.ticker.items, c) : [],
    slides: home.hero.on ? home.hero.slides.filter((s) => s.live).map((s) => ({ id: s.id, title: s.title.join(" "), issues: textIssues(slideWords(s), c) })).filter((x) => x.issues.length) : [],
  };
}

type Part = "ticker" | "slides" | "deal" | "store";
// σκίτσο της αρχικής σε ποσοστά [x, y, πλάτος, ύψος]: λωρίδα κάτω από την κεφαλίδα και οι 3 ζώνες του hero
const PARTS: Record<Part, [number, number, number, number]> = { ticker: [0, 11, 100, 8], slides: [6, 25, 56, 50], deal: [65, 25, 29, 23.5], store: [65, 51.5, 29, 23.5] };
function HomeSketch({ part, lit }: { part: Part; lit: boolean }) {
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden className="block w-full aspect-[4/3] rounded-lg border border-eu-line bg-eu-surface group-hover:border-eu-blue-light">
      <rect x="0" y="0" width="100" height="9" className="fill-eu-navy" />
      {(Object.keys(PARTS) as Part[]).map((k) => {
        const [x, y, w, h] = PARTS[k];
        return <rect key={k} x={x} y={y} width={w} height={h} vectorEffect="non-scaling-stroke" className={k !== part ? "fill-eu-line" : lit ? "fill-eu-blue-light" : "fill-white stroke-eu-muted [stroke-dasharray:4_3] [stroke-width:1.5]"} />;
      })}
      {[6, 37, 68].map((x) => <rect key={x} x={x} y="81" width="26" height="13" className="fill-eu-line" />)}
    </svg>
  );
}

/** Τα 4 πλακίδια της κορυφής της αρχικής: ποιο κομμάτι είναι, αν φαίνεται τώρα, τι γράφει. Κλικ = άνοιγμα με επεξεργασία. */
export function HomeTiles({ home, issues, onOpen }: { home: StatusHome; issues: ReturnType<typeof homeIssues>; onOpen: (k: HomeKey) => void }) {
  const msgs = home.ticker.items.filter((x) => !x.off), slides = home.hero.slides.filter((s) => s.live), deal = home.hero.deal;
  const tiles: { part: Part; key: HomeKey; name: string; on: boolean; state: string; note: string; warn?: boolean }[] = [
    { part: "ticker", key: "home-ticker", name: "Κυλιόμενη λωρίδα", on: home.ticker.on && msgs.length > 0, state: !home.ticker.on ? "Κλειστή" : msgs.length === 1 ? "1 μήνυμα στο site" : msgs.length ? `${msgs.length} μηνύματα στο site` : "Χωρίς μηνύματα", note: msgs[0]?.text ?? "Δεν κυλά κανένα μήνυμα", warn: issues.ticker.length > 0 },
    { part: "slides", key: "home-hero", name: "Hero · κεντρική ζώνη", on: home.hero.on && slides.length > 0, state: !home.hero.on ? "Κλειστό" : slides.length === 1 ? "1 slide στο site" : slides.length ? `${slides.length} slides στο site` : "Κανένα slide", note: slides[0] ? `${slides[0].kicker ? `${slides[0].kicker}: ` : ""}${slides[0].title.join(" ")}` : "Δεν φαίνεται κανένα slide", warn: issues.slides.length > 0 },
    { part: "deal", key: "home-hero", name: "Hero · προσφορά ημέρας", on: home.hero.on && !!deal, state: !home.hero.on ? "Κλειστό" : deal ? (deal.manual ? "Στο site, τη διάλεξες εσύ" : "Στο site, αυτόματη") : "Δεν φαίνεται σήμερα", note: deal?.title ?? "Κανένα προϊόν με πραγματική έκπτωση σήμερα" },
    { part: "store", key: "home-hero", name: "Hero · κοντινό κατάστημα", on: home.hero.on, state: home.hero.on ? "Στο site, αυτόματο" : "Κλειστό", note: home.hero.services ? "Το κοντινότερο κατάστημα στον επισκέπτη και οι υπηρεσίες" : "Το κοντινότερο κατάστημα στον επισκέπτη" },
  ];
  return (
    <section id="s-home" data-help="status.home" aria-labelledby="h-home" className={`${card} scroll-mt-4`}>
      <div className={secH}><h3 id="h-home" className={h3}>Κορυφή της αρχικής <span className="ml-2 font-normal text-eu-ink-3 text-[length:var(--fs-14)]">κυλιόμενη λωρίδα και οι 3 ζώνες του hero · τα βλέπει κάθε επισκέπτης</span></h3></div>
      <div className="grid grid-cols-4 gap-5 p-5">
        {tiles.map((t) => (
          <button key={t.part} type="button" onClick={() => onOpen(t.key)} title="Δες το όπως το βλέπει ο πελάτης και άλλαξέ το" className="group grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-start gap-3 p-0 border-0 bg-transparent text-left cursor-pointer min-w-0">
            <HomeSketch part={t.part} lit={t.on} />
            <span className="grid content-start gap-1 min-w-0">
              <b className="font-bold text-eu-ink text-[length:var(--fs-13)] leading-snug group-hover:text-eu-blue">{t.name}</b>
              <span className={`inline-flex items-center gap-2 text-[length:var(--fs-13)] ${t.on ? "text-eu-green font-bold" : "text-eu-ink-3"}`}><Lamp on={t.on} />{t.state}</span>
              <span className="text-eu-ink-3 text-[length:var(--fs-13)] leading-snug line-clamp-2 break-words">{t.note}</span>
              {t.warn && <span className="inline-flex items-center gap-1.5 font-bold text-eu-ink-2 text-[length:var(--fs-13)]"><TriangleAlert className="size-4 shrink-0 text-eu-amber" aria-hidden />Θέλει διόρθωση κειμένου</span>}
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}

const lab = "grid gap-1 min-w-0 font-bold text-eu-ink-2 text-[length:var(--fs-13)]";
const more = "ml-auto inline-flex items-center gap-1.5 min-h-9 font-bold text-eu-blue text-[length:var(--fs-13)] hover:underline";
const zoneCard = "rounded-xl border border-eu-line bg-white overflow-hidden";
const zoneH = "flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3";
const zoneT = "m-0 flex-1 basis-52 font-bold text-eu-ink text-[length:var(--fs-15)]";

// πού τελειώνει κάθε κομμάτι μέσα στην πραγματική αρχική: εκεί κόβεται το πλαίσιο (αν δεν βρεθεί, μένει το ύψος της κλάσης)
const CUT: Record<HomeKey, { find: string; h: string }> = { "home-ticker": { find: '[role="marquee"]', h: "h-[11rem]" }, "home-hero": { find: "main section.bg-eu-navy.isolate", h: "h-[36rem]" } };
// το πλαίσιο σχεδιάζεται σε πλάτος οθόνης υπολογιστή και μικραίνει στο 70 %, ώστε να χωρά στο παράθυρο μαζί με την επεξεργασία (ίδιο 0.7 στις κλάσεις)
const SCALE = 0.7;

/**
 * Η πραγματική αρχική του site σε πλαίσιο, από την κορυφή μέχρι το κομμάτι που κοιτάς: ό,τι ακριβώς βλέπει ο πελάτης, με
 * την κεφαλίδα από πάνω. Μόνο για να τη δεις: δεν πατιέται και δεν κυλά (κυλά το παράθυρο). `v` αλλάζει μετά από αποθήκευση.
 */
function LiveTop({ which, on, v }: { which: HomeKey; on: boolean; v: number }) {
  const cut = CUT[which];
  return (
    <div className={zoneCard}>
      <p className="m-0 px-4 py-2.5 font-bold text-eu-ink-2 text-[length:var(--fs-13)]">Η αρχική όπως τη βλέπει ο πελάτης τώρα <span className="font-normal text-eu-ink-3">· από την κορυφή μέχρι {which === "home-ticker" ? "τη λωρίδα" : "το hero"}</span></p>
      {!on && <p className="m-0 flex items-center gap-3 border-t border-eu-line-2 bg-eu-amber/10 px-4 py-3 font-semibold text-eu-ink-2 text-[length:var(--fs-14)]"><TriangleAlert className="size-5 shrink-0 text-eu-amber" aria-hidden />{which === "home-ticker" ? "Η λωρίδα δεν φαίνεται τώρα: είναι κλειστή ή δεν έχει κανένα μήνυμα με τικ." : "Το hero δεν φαίνεται τώρα: η ενότητα είναι κλειστή στις Ζώνες αρχικής."}</p>}
      <div className={`relative overflow-hidden border-t border-eu-line-2 bg-white ${cut.h}`}>
        <iframe key={v} src="/" title="Η κορυφή της αρχικής, όπως τη βλέπει ο πελάτης" scrolling="no" tabIndex={-1} inert
          onLoad={(e) => { const f = e.currentTarget, end = f.contentDocument?.querySelector(cut.find)?.getBoundingClientRect().bottom; if (end && f.parentElement) f.parentElement.style.height = `${Math.ceil((end + 16) * SCALE)}px`; }}
          className="absolute top-0 left-0 w-[calc(100%/0.7)] h-[calc(100%/0.7)] origin-top-left scale-[0.7] border-0 pointer-events-none" />
      </div>
    </div>
  );
}

type ZoneProps = { home: StatusHome; check: TextCheck; pick?: string; onSaved: () => void; onDirty: (id: string, dirty: boolean) => void };

/** Το περιεχόμενο του παραθύρου ζώνης για τη λωρίδα ή το hero: πρώτα όπως φαίνεται στο site, από κάτω η επεξεργασία. */
export function HomeZone({ which, ...q }: ZoneProps & { which: HomeKey }) {
  const [v, setV] = useState(0);
  // μετά από αποθήκευση: ξαναφορτώνει και το πλαίσιο με την αρχική
  const p = { ...q, onSaved: () => { setV((x) => x + 1); q.onSaved(); } };
  if (which === "home-ticker") return (
    <>
      <LiveTop key={which} which={which} v={v} on={p.home.ticker.on && p.home.ticker.items.some((x) => !x.off)} />
      {/* νέα δεδομένα από τον server (μετά την αποθήκευση) = νέα φόρμα με αυτά */}
      <TickerEditor key={JSON.stringify(p.home.ticker.items)} {...p} />
    </>
  );
  const { hero } = p.home, live = hero.slides.filter((s) => s.live).length;
  return (
    <>
      <LiveTop key={which} which={which} v={v} on={hero.on} />
      <section data-help="status.home-hero" className={zoneCard}>
        <div className={zoneH}>
          <h4 className={zoneT}>Ζώνη 1 · Κεντρική: slides <span className="ml-1 font-normal text-eu-ink-3 text-[length:var(--fs-13)]">{live === 1 ? "1 στο site" : `${live} στο site`}, εναλλάσσονται με αυτή τη σειρά</span></h4>
          <Link href="/admin/cms/slides" className={more}>Εικόνα, ημερομηνίες, σειρά, νέο slide<ExternalLink className="size-4" aria-hidden /></Link>
        </div>
        <ul className="m-0 p-0 list-none divide-y divide-eu-line-2 border-t border-eu-line-2">
          {hero.slides.map((s) => <SlideRow key={`${s.id}:${slideWords(s)}:${s.primary.href}`} s={s} picked={p.pick === s.id} check={p.check} onSaved={p.onSaved} onDirty={p.onDirty} />)}
        </ul>
      </section>
      <section className={zoneCard}>
        <div className={zoneH}>
          <h4 className={zoneT}>Ζώνη 2 · Πάνω δεξιά: προσφορά ημέρας</h4>
          <Link href="/admin/cms/slides?section=deal" className={btn}><Pencil className="size-4" aria-hidden />Διάλεξε προϊόν ανά ημέρα</Link>
        </div>
        <div className="flex items-center gap-3 border-t border-eu-line-2 px-4 py-3 text-[length:var(--fs-13)]">
          {hero.deal?.image && <img src={hero.deal.image} alt="" loading="lazy" className="size-12 shrink-0 rounded border border-eu-line-2 object-contain bg-white" />}
          {hero.deal ? (
            <span className="grid min-w-0">
              <b className="font-bold text-eu-ink text-[length:var(--fs-14)]">{hero.deal.title}{hero.deal.price != null && <span className="ml-2 tabular-nums">{hero.deal.price.toLocaleString("el-GR", { style: "currency", currency: "EUR" })}</span>}</b>
              <span className="text-eu-ink-3">{hero.deal.manual ? "Το διάλεξες εσύ για σήμερα. Αλλάζει τα μεσάνυχτα." : "Αυτόματη επιλογή: το προϊόν με τη μεγαλύτερη πραγματική έκπτωση που έχει απόθεμα. Αλλάζει τα μεσάνυχτα."}</span>
            </span>
          ) : <span className="text-eu-ink-3">Σήμερα κανένα προϊόν δεν έχει πραγματική έκπτωση· έτσι το πλακίδιο δεν φαίνεται και στη θέση του ανεβαίνει το κατάστημα.</span>}
        </div>
      </section>
      <section className={zoneCard}>
        <div className={zoneH}>
          <h4 className={zoneT}>Ζώνη 3 · Κάτω δεξιά: κοντινό κατάστημα{hero.services && " και υπηρεσίες"}</h4>
          <Link href="/admin/cms/slides?section=services" className={btn}><Pencil className="size-4" aria-hidden />Υπηρεσίες του πλακιδίου</Link>
        </div>
        <p className="m-0 border-t border-eu-line-2 px-4 py-3 text-eu-ink-3 text-[length:var(--fs-13)]">Το κατάστημα μπαίνει μόνο του: το κοντινότερο στον επισκέπτη, με το ωράριο της ημέρας. {hero.services ? "Δίπλα του εναλλάσσονται οι υπηρεσίες που έχεις διαλέξει." : "Οι υπηρεσίες είναι κρυμμένες (ρύθμιση του hero στις Ζώνες αρχικής)."}</p>
      </section>
    </>
  );
}

function TickerEditor({ home, check, onSaved, onDirty }: ZoneProps) {
  const [items, setItems] = useState<TickerItem[]>(home.ticker.items);
  const [saving, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const dirty = JSON.stringify(items) !== JSON.stringify(home.ticker.items);
  useEffect(() => { onDirty("ticker", dirty); return () => onDirty("ticker", false); }, [dirty, onDirty]);
  const set = (i: number, x: TickerItem) => setItems(items.map((y, k) => (k === i ? x : y)));
  const save = () => start(async () => {
    setMsg(null);
    const r = await saveTickerLiveAction(items);
    if (!r.ok) { setMsg(r.error ?? "Δεν αποθηκεύτηκε."); return; }
    onSaved();
  });
  return (
    <form data-help="status.home-ticker" onSubmit={(e) => { e.preventDefault(); save(); }} className={zoneCard}>
      <div className={zoneH}>
        <h4 className={zoneT}>Μηνύματα <span className="ml-1 font-normal text-eu-ink-3 text-[length:var(--fs-13)]">κυλούν με αυτή τη σειρά, όσα έχουν το τικ</span></h4>
        {!home.ticker.on && <span className="inline-flex items-center gap-2 text-eu-ink-3 text-[length:var(--fs-13)]"><Lamp warn />Η λωρίδα είναι κλειστή στις Ζώνες αρχικής</span>}
      </div>
      <ul className="m-0 p-0 list-none grid gap-2 border-t border-eu-line-2 px-4 pt-4">
        {items.map((x, i) => (
          <li key={i} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3">
            <label className="inline-flex items-center gap-2 min-h-10 font-bold text-eu-ink-2 text-[length:var(--fs-13)] whitespace-nowrap cursor-pointer">
              <input type="checkbox" checked={!x.off} onChange={(e) => set(i, e.target.checked ? { text: x.text } : { text: x.text, off: true })} className="size-4 accent-eu-navy" />Στο site
            </label>
            <input className={`${field} ${x.off ? "text-eu-muted" : ""}`} value={x.text} maxLength={120} aria-label={`Μήνυμα ${i + 1}`} placeholder="Γράψε το μήνυμα" autoFocus={!x.text} onChange={(e) => set(i, { ...x, text: e.target.value })} />
            <button type="button" onClick={() => setItems(items.filter((_, k) => k !== i))} className={btn}><Trash2 className="size-4" aria-hidden />Σβήσιμο</button>
          </li>
        ))}
      </ul>
      <div className="grid gap-3 px-4 py-4">
        <p className="m-0 flex flex-wrap items-center gap-3 text-eu-ink-3 text-[length:var(--fs-13)]">
          <button type="button" disabled={items.length >= 12} onClick={() => setItems([...items, { text: "" }])} className={btn}><Plus className="size-4" aria-hidden />Νέο μήνυμα</button>
          Κράτα τα σύντομα: έως 60 χαρακτήρες διαβάζονται άνετα καθώς κυλούν.
        </p>
        <TextCheckChip issues={tickerIssues(items, check)} isImage={false} />
        {msg && <p role="alert" className="m-0 rounded-lg bg-eu-red/10 text-eu-red font-bold px-3 py-2 text-[length:var(--fs-13)]">{msg}</p>}
        <div className="flex flex-wrap items-center gap-2">
          <button type="submit" disabled={saving || !dirty} className={btnPri}>{saving ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Check className="size-4" aria-hidden />}Αποθήκευση στο site</button>
          {dirty && <button type="button" disabled={saving} onClick={() => { setItems(home.ticker.items); setMsg(null); }} className={btn}>Άκυρο</button>}
          <span className="text-eu-ink-3 text-[length:var(--fs-13)]">{dirty ? "Η λωρίδα αλλάζει στο site μόλις αποθηκεύσεις." : "Καμία αλλαγή ακόμη."}</span>
          <Link href="/admin/cms/home" className={more}>Χρώματα λωρίδας και σειρά μηνυμάτων<ExternalLink className="size-4" aria-hidden /></Link>
        </div>
      </div>
    </form>
  );
}

type SlideDraft = { kicker: string; title: string; body: string; label: string; href: string };
const draftOf = (s: Slide): SlideDraft => ({ kicker: s.kicker, title: s.title.join("\n"), body: s.body, label: s.primary.label, href: s.primary.href });

/** Ένα slide της κεντρικής ζώνης: τι γράφει και αν φαίνεται τώρα· «Επεξεργασία» ανοίγει τα κείμενά του επί τόπου. */
function SlideRow({ s, picked, check, onSaved, onDirty }: { s: Slide; picked: boolean; check: TextCheck; onSaved: () => void; onDirty: (id: string, dirty: boolean) => void }) {
  const [draft, setDraft] = useState<SlideDraft | null>(picked ? draftOf(s) : null);
  const [saving, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const dirty = !!draft && JSON.stringify(draft) !== JSON.stringify(draftOf(s));
  const id = `slide-${s.id}`;
  useEffect(() => { onDirty(id, dirty); return () => onDirty(id, false); }, [id, dirty, onDirty]);
  const issues = textIssues(draft ? [draft.kicker, draft.title, draft.body, draft.label].join(" · ") : slideWords(s), check);
  const save = () => draft && start(async () => {
    setMsg(null);
    const r = await saveSlideTextAction(s.id, { kicker: draft.kicker, title: draft.title.split("\n"), body: draft.body, primary: { label: draft.label, href: draft.href } });
    if (!r.ok) { setMsg(r.error ?? "Δεν αποθηκεύτηκε."); return; }
    setDraft(null); onSaved();
  });
  const set = (p: Partial<SlideDraft>) => draft && setDraft({ ...draft, ...p });
  return (
    <li id={`zb-${s.id}`} className={picked ? "bg-eu-chip/40" : ""}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
        {s.image ? <img src={s.image} alt="" loading="lazy" className="w-[4.5rem] h-10 shrink-0 rounded border border-eu-line-2 object-cover" /> : <span className="w-[4.5rem] h-10 shrink-0 rounded border border-dashed border-eu-line bg-eu-surface" />}
        <span className="grid flex-1 basis-60 min-w-0">
          <b className={`font-bold text-[length:var(--fs-14)] ${s.live ? "text-eu-ink" : "text-eu-ink-3"}`}>{s.title.join(" ") || "Χωρίς τίτλο"}</b>
          <span className="text-eu-muted text-[length:var(--fs-13)] break-all">{s.kicker && `${s.kicker} · `}{s.primary.label ? `κουμπί «${s.primary.label}» → ${s.primary.href}` : "χωρίς κουμπί"}</span>
        </span>
        <span title={s.live ? "Ο πελάτης το βλέπει τώρα." : "Δεν φαίνεται τώρα στο site."} className={`inline-flex items-center gap-2 font-bold text-[length:var(--fs-13)] whitespace-nowrap ${s.live ? "text-eu-green" : "text-eu-ink-3"}`}><Lamp on={s.live} />{s.live ? "Στο site" : s.label}</span>
        {!draft && <button type="button" onClick={() => setDraft(draftOf(s))} className={btn}><Pencil className="size-4" aria-hidden />Επεξεργασία</button>}
      </div>
      {!draft && issues.length > 0 && <p className="m-0 px-4 pb-3"><TextCheckChip issues={issues} isImage={false} onFix={() => setDraft(draftOf(s))} /></p>}
      {draft && (
        <form onSubmit={(e) => { e.preventDefault(); save(); }} className="grid gap-3 px-4 pb-4">
          <div className="grid grid-cols-2 gap-3">
            <label className={lab}>Μικρός τίτλος<input className={field} value={draft.kicker} maxLength={60} onChange={(e) => set({ kicker: e.target.value })} /></label>
            <label className={lab}>Κουμπί<input className={field} value={draft.label} maxLength={60} onChange={(e) => set({ label: e.target.value })} /></label>
            <label className={lab}>Μεγάλος τίτλος
              <textarea autoFocus rows={3} className={`${field} py-2`} value={draft.title} onChange={(e) => set({ title: e.target.value })} />
              <span className="font-normal text-eu-ink-3">Κάθε γραμμή εδώ είναι μία γραμμή του τίτλου: έως 3 γραμμές, 40 χαρακτήρες η καθεμία.</span>
            </label>
            <label className={lab}>Κείμενο<textarea rows={3} className={`${field} py-2`} value={draft.body} maxLength={300} onChange={(e) => set({ body: e.target.value })} /></label>
          </div>
          <label className={lab}>Σύνδεσμος του κουμπιού
            <input className={field} value={draft.href} maxLength={300} placeholder="/prosfores" onChange={(e) => set({ href: e.target.value })} />
            <span className="font-normal text-eu-ink-3">Ξεκινά με / για σελίδα του site, π.χ. /prosfores, ή με https://.</span>
          </label>
          <TextCheckChip issues={issues} isImage={false} />
          {msg && <p role="alert" className="m-0 rounded-lg bg-eu-red/10 text-eu-red font-bold px-3 py-2 text-[length:var(--fs-13)]">{msg}</p>}
          <div className="flex flex-wrap items-center gap-2">
            <button type="submit" disabled={saving || !dirty} className={btnPri}>{saving ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Check className="size-4" aria-hidden />}Αποθήκευση στο site</button>
            <button type="button" disabled={saving} onClick={() => { setDraft(null); setMsg(null); }} className={btn}>Άκυρο</button>
            <span className="text-eu-ink-3 text-[length:var(--fs-13)]">{s.live ? "Το slide αλλάζει στο site μόλις αποθηκεύσεις." : "Το slide δεν φαίνεται τώρα· η αλλαγή θα φανεί όταν ξαναβγεί."}</span>
          </div>
        </form>
      )}
    </li>
  );
}
