"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronLeft, CircleAlert, ExternalLink, Loader2, Maximize2, Minimize2, Rocket, TriangleAlert, Undo2, X } from "lucide-react";
import type { BrandBlock } from "@/lib/cms/brand-store";
import { checkBlocks, type Issue } from "@/lib/cms/brand-store-check";
import type { InfoPage } from "@/lib/cms/info-pages";
import type { PageMeta } from "@/lib/cms/custom-pages-core";
import { stable } from "@/lib/cms/list-diff";
import { PageSettings } from "./RegionMap";
import { publishZonesAction, revertZonesAction, saveZonesAction } from "@/app/admin/(shell)/cms/pages/actions";
import type { PickProduct } from "@/app/admin/(shell)/cms/brand-stores/actions";
import { StatusPill, ResultBanner } from "@/components/admin/settings/ui";
import { Designer, type DesignerDoc } from "./Designer";

/** Ό,τι αποθηκεύεται: τα components, και στις σελίδες του διαχειριστή μαζί ο τίτλος και οι περιοχές. */
const snap = (b: BrandBlock[], m: PageMeta | null) => stable(m ? { b, m } : b);

/**
 * Μια πληροφοριακή σελίδα (σταθερές ζώνες) ή μια σελίδα του διαχειριστή (περιοχές με στήλες): εδώ το περιεχόμενο, η αυτόματη
 * αποθήκευση και η δημοσίευση· το πώς δουλεύεις (χάρτης, καμβάς, ρυθμίσεις) είναι ο κοινός Designer, ίδιος με μάρκες και Wellness.
 */
