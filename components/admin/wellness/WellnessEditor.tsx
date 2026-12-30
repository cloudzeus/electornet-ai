"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import { Check, ChevronLeft, CircleAlert, ExternalLink, Eye, EyeOff, Loader2, Maximize2, Minimize2, Pencil, Plus, Rocket, TriangleAlert, Undo2, X } from "lucide-react";
import { ProductList } from "@/components/admin/cms/brand/ProductPicker";
import { Designer, type DesignerDoc } from "@/components/admin/cms/Designer";
import { SiteLinkInput } from "@/components/admin/SiteLinkInput";
import { ImageUrlField } from "@/components/admin/promos/ImageUrlField";
import { ResultBanner, StatusPill } from "@/components/admin/settings/ui";
import type { PickProduct } from "@/app/admin/(shell)/cms/brand-stores/actions";
import { publishWellnessAction, saveWellnessAction, unpublishWellnessAction } from "@/app/admin/(shell)/wellness/actions";
import { checkBlocks, type Issue } from "@/lib/cms/brand-store-check";
import { stable } from "@/lib/cms/list-diff";
import { WL_FIXED, type WellnessDoc } from "@/lib/wellness/model";

type Mag = { key: string; title: string; live: boolean };
type BlogCat = { slug: string; name: string; count: number };
/** Άρθρο για τις κάρτες της βιτρίνας και τον επιλογέα. */
export type WlArt = { cat: string; catName: string; slug: string; title: string; cover: string | null; at: number };

const input = "w-full rounded-xl border-2 border-eu-line px-3 min-h-11 text-[length:var(--fs-15)] bg-white";
const lbl = "grid gap-1 text-[length:var(--fs-14)] font-bold text-eu-ink-2";
const hint = "m-0 text-eu-muted text-[length:var(--fs-13)] leading-snug";
const topBtn = "inline-flex items-center gap-1 rounded-full px-2.5 min-h-9 font-bold text-eu-ink-3 text-[length:var(--fs-13)] hover:bg-white";
const EURONICS = { brandId: null, brandName: "Euronics" };

/**
 * Η σελίδα /wellness: εδώ το περιεχόμενό της, η αυτόματη αποθήκευση και η δημοσίευση· το πώς δουλεύεις (στοιχεία και περιοχές
 * αριστερά, η ίδια η σελίδα στη μέση, ρυθμίσεις δεξιά) είναι ο κοινός Designer, ίδιος με τις δικές σου σελίδες και τις μάρκες.
 * Hero, θεματικές, βιτρίνα και υπολογιστές είναι τα σταθερά κομμάτια της: τα πατάς για να τα ρυθμίσεις, τα σέρνεις για τη σειρά.
 */
export function WellnessEditor({ initial, published, savedAt: initSavedAt, info: initialInfo, issues, blogCats, arts, canPublish }: {
  initial: WellnessDoc;
  /** ό,τι βλέπει τώρα ο κόσμος· null = δεν έχει δημοσιευτεί */
  published: WellnessDoc | null;
  savedAt: string | null;
  info: Record<string, PickProduct>;
  issues: Mag[];
  blogCats: BlogCat[];
  arts: WlArt[];
  canPublish: boolean;
}) {
  const [doc, setDoc] = useState<WellnessDoc>(initial);
  const [info, setInfo] = useState(initialInfo);
  const [sel, setSel] = useState<string | null>(null);
  const [save, setSave] = useState<"idle" | "pending" | "saving" | "error">("idle");
  const [savedAt, setSavedAt] = useState(initSavedAt);
  const [pubJson, setPubJson] = useState(published ? stable(published) : null);
  const [full, setFull] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [showIssues, setShowIssues] = useState(false);
  const [pick, setPick] = useState<number | null>(null); // ποια κάρτα άρθρου της βιτρίνας αλλάζει
  const [busy, start] = useTransition();
  const latest = useRef(doc);
  const savedJson = useRef(stable(initial));
  const [saved, setSaved] = useState(() => stable(initial)); // ό,τι έχει τώρα η βάση — από εκεί διαβάζει ο καμβάς
  const soon = useRef(false); // αλλαγή δομής (σύρσιμο, στήλες, νέα περιοχή): αποθήκευση αμέσως, για να φανεί γρήγορα στον καμβά

  const onInfo = useCallback((ps: PickProduct[]) => setInfo((x) => ({ ...x, ...Object.fromEntries(ps.map((p) => [p.id, p])) })), []);
  /** Κάθε αλλαγή υπολογίζεται πάνω στο πιο πρόσφατο (ο καμβάς καλεί πολλές φορές πριν ξαναζωγραφιστεί η οθόνη). */
  const up = useCallback((patch: Partial<WellnessDoc>) => { latest.current = { ...latest.current, ...patch }; setDoc(latest.current); setResult(null); }, []);
  const change = useCallback((fn: (d: DesignerDoc) => DesignerDoc, o?: { quick?: boolean }) => {
    const n = fn({ blocks: latest.current.blocks, regions: latest.current.regions });
    if (o?.quick) soon.current = true;
    up({ blocks: n.blocks, regions: n.regions ?? latest.current.regions });
  }, [up]);

  const flush = useCallback(async () => {
    setSave("saving");
    // ό,τι ΣΤΑΛΘΗΚΕ, όχι ό,τι ισχύει όταν γυρίσει η απάντηση: στο μεταξύ μπορεί να έγινε κι άλλη αλλαγή, που θα σωθεί στον επόμενο γύρο
    const sent = latest.current, json = stable(sent);
    const r = await saveWellnessAction(sent).catch(() => ({ ok: false as const, at: undefined }));
    if (!r.ok) { setSave("error"); return false; }
    savedJson.current = json; setSaved(json);
    setSave(stable(latest.current) === json ? "idle" : "pending"); setSavedAt(r.at ?? null);
    return true;
  }, []);
  useEffect(() => {
    if (stable(doc) === savedJson.current) return;
    const t0 = setTimeout(() => setSave("pending"), 0);
    const t = setTimeout(() => { void flush(); }, soon.current ? 200 : 1200);
    soon.current = false;
    return () => { clearTimeout(t0); clearTimeout(t); };
  }, [doc, flush]);
  useEffect(() => {
    if (save === "idle") return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [save]);
  // «Όλη η οθόνη»: κυλά μόνο ο editor, όχι και η σελίδα της διαχείρισης από πίσω (ποτέ δύο κάθετες μπάρες)
  useEffect(() => { if (!full) return; const el = document.documentElement; el.classList.add("overflow-hidden"); return () => el.classList.remove("overflow-hidden"); }, [full]);

  const isPublished = pubJson !== null;
  const changed = !isPublished || stable(doc) !== pubJson;
  const { errors, warnings } = checkBlocks(doc.blocks);
  const errorsOf = (id: string) => errors.filter((e) => e.anchor === `blk-${id}`);
  const go = (anchor?: string) => { if (anchor?.startsWith("blk-")) setSel(`blk:${anchor.slice(4)}`); setShowIssues(false); };
  const publish = () => {
    if (errors.length) { setShowIssues(true); setResult({ ok: false, message: errors.length === 1 ? "1 σημείο θέλει διόρθωση πριν τη δημοσίευση." : `${errors.length} σημεία θέλουν διόρθωση πριν τη δημοσίευση.` }); return; }
    if (!window.confirm(doc.visible ? "Δημοσίευση του Euronics Wellness; Οι επισκέπτες θα το δουν αμέσως στο /wellness." : "Η ενότητα είναι κρυφή: με τη δημοσίευση το /wellness παύει να φαίνεται. Συνέχεια;")) return;
    start(async () => {
      const sent = latest.current;
      const r = await publishWellnessAction(sent).catch(() => ({ ok: false, message: "Η δημοσίευση απέτυχε — δοκίμασε ξανά." }));
      setResult(r);
      if (r.ok) { const json = stable(sent); savedJson.current = json; setSaved(json); setPubJson(json); setSave(stable(latest.current) === json ? "idle" : "pending"); }
    });
  };
  const unpublish = () => {
    if (!window.confirm("Απόσυρση του Euronics Wellness; Το /wellness δεν θα φαίνεται πια. Το πρόχειρο μένει όπως είναι.")) return;
    start(async () => { const r = await unpublishWellnessAction().catch(() => ({ ok: false, message: "Η απόσυρση απέτυχε — δοκίμασε ξανά." })); setResult(r); if (r.ok) setPubJson(null); });
  };
  const status = !isPublished ? (["off", "Πρόχειρο · δεν φαίνεται ακόμη στο site"] as const) : changed ? (["incomplete", "Έχει αλλαγές που δεν φαίνονται ακόμη στο site"] as const) : doc.visible ? (["live", "Στο site όπως τη βλέπεις"] as const) : (["off", "Δημοσιευμένη ως κρυφή"] as const);
  const saveText = save === "saving" ? "Αποθήκευση…" : save === "pending" ? "Αλλαγές…" : save === "error" ? "Η αποθήκευση απέτυχε" : savedAt ? `Αποθηκεύτηκε ${new Date(savedAt).toLocaleTimeString("el-GR", { hour: "2-digit", minute: "2-digit" })}` : "Χωρίς αλλαγές";

  // οι κάρτες άρθρων της βιτρίνας: όσες διάλεξες, αλλιώς τα νεότερα των τσεκαρισμένων κατηγοριών (ό,τι θα δείξει και το site)
  const bySlug = useMemo(() => { const m = new Map<string, WlArt>(); for (const a of arts) if (!m.has(a.slug)) m.set(a.slug, a); return m; }, [arts]);
  const cards = useMemo(() => {
    if (doc.articles.length) return doc.articles.flatMap((s) => { const a = bySlug.get(s); return a ? [a] : []; });
    const seen = new Set<string>();
    return arts.filter((a) => doc.blogCategories.includes(a.cat) && !seen.has(a.slug) && !!seen.add(a.slug)).sort((a, b) => b.at - a.at).slice(0, 5);
  }, [arts, bySlug, doc.articles, doc.blogCategories]);
  const pickArticle = (slug: string) => {
    const base = cards.map((c) => c.slug);
    if (pick != null) { if (pick >= base.length) base.push(slug); else base[pick] = slug; }
    up({ articles: [...new Set(base)].slice(0, 6) });
    setPick(null);
  };

  const list = { brandId: null as string | null, brandName: "Euronics", info, onInfo };
  const mag = issues.find((i) => i.key === doc.magazineKey) ?? null;
  // το help:gen βρίσκει τα κλειδιά μόνο γραμμένα ολόκληρα: help-key="hero" help-key="thematikes" help-key="vitrina" help-key="ypologistes" help-key="periodiko"
  const group = (key: string, children: ReactNode) => <div data-help={key} className="grid gap-3 min-w-0">{children}</div>;
  const fixed = {
    hero: {
      label: WL_FIXED.hero, help: "Η μεγάλη εικόνα με τον τίτλο. Τα δύο κουμπιά της οδηγούν στους υπολογιστές και στη βιτρίνα.",
      panel: group("hero", <>
        <ImageUrlField label="Εικόνα hero" value={doc.hero.image} onChange={(v) => up({ hero: { ...doc.hero, image: v } })} help="Οριζόντια φωτογραφία· σκουραίνει αυτόματα αριστερά για να διαβάζεται ο τίτλος." />
        <label className={lbl}>Τίτλος<input className={input} maxLength={80} value={doc.hero.title} onChange={(e) => up({ hero: { ...doc.hero, title: e.target.value } })} /></label>
        <label className={lbl}>Υπότιτλος<textarea rows={3} maxLength={240} className={`${input} py-2`} value={doc.hero.sub} onChange={(e) => up({ hero: { ...doc.hero, sub: e.target.value } })} /></label>
      </>),
    },
    themes: {
      label: WL_FIXED.themes, help: "Οι 4 κάρτες με φωτογραφία. Στον σύνδεσμο γράψε / και διάλεξε σελίδα (κατηγορία, μάρκα, άρθρο).",
      panel: group("thematikes", doc.themes.map((t, i) => (
        <div key={i} className="grid gap-2 rounded-xl bg-eu-surface p-3 min-w-0">
          <span className="font-bold text-eu-ink text-[length:var(--fs-14)]">Κάρτα {i + 1}{t.href ? "" : " · χωρίς σύνδεσμο"}</span>
          <label className={lbl}>Τίτλος<input className={input} maxLength={60} value={t.title} onChange={(e) => up({ themes: doc.themes.with(i, { ...t, title: e.target.value }) })} /></label>
          <label className={lbl}>Κείμενο<textarea rows={2} maxLength={160} className={`${input} py-2`} value={t.text} onChange={(e) => up({ themes: doc.themes.with(i, { ...t, text: e.target.value }) })} /></label>
          <SiteLinkInput label="Σύνδεσμος" inputClass={input} value={t.href} onChange={(v) => up({ themes: doc.themes.with(i, { ...t, href: v }) })} />
          <ImageUrlField label="Φωτογραφία" value={t.image} onChange={(v) => up({ themes: doc.themes.with(i, { ...t, image: v }) })} />
        </div>
      ))),
    },
    showcase: {
      label: WL_FIXED.showcase, help: "Προϊόντα με τη σειρά σου και ανάμεσά τους κάρτες άρθρων του Blog. Χωρίς προϊόντα και άρθρα, η βιτρίνα δεν φαίνεται.",
      panel: group("vitrina", <>
        <ProductList {...list} label="Προϊόντα της βιτρίνας" ids={doc.showcaseIds} max={12} onChange={(ids) => up({ showcaseIds: ids })} />
        <div className="grid gap-1.5 min-w-0">
          <span className="font-bold text-eu-ink text-[length:var(--fs-14)]">Κάρτες άρθρων</span>
          <p className={hint}>{doc.articles.length ? "Τις έχεις διαλέξει εσύ: μένουν αυτές μέχρι να τις αλλάξεις." : "Μπαίνουν μόνα τους τα νεότερα άρθρα των κατηγοριών που τσεκάρεις πιο κάτω."}</p>
          {cards.map((c, i) => (
            <button key={c.slug} type="button" onClick={() => setPick(i)} title="Άλλαξε το άρθρο αυτής της θέσης" className="grid grid-cols-[40px_minmax(0,1fr)_auto] items-center gap-2 rounded-xl border border-eu-line bg-white p-1.5 text-left hover:border-eu-blue">
              <span className="relative h-8 overflow-hidden rounded-lg bg-eu-surface">{c.cover && (
                // eslint-disable-next-line @next/next/no-img-element -- εξώφυλλο άρθρου από τη βιβλιοθήκη media
                <img src={c.cover} alt="" className="absolute inset-0 size-full object-cover" />
              )}</span>
              <span className="min-w-0"><span className="block truncate font-bold text-eu-ink text-[length:var(--fs-13)]">{c.title}</span><span className="block text-eu-muted text-[length:var(--fs-12)]">{i === 0 ? "Μεγάλη κάρτα · " : ""}{c.catName}</span></span>
              <Pencil className="size-4 text-eu-blue" aria-hidden />
            </button>
          ))}
          <div className="flex flex-wrap gap-1.5">
            {cards.length < 6 && <button type="button" onClick={() => setPick(cards.length)} className="inline-flex items-center gap-1 rounded-full border border-dashed border-eu-blue/70 bg-white px-3 min-h-9 font-bold text-eu-blue text-[length:var(--fs-13)] hover:bg-eu-chip"><Plus className="size-4" aria-hidden />Διάλεξε άρθρο</button>}
            {doc.articles.length > 0 && <button type="button" onClick={() => up({ articles: [] })} className="inline-flex items-center gap-1 rounded-full border border-eu-line bg-white px-3 min-h-9 font-bold text-eu-ink-2 text-[length:var(--fs-13)] hover:border-eu-navy"><Undo2 className="size-4" aria-hidden />Αυτόματα ξανά</button>}
          </div>
        </div>
        <div className="grid gap-1 min-w-0">
          <span className="font-bold text-eu-ink text-[length:var(--fs-14)]">Κατηγορίες Blog για τα αυτόματα άρθρα</span>
          {blogCats.length === 0 && <p className={hint}>Δεν υπάρχουν ορατές κατηγορίες Blog.</p>}
          {blogCats.map((c) => (
            <label key={c.slug} className="inline-flex items-center gap-2 rounded-lg px-1 min-h-9 font-semibold text-eu-ink-2 text-[length:var(--fs-14)] hover:bg-eu-surface">
              <input type="checkbox" className="size-5 accent-eu-navy" checked={doc.blogCategories.includes(c.slug)}
                onChange={(e) => up({ blogCategories: e.target.checked ? [...doc.blogCategories, c.slug] : doc.blogCategories.filter((s) => s !== c.slug) })} />
              {c.name} <span className="font-normal text-eu-muted text-[length:var(--fs-13)]">· {c.count >= 4 ? "4+" : c.count} άρθρα</span>
            </label>
          ))}
        </div>
      </>),
    },
    calc: {
      label: WL_FIXED.calc, help: "Η σκούρα κάρτα που οδηγεί στους υπολογιστές και, δίπλα της, το περιοδικό. Οι προτάσεις προϊόντων φαίνονται κάτω από κάθε υπολογιστή.",
      panel: <>
        {group("ypologistes", <>
          <label className={lbl}>Τίτλος κάρτας<textarea rows={2} maxLength={90} className={`${input} py-2`} value={doc.calc.title} onChange={(e) => up({ calc: { ...doc.calc, title: e.target.value } })} /></label>
          <label className={lbl}>Κείμενο κάρτας<textarea rows={3} maxLength={240} className={`${input} py-2`} value={doc.calc.text} onChange={(e) => up({ calc: { ...doc.calc, text: e.target.value } })} /></label>
          <ProductList {...list} label="Προτάσεις δίπλα στο BMI" help="π.χ. έξυπνες ζυγαριές" ids={doc.calc.recos.bmi} max={4} onChange={(ids) => up({ calc: { ...doc.calc, recos: { ...doc.calc.recos, bmi: ids } } })} />
          <ProductList {...list} label="Προτάσεις δίπλα στις θερμίδες" help="π.χ. smartwatches, trackers" ids={doc.calc.recos.tdee} max={4} onChange={(ids) => up({ calc: { ...doc.calc, recos: { ...doc.calc.recos, tdee: ids } } })} />
          <ProductList {...list} label="Προτάσεις δίπλα στη μέση/ύψος" help="π.χ. πιεσόμετρα, ζυγαριές" ids={doc.calc.recos.whtr} max={4} onChange={(ids) => up({ calc: { ...doc.calc, recos: { ...doc.calc.recos, whtr: ids } } })} />
        </>)}
        {group("periodiko", <>
          <label className={lbl}>Περιοδικό Wellness
            <select className={input} value={doc.magazineKey ?? ""} onChange={(e) => up({ magazineKey: e.target.value || null })}>
              <option value="">Χωρίς περιοδικό</option>
              {issues.map((i) => <option key={i.key} value={i.key}>{i.title}{i.live ? "" : " (μη δημοσιευμένο)"}</option>)}
            </select>
          </label>
          {mag && !mag.live && <p role="status" className="m-0 flex items-start gap-2 rounded-xl bg-eu-amber/15 px-3 py-2 text-eu-ink-2 text-[length:var(--fs-13)]"><CircleAlert className="size-4 mt-0.5 shrink-0" aria-hidden />Το τεύχος δεν είναι δημοσιευμένο, άρα δεν θα φανεί στη σελίδα.</p>}
          <p className={hint}>Τα τεύχη φτιάχνονται στους <Link href="/admin/katalogoi" className="font-bold text-eu-blue hover:underline">Ψηφιακούς καταλόγους</Link>.</p>
        </>)}
      </>,
    },
  };

  const pagePanel = (
    <div className="grid gap-3 min-w-0">
      <h3 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-15)]">Ρυθμίσεις σελίδας</h3>
      <button type="button" data-help="orati" onClick={() => up({ visible: !doc.visible })} aria-pressed={doc.visible} className={`flex items-center gap-2 rounded-xl border-2 px-3 min-h-11 text-left font-bold text-[length:var(--fs-14)] ${doc.visible ? "border-eu-green/50 bg-eu-green/10 text-eu-green" : "border-eu-line bg-eu-surface text-eu-ink-2"}`}>
        {doc.visible ? <Eye className="size-4 shrink-0" aria-hidden /> : <EyeOff className="size-4 shrink-0" aria-hidden />}{doc.visible ? "Η ενότητα φαίνεται στον κόσμο" : "Η ενότητα είναι κρυφή"}
      </button>
      <p className={hint}>{doc.visible ? "Πάτα για να την κρύψεις: το /wellness παύει να απαντά μόλις δημοσιεύσεις." : "Πάτα για να φανεί ξανά μετά τη δημοσίευση."}</p>
      <div data-help="seo" className="grid gap-2 rounded-xl bg-eu-surface p-3 min-w-0">
        <span className="font-bold text-eu-ink text-[length:var(--fs-14)]">Πώς φαίνεται στη Google</span>
        <label className={lbl}><span>Τίτλος <span className="font-normal text-eu-muted">{doc.seo.title.length}/70</span></span>
          <input className={input} maxLength={70} value={doc.seo.title} placeholder={`Euronics Wellness — ${doc.hero.title.replace(/\.$/, "")}`} onChange={(e) => up({ seo: { ...doc.seo, title: e.target.value } })} />
        </label>
        <label className={lbl}><span>Περιγραφή <span className="font-normal text-eu-muted">{doc.seo.description.length}/170</span></span>
          <textarea rows={4} className={`${input} py-2`} maxLength={170} value={doc.seo.description} placeholder={doc.hero.sub} onChange={(e) => up({ seo: { ...doc.seo, description: e.target.value } })} />
        </label>
        <p className={hint}>Κενά = ο τίτλος και ο υπότιτλος του hero.</p>
      </div>
      <p className={hint}>Πάτα οτιδήποτε πάνω στη σελίδα για να το ρυθμίσεις εδώ. Οι αλλαγές αποθηκεύονται μόνες τους· ο κόσμος τις βλέπει μετά τη «Δημοσίευση».</p>
      <p className={hint}>Το My Wellness δεν έχει ρυθμίσεις: οι μετρήσεις μένουν μόνο στη συσκευή του πελάτη.</p>
    </div>
  );

  return (
    <div className={`@container grid gap-3 min-w-0 ${full ? "fixed inset-0 z-50 overflow-y-auto content-start bg-eu-surface p-6" : ""}`}>
      {/* λεπτή σταθερή κεφαλίδα, ίδια με κάθε άλλη σελίδα: πού είσαι, κατάσταση, έλεγχος, δημοσίευση */}
      <div className="sticky top-0 z-30 -mx-4 @md:-mx-6 -mt-4 @md:-mt-6 px-4 @md:px-6 py-2 bg-eu-surface/95 backdrop-blur border-b border-eu-line grid gap-2">
        <div data-help="katastasi" className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <Link href="/admin/cms/pages" className="inline-flex items-center gap-0.5 text-eu-blue font-bold text-[length:var(--fs-13)] min-h-8 hover:underline"><ChevronLeft className="size-4" aria-hidden /> Σελίδες</Link>
          <h2 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-20)] min-w-0">Euronics Wellness</h2>
          <StatusPill status={status[0]} text={status[1]} />
          <span role="status" className={`inline-flex items-center gap-1.5 text-[length:var(--fs-12)] font-semibold ${save === "error" ? "text-eu-red" : "text-eu-muted"}`}>{save === "saving" ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : save === "idle" ? <Check className="size-3.5" aria-hidden /> : null}{saveText}</span>
          <div className="ml-auto flex flex-wrap items-center gap-1.5">
            <button type="button" onClick={() => setFull((x) => !x)} aria-pressed={full} title={full ? "Πίσω στη διαχείριση" : "Ο καμβάς σε όλο το παράθυρο, χωρίς το μενού της διαχείρισης"} className={topBtn}>{full ? <Minimize2 className="size-4" aria-hidden /> : <Maximize2 className="size-4" aria-hidden />}{full ? "Μικρότερο" : "Όλη η οθόνη"}</button>
            {isPublished && doc.visible && <a href="/wellness" target="_blank" rel="noopener noreferrer" className={topBtn}>Στο site <ExternalLink className="size-3.5" aria-hidden /></a>}
            {canPublish && isPublished && <button type="button" onClick={unpublish} disabled={busy} title="Το /wellness παύει να φαίνεται· το πρόχειρο μένει" className="inline-flex items-center gap-1 rounded-full border border-eu-line bg-white px-3 min-h-9 font-bold text-eu-red text-[length:var(--fs-13)] hover:border-eu-red disabled:opacity-45"><Undo2 className="size-4" aria-hidden /> Απόσυρση</button>}
            {(errors.length > 0 || warnings.length > 0) && <button type="button" onClick={() => setShowIssues((x) => !x)} aria-expanded={showIssues} className={`inline-flex items-center gap-1 rounded-full border px-3 min-h-9 font-bold text-[length:var(--fs-13)] bg-white ${errors.length ? "border-eu-red text-eu-red" : "border-eu-amber text-eu-ink-2"}`}>{errors.length ? <CircleAlert className="size-4" aria-hidden /> : <TriangleAlert className="size-4 text-eu-amber" aria-hidden />}{errors.length ? `${errors.length} για διόρθωση` : warnings.length === 1 ? "1 σύσταση" : `${warnings.length} συστάσεις`}</button>}
            {canPublish && <button type="button" onClick={publish} disabled={busy || !changed} className="inline-flex items-center gap-1.5 rounded-full bg-eu-navy text-white font-bold text-[length:var(--fs-13)] px-4 min-h-9 hover:bg-eu-blue disabled:opacity-45">{busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Rocket className="size-4" aria-hidden />}{changed ? "Δημοσίευση" : "Δημοσιευμένη"}</button>}
          </div>
        </div>
        {result && <div className="relative"><ResultBanner ok={result.ok}><span className="block pr-8">{result.message}</span></ResultBanner><button type="button" onClick={() => setResult(null)} aria-label="Κλείσιμο" className="absolute top-1 right-1 size-10 grid place-items-center rounded-full text-eu-muted hover:bg-white/60"><X className="size-4" aria-hidden /></button></div>}
        {showIssues && (errors.length > 0 || warnings.length > 0) && (
          <ul className="m-0 list-none grid gap-1 rounded-xl bg-white border border-eu-line p-2">
            {[...errors.map((e) => ({ ...e, err: true })), ...warnings.map((w) => ({ ...w, err: false }))].map((x: Issue & { err: boolean }, k) => (
              <li key={k}><button type="button" onClick={() => go(x.anchor)} className="w-full text-left flex items-start gap-2 rounded-lg px-2 py-1.5 min-h-9 hover:bg-eu-surface">{x.err ? <CircleAlert className="size-4 mt-0.5 shrink-0 text-eu-red" aria-hidden /> : <TriangleAlert className="size-4 mt-0.5 shrink-0 text-eu-amber" aria-hidden />}<span className="text-[length:var(--fs-13)]"><b>{x.where}:</b> {x.msg}</span></button></li>
            ))}
          </ul>
        )}
      </div>

      <Designer src="/wellness?preview=1&design=1" blocks={doc.blocks} regions={doc.regions} change={change} doc={stable(doc)} saved={saved} saving={save !== "idle"}
        sel={sel} onSel={setSel} brand={EURONICS} info={info} onInfo={onInfo} errorsOf={errorsOf} fixed={fixed} pagePanel={pagePanel} />

      {pick != null && (
        <ArticlePicker arts={[...bySlug.values()].sort((a, b) => b.at - a.at)} current={cards[pick]?.slug} onPick={pickArticle} onClose={() => setPick(null)} />
      )}
    </div>
  );
}