export function ZonePageEditor({ page, initial, published: pub, savedAt: initSavedAt, info: initInfo, custom, publishedCustom }: { page: InfoPage; initial: BrandBlock[]; published: BrandBlock[] | null; savedAt: string | null; info: Record<string, PickProduct>; /** σελίδα του διαχειριστή: τίτλος και περιοχές με στήλες στη θέση των σταθερών ζωνών */ custom?: PageMeta; publishedCustom?: PageMeta | null }) {
  const router = useRouter();
  const [blocks, setBlocks] = useState<BrandBlock[]>(initial);
  const [meta, setMeta] = useState<PageMeta | null>(custom ?? null);
  const title = meta ? meta.title || "Σελίδα χωρίς τίτλο" : page.title;
  const [info, setInfo] = useState(initInfo);
  const [save, setSave] = useState<"idle" | "pending" | "saving" | "error">("idle");
  const [savedAt, setSavedAt] = useState(initSavedAt);
  const [pubJson, setPubJson] = useState(pub ? snap(pub, publishedCustom ?? null) : null);
  const [sel, setSel] = useState<string | null>(null);
  const [full, setFull] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string; errors?: Issue[] } | null>(null);
  const [showIssues, setShowIssues] = useState(false);
  const [busy, start] = useTransition();
  const latest = useRef({ blocks, meta });
  const savedJson = useRef(snap(initial, custom ?? null));
  const [saved, setSaved] = useState(() => snap(initial, custom ?? null)); // ό,τι έχει τώρα η βάση — από εκεί διαβάζει ο καμβάς
  const soon = useRef(false); // αλλαγή δομής (σύρσιμο, στήλες, νέα περιοχή): αποθήκευση αμέσως, για να φανεί γρήγορα στον καμβά

  const onInfo = useCallback((list: PickProduct[]) => setInfo((x) => ({ ...x, ...Object.fromEntries(list.map((p) => [p.id, p])) })), []);
  const published = pubJson !== null;
  const changed = published ? snap(blocks, meta) !== pubJson : blocks.length > 0;

  const flush = useCallback(async () => {
    setSave("saving");
    // ό,τι ΣΤΑΛΘΗΚΕ, όχι ό,τι ισχύει όταν γυρίσει η απάντηση: στο μεταξύ μπορεί να έγινε κι άλλη αλλαγή, που θα σωθεί στον επόμενο γύρο
    const sent = latest.current, json = snap(sent.blocks, sent.meta);
    const r = await saveZonesAction(page.key, sent.blocks, sent.meta ?? undefined);
    if (!r.ok) { setSave("error"); return false; }
    savedJson.current = json; setSaved(json);
    setSave(snap(latest.current.blocks, latest.current.meta) === json ? "idle" : "pending"); setSavedAt(r.at!);
    return true;
  }, [page.key]);
  useEffect(() => {
    latest.current = { blocks, meta };
    if (snap(blocks, meta) === savedJson.current) return;
    const t0 = setTimeout(() => setSave("pending"), 0);
    const t = setTimeout(() => { void flush(); }, soon.current ? 200 : 1200);
    soon.current = false;
    return () => { clearTimeout(t0); clearTimeout(t); };
  }, [blocks, meta, flush]);
  useEffect(() => {
    if (save === "idle") return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [save]);
  /** Κάθε αλλαγή του Designer: υπολογίζεται πάνω στο πιο πρόσφατο (καλείται και από τον καμβά, πολλές φορές πριν ξαναζωγραφιστεί η οθόνη). */
  const change = useCallback((fn: (d: DesignerDoc) => DesignerDoc, o?: { quick?: boolean }) => {
    const cur = latest.current, next = fn({ blocks: cur.blocks, regions: cur.meta?.regions ?? null });
    if (o?.quick) soon.current = true;
    latest.current = { blocks: next.blocks, meta: cur.meta && next.regions ? { ...cur.meta, regions: next.regions } : cur.meta };
    setBlocks(latest.current.blocks); setMeta(latest.current.meta);
  }, []);

  // «Όλη η οθόνη»: κυλά μόνο ο editor, όχι και η σελίδα της διαχείρισης από πίσω (ποτέ δύο κάθετες μπάρες)
  useEffect(() => { if (!full) return; const el = document.documentElement; el.classList.add("overflow-hidden"); return () => el.classList.remove("overflow-hidden"); }, [full]);

  const { errors, warnings } = checkBlocks(blocks);
  const errorsOf = (id: string) => errors.filter((e) => e.anchor === `blk-${id}`);
  const go = (anchor?: string) => { if (anchor?.startsWith("blk-")) setSel(`blk:${anchor.slice(4)}`); setShowIssues(false); };
  const publish = () => {
    if (errors.length) { setShowIssues(true); setResult({ ok: false, message: `Υπάρχουν ${errors.length} θέματα που πρέπει να διορθωθούν πριν τη δημοσίευση.`, errors }); return; }
    if (!window.confirm(meta ? `Δημοσίευση της σελίδας «${title}» στο ${page.path}; Οι επισκέπτες θα τη δουν αμέσως.` : `Δημοσίευση των ζωνών της σελίδας «${title}»; Οι επισκέπτες θα τις δουν αμέσως.`)) return;
    start(async () => {
      if (save !== "idle" && !(await flush())) { setResult({ ok: false, message: "Η αποθήκευση απέτυχε — δοκίμασε ξανά." }); return; }
      const r = await publishZonesAction(page.key);
      setResult(r);
      if (r.ok) { setPubJson(snap(latest.current.blocks, latest.current.meta)); router.refresh(); }
    });
  };
  const revert = () => { if (!window.confirm("Να χαθούν οι αλλαγές του πρόχειρου και να γυρίσει στη δημοσιευμένη έκδοση;")) return; start(async () => { setResult(await revertZonesAction(page.key)); window.location.reload(); }); };
  const status = !published ? (blocks.length ? (["off", "Πρόχειρο · δεν φαίνεται ακόμη στο site"] as const) : (["off", "Κενή σελίδα"] as const)) : changed ? (["incomplete", "Έχει αλλαγές που δεν φαίνονται ακόμη στο site"] as const) : (["live", "Στο site όπως τη βλέπεις"] as const);
  const saveText = save === "saving" ? "Αποθήκευση…" : save === "pending" ? "Αλλαγές…" : save === "error" ? "Η αποθήκευση απέτυχε" : savedAt ? `Αποθηκεύτηκε ${new Date(savedAt).toLocaleTimeString("el-GR", { hour: "2-digit", minute: "2-digit" })}` : "Χωρίς αλλαγές";

  return (
    <div className={`@container grid gap-3 min-w-0 ${full ? "fixed inset-0 z-50 overflow-y-auto content-start bg-eu-surface p-6" : ""}`}>
        {/* λεπτή σταθερή κεφαλίδα: πού είσαι, κατάσταση, έλεγχος, δημοσίευση */}
        <div className="sticky top-0 z-30 -mx-4 @md:-mx-6 -mt-4 @md:-mt-6 px-4 @md:px-6 py-2 bg-eu-surface/95 backdrop-blur border-b border-eu-line grid gap-2">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <Link href="/admin/cms/pages" aria-label="Πίσω στις ζώνες σελίδων" className="inline-flex items-center gap-0.5 text-eu-blue font-bold text-[length:var(--fs-13)] min-h-11 md:min-h-8 hover:underline"><ChevronLeft className="size-4" aria-hidden /> Σελίδες</Link>
            <h2 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-20)] min-w-0">{title}</h2>
            <StatusPill status={status[0]} text={status[1]} />
            <span role="status" className={`inline-flex items-center gap-1.5 text-[length:var(--fs-12)] font-semibold ${save === "error" ? "text-eu-red" : "text-eu-muted"}`}>{save === "saving" ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : save === "idle" ? <Check className="size-3.5" aria-hidden /> : null}{saveText}</span>
            <div className="ml-auto flex flex-wrap items-center gap-1.5">
              {meta && <button type="button" onClick={() => setFull((x) => !x)} aria-pressed={full} title={full ? "Πίσω στη διαχείριση" : "Ο καμβάς σε όλο το παράθυρο, χωρίς το μενού της διαχείρισης"} className="inline-flex items-center gap-1 rounded-full px-2.5 min-h-11 md:min-h-9 font-bold text-eu-ink-3 text-[length:var(--fs-13)] hover:bg-white">{full ? <Minimize2 className="size-4" aria-hidden /> : <Maximize2 className="size-4" aria-hidden />}{full ? "Μικρότερο" : "Όλη η οθόνη"}</button>}
              {published && <a href={page.path} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-full px-2.5 min-h-11 md:min-h-9 font-bold text-eu-ink-3 text-[length:var(--fs-13)] hover:bg-white">Στο site <ExternalLink className="size-3.5" aria-hidden /></a>}
              {published && changed && <button type="button" onClick={revert} disabled={busy} title="Το πρόχειρο γυρίζει στη δημοσιευμένη έκδοση" className="inline-flex items-center gap-1 rounded-full border border-eu-line bg-white px-3 min-h-11 md:min-h-9 font-bold text-[length:var(--fs-13)] hover:border-eu-navy"><Undo2 className="size-4" aria-hidden /> Ακύρωση αλλαγών</button>}
              {(errors.length > 0 || warnings.length > 0) && <button type="button" onClick={() => setShowIssues((x) => !x)} aria-expanded={showIssues} className={`inline-flex items-center gap-1 rounded-full border px-3 min-h-11 md:min-h-9 font-bold text-[length:var(--fs-13)] bg-white ${errors.length ? "border-eu-red text-eu-red" : "border-eu-amber text-eu-ink-2"}`}>{errors.length ? <CircleAlert className="size-4" aria-hidden /> : <TriangleAlert className="size-4 text-eu-amber" aria-hidden />}{errors.length ? `${errors.length} για διόρθωση` : `${warnings.length} συστάσεις`}</button>}
              <button data-help="zones.publish" type="button" onClick={publish} disabled={busy || !changed} className="inline-flex items-center gap-1.5 rounded-full bg-eu-navy text-white font-bold text-[length:var(--fs-13)] px-4 min-h-11 md:min-h-9 hover:bg-eu-blue disabled:opacity-45">{busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Rocket className="size-4" aria-hidden />}{changed ? "Δημοσίευση" : "Δημοσιευμένη"}</button>
            </div>
          </div>
          {result && <div className="relative"><ResultBanner ok={result.ok}><span className="block pr-8">{result.message}</span></ResultBanner><button type="button" onClick={() => setResult(null)} aria-label="Κλείσιμο" className="absolute top-1 right-1 size-10 grid place-items-center rounded-full text-eu-muted hover:bg-white/60"><X className="size-4" aria-hidden /></button></div>}
          {showIssues && (errors.length > 0 || warnings.length > 0) && (
            <ul className="m-0 list-none grid gap-1 rounded-xl bg-white border border-eu-line p-2">
              {[...errors.map((e) => ({ ...e, err: true })), ...warnings.map((w) => ({ ...w, err: false }))].map((x, k) => (
                <li key={k}><button type="button" onClick={() => go(x.anchor)} className="w-full text-left flex items-start gap-2 rounded-lg px-2 py-1.5 min-h-11 hover:bg-eu-surface">{x.err ? <CircleAlert className="size-4 mt-0.5 shrink-0 text-eu-red" aria-hidden /> : <TriangleAlert className="size-4 mt-0.5 shrink-0 text-eu-amber" aria-hidden />}<span className="text-[length:var(--fs-13)]"><b>{x.where}:</b> {x.msg}</span></button></li>
              ))}
            </ul>
          )}
        </div>
      <Designer page={meta ? undefined : page} src={`${page.path}?preview=1${meta ? "&design=1" : ""}`} blocks={blocks} regions={meta?.regions ?? null} change={change}
        doc={snap(blocks, meta)} saved={saved} saving={save !== "idle"} sel={sel} onSel={setSel} brand={EURONICS} info={info} onInfo={onInfo} errorsOf={errorsOf}
        pagePanel={meta && <PageSettings slug={page.key} path={page.path} meta={meta} setMeta={setMeta} published={published} />} />
    </div>
  );
}
const EURONICS = { brandId: null, brandName: "Euronics" };