/** Παράθυρο «Ποιο άρθρο να μπει εδώ;»: όλα τα ζωντανά άρθρα του Blog, με αναζήτηση. */
function ArticlePicker({ arts, current, onPick, onClose }: { arts: WlArt[]; current?: string; onPick: (slug: string) => void; onClose: () => void }) {
  const [q, setQ] = useState("");
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);
  const hits = arts.filter((a) => a.title.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <div role="dialog" aria-modal="true" aria-label="Επιλογή άρθρου" className="fixed inset-0 z-50 grid place-items-center bg-eu-navy/45 p-4" onClick={onClose}>
      <div className="grid w-full max-w-lg content-start gap-3 rounded-2xl bg-white p-4 max-h-[82vh]" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start gap-2">
          <div>
            <h3 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-17)]">Ποιο άρθρο να μπει σε αυτή τη θέση;</h3>
            <p className="m-0 mt-0.5 text-eu-muted text-[length:var(--fs-13)]">Μόλις διαλέξεις, οι κάρτες σταματούν να αλλάζουν μόνες τους: τις ορίζεις εσύ.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Κλείσιμο" className="ml-auto grid size-10 shrink-0 place-items-center rounded-full hover:bg-eu-surface"><X className="size-5" aria-hidden /></button>
        </div>
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ψάξε άρθρο…" aria-label="Αναζήτηση άρθρου"
          className="w-full rounded-xl border-2 border-eu-line px-3 min-h-11 text-[length:var(--fs-15)] outline-none focus:border-eu-blue" />
        <ul className="m-0 p-0 list-none grid gap-1 overflow-auto overscroll-contain">
          {hits.map((a) => (
            <li key={a.slug}>
              <button type="button" onClick={() => onPick(a.slug)} aria-pressed={a.slug === current}
                className={`grid w-full grid-cols-[48px_1fr] items-center gap-2.5 rounded-xl border-2 p-1.5 text-left ${a.slug === current ? "border-eu-blue bg-eu-chip" : "border-transparent hover:border-eu-line"}`}>
                <span className="relative h-9 overflow-hidden rounded-lg bg-eu-surface">{a.cover && (
                  // eslint-disable-next-line @next/next/no-img-element -- εξώφυλλο άρθρου από τη βιβλιοθήκη media
                  <img src={a.cover} alt="" className="absolute inset-0 size-full object-cover" />
                )}</span>
                <span className="min-w-0">
                  <span className="block truncate font-bold text-eu-ink text-[length:var(--fs-14)]">{a.title}</span>
                  <span className="block text-eu-muted text-[length:var(--fs-12)]">{a.catName}{a.slug === current ? " · είναι ήδη εδώ" : ""}</span>
                </span>
              </button>
            </li>
          ))}
          {hits.length === 0 && <li className="px-2 py-3 text-eu-muted text-[length:var(--fs-13)]">Κανένα άρθρο δεν ταιριάζει.</li>}
        </ul>
      </div>
    </div>
  );
}
