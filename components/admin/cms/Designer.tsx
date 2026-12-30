"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowDown, ArrowLeft, ArrowUp, CalendarClock, Check, ChevronRight, CircleAlert, Copy, Eye, EyeOff, GripVertical, LayoutGrid, Lock, Package, Plus, Trash2 } from "lucide-react";
import type { BrandBlock } from "@/lib/cms/brand-store";
import type { Issue } from "@/lib/cms/brand-store-check";
import { zoneInfo, type InfoPage, type InfoZone } from "@/lib/cms/info-pages";
import { findText, fitBlocks, newRegion, setText, zoneHead, zoneKey, zoneLabel, zonesOf, type Region, type RegionLayout, type TextSpot } from "@/lib/cms/custom-pages-core";
import { RegionMap, RegionSettings } from "./RegionMap";
import type { PickProduct } from "@/app/admin/(shell)/cms/brand-stores/actions";
import { BLOCK_INFO, BlockFields, newBlock } from "./brand/BlockEditors";
import { LookDeviceContext } from "./LookPanel";
import type { LookDevice } from "@/lib/cms/look";
import { AddDialog, BLOCK_ICON, ico, LivePreview, useFocusText, visSummary, VisibilityForm, type Vis } from "./EditorKit";
import { PickerBrand } from "./brand/ImagePicker";

const zoneOf = (b: BrandBlock) => b.zone ?? "top";
const regionOfZone = (z: string) => z.slice(0, z.lastIndexOf("-"));
/** Όνομα γραμμής: το είδος και ΤΙ δείχνει (τίτλος, banner, προσφορά, κωδικός κουπονιού). */
export const blockName = (b: BrandBlock) => {
  const what = b.title || ("designTitle" in b && b.mode === "design" && b.designTitle) || ("placementTitle" in b && b.placementTitle) || ("promotionName" in b && b.promotionName) || (b.type === "coupon" && b.code) || "";
  return `${BLOCK_INFO[b.type].label}${what ? ` · ${what}` : ""}`;
};
/** Τα στοιχεία που μπαίνουν πιο συχνά σε μια σελίδα: σύρσιμο στον καμβά ή κλικ. Όλα τα υπόλοιπα έτοιμα components από το «Όλα τα έτοιμα». */
const QUICK: { t: BrandBlock["type"]; label: string }[] = [{ t: "text", label: "Κείμενο" }, { t: "banner", label: "Εικόνα" }, { t: "video", label: "Βίντεο" }, { t: "cta", label: "Κουμπί" }, { t: "gallery", label: "Εικόνες" }, { t: "products-auto", label: "Προϊόντα" }, { t: "faq", label: "Ερωτήσεις" }, { t: "steps", label: "Βήματα" }];
// ο καμβάς σχεδίασης: χέρι πάνω σε ό,τι πατιέται, πλαίσιο στο component κάτω από το ποντίκι, κίτρινο γύρω από το κείμενο που γράφεται, γραμμή εκεί που θα πέσει ό,τι σύρεται
const CANVAS_CSS = `[data-pick]{cursor:pointer}[data-empty]>:last-child{display:flex}[data-pick^="blk:"]:hover{outline:2px solid rgba(29,66,138,.55);outline-offset:-2px}[contenteditable]{outline:3px solid #f5b400!important;outline-offset:3px;border-radius:4px;cursor:text}.eu-drop{height:6px;border-radius:3px;background:#1d428a;margin:3px 0}`;
const iconBtn = "size-11 md:size-9 shrink-0 grid place-items-center rounded-full hover:bg-eu-surface disabled:opacity-30";
const MAX_REGIONS = 30;

export type DesignerDoc = { blocks: BrandBlock[]; /** null = πληροφοριακή σελίδα με σταθερές ζώνες */ regions: Region[] | null };
/** Σταθερό κομμάτι του είδους της σελίδας (π.χ. το hero μιας μάρκας): οι ρυθμίσεις του ανοίγουν δεξιά όταν πατηθεί. */
export type FixedPart = { label: string; help: string; panel: ReactNode };

/**
 * Ο ΕΝΑΣ τρόπος δουλειάς για κάθε σελίδα με περιοχές (δικές σου σελίδες, μάρκες, Wellness): αριστερά τα στοιχεία και οι
 * περιοχές της σελίδας, στη μέση ο καμβάς (η ίδια η σελίδα: γράφεις πάνω της, σέρνεις components και περιοχές, αλλάζεις
 * στήλες), δεξιά οι ρυθμίσεις του επιλεγμένου. Το περιεχόμενο (components + περιοχές) το κρατά όποιος τον χρησιμοποιεί,
 * μαζί με αποθήκευση, αναίρεση και δημοσίευση· εδώ είναι μόνο το ΠΩΣ δουλεύεις. Πληροφοριακή σελίδα (χωρίς περιοχές,
 * `page`): χάρτης ζωνών αριστερά, προεπισκόπηση δεξιά.
 */
export function Designer({ page, src, blocks, regions, change, doc, saved, saving, sel, onSel, fixed = {}, pagePanel = null, allowed, brand, info, onInfo, errorsOf, notesOf, emptyOf, tall = false }: {
  page?: InfoPage; /** η διεύθυνση του καμβά / της προεπισκόπησης */ src: string;
  blocks: BrandBlock[]; regions: Region[] | null;
  /** κάθε αλλαγή περνά από εδώ· quick = αποθήκευση αμέσως (αλλαγή δομής, για να φανεί στον καμβά)· tag = συνεχόμενες αλλαγές στο ίδιο σημείο */
  change: (fn: (d: DesignerDoc) => DesignerDoc, o?: { quick?: boolean; tag?: string }) => void;
  /** στιγμιότυπο όλου του εγγράφου όπως είναι τώρα και όπως αποθηκεύτηκε τελευταία (από εκεί διαβάζει ο καμβάς) */ doc: string; saved: string; saving: boolean;
  /** το επιλεγμένο: «blk:<id>» ή «region:<id>» */ sel: string | null; onSel: (key: string | null) => void;
  fixed?: Record<string, FixedPart>; /** δεξιά όταν δεν έχει επιλεγεί τίποτα: ρυθμίσεις όλης της σελίδας */ pagePanel?: ReactNode;
  allowed?: BrandBlock["type"][]; brand: { brandId: string | null; brandName: string };
  info: Record<string, PickProduct>; onInfo: (list: PickProduct[]) => void;
  errorsOf: (id: string) => Issue[]; /** συστάσεις για ένα component (δεν εμποδίζουν τη δημοσίευση) */ notesOf?: (id: string) => string[]; /** γιατί ένα ενεργό component δεν βγάζει τίποτα στη σελίδα (αν το ξέρει ο host) */ emptyOf?: (id: string) => string | null;
  /** ψηλότερη σταθερή κεφαλίδα από πάνω */ tall?: boolean;
}) {
  const zones: string[] = regions ? zonesOf(regions) : page!.zones;
  const zi = (z: string) => (regions
    ? { label: zoneLabel(regions, z), head: zoneHead(regions, z), help: "Τα components αυτής της στήλης, από πάνω προς τα κάτω. Σε κινητό οι στήλες μπαίνουν η μία κάτω από την άλλη." }
    : { ...zoneInfo(page!, z as InfoZone), head: zoneInfo(page!, z as InfoZone).label });
  const [adding, setAdding] = useState<string | null>(null);
  // τονισμός ζώνης στην προεπισκόπηση: προσωρινός (ποντίκι/εστίαση) ή μόνιμος (πάτημα στον τίτλο της ζώνης)
  const [hover, setHover] = useState<string | null>(null);
  const [pinned, setPinned] = useState<string | null>(null);
  const [drag, setDrag] = useState<{ id: string; zone: string; over: number } | null>(null);
  const [focusText, setFocusText] = useState<{ text: string; n: number } | null>(null);
  const [device, setDevice] = useState<LookDevice>("desktop");
  const [pv, setPv] = useState(0);
  const inspector = useRef<HTMLDivElement>(null);

  // Ο καμβάς ξαναφορτώνει μόνο όταν δείχνει κάτι παλιό: ό,τι γράφτηκε πάνω του φαίνεται ήδη εκεί, και όσο ο χρήστης γράφει δεν τον διακόπτουμε.
  const live = useRef({ blocks, doc, saved });
  const shown = useRef(saved);
  const follow = useRef(false); // η επόμενη αλλαγή του εγγράφου έγινε ΠΑΝΩ στον καμβά, άρα ο καμβάς τη δείχνει ήδη
  const typingEl = useRef<HTMLElement | null>(null); // το κείμενο του καμβά που γράφεται τώρα — μετρά μόνο όσο έχει πράγματι τον δρομέα
  const dragging = useRef<{ add: BrandBlock["type"] } | { move: string } | { region: string } | null>(null);
  const sync = useCallback((s: string) => {
    const n = typingEl.current;
    if ((n?.isConnected && n.ownerDocument.activeElement === n) || s === shown.current) return;
    shown.current = s; setPv((v) => v + 1);
  }, []);
  useEffect(() => {
    if (doc !== live.current.doc) { if (follow.current) shown.current = doc; follow.current = false; }
    live.current = { blocks, doc, saved };
  });
  useEffect(() => { sync(saved); }, [saved, sync]);

  const selB = sel?.startsWith("blk:") ? blocks.find((b) => b.id === sel.slice(4)) ?? null : null;
  const selR = sel?.startsWith("region:") ? regions?.find((r) => r.id === sel.slice(7)) ?? null : null;
  const pickBlock = (id: string) => { onSel(`blk:${id}`); setFocusText(null); };
  const inZone = (z: string) => blocks.filter((b) => zoneOf(b) === z);
  const setBlocks = (fn: (bl: BrandBlock[]) => BrandBlock[], o?: { quick?: boolean; tag?: string }) => change((d) => ({ ...d, blocks: fn(d.blocks) }), o);
  const setBlock = (nb: BrandBlock) => setBlocks((bl) => bl.map((y) => (y.id === nb.id ? nb : y)), { tag: `b:${nb.id}` });
  /** Μετακίνηση στη ζώνη `zone`, πριν από το component που είναι τώρα στη θέση `idx` της (ή στο τέλος της). */
  const moveTo = (id: string, zone: string, idx: number) => setBlocks((bl) => {
    const b = bl.find((x) => x.id === id);
    const target = bl.filter((x) => zoneOf(x) === zone)[idx];
    if (!b || target?.id === id) return bl;
    const rest = bl.filter((x) => x.id !== id);
    const at = target ? rest.findIndex((x) => x.id === target.id) : rest.length;
    return [...rest.slice(0, at), { ...b, zone }, ...rest.slice(at)];
  }, { quick: true });
  const addBlock = (t: BrandBlock["type"], zone: string | null) => {
    // σελίδα που έχει μόνο σταθερά κομμάτια: το στοιχείο φέρνει μαζί του τη δική του περιοχή, κάτω από το επιλεγμένο κομμάτι (αλλιώς στο τέλος)
    const fresh = !zone && !zones.length && regions && regions.length < MAX_REGIONS ? newRegion("Περιοχή 1") : null;
    const z = fresh ? zoneKey(fresh.id, 0) : zone ?? zones[0];
    if (!z) return;
    const nb = { ...newBlock(t, brand.brandName), zone: z };
    if (fresh) change((d) => { if (!d.regions) return d; const i = selR ? d.regions.findIndex((x) => x.id === selR.id) + 1 : d.regions.length; return { regions: [...d.regions.slice(0, i), fresh, ...d.regions.slice(i)], blocks: [...d.blocks, nb] }; }, { quick: true });
    else setBlocks((bl) => [...bl, nb], { quick: true });
    setAdding(null); pickBlock(nb.id);
  };

  // ── περιοχές ──
  /** Κάθε αλλαγή περιοχών ξαναβάζει τα components σε στήλες που υπάρχουν. */
  const setRegions = (fn: (rs: Region[]) => Region[], o: { quick?: boolean; tag?: string } = { quick: true }) => change((d) => { if (!d.regions) return d; const next = fn(d.regions); return { regions: next, blocks: fitBlocks(next, d.blocks) }; }, o);
  const patchRegion = (id: string, p: Partial<Region>) => setRegions((rs) => rs.map((r) => (r.id === id && !r.fixed ? { ...r, ...p } : r)), "name" in p ? { tag: `rn:${id}` } : { quick: true });
  const moveRegion = (from: number, to: number) => setRegions((rs) => { if (to < 0 || to >= rs.length || from === to) return rs; const l = [...rs]; const [x] = l.splice(from, 1); l.splice(to, 0, x); return l; });
  /** Νέα περιοχή μετά την `after` ("" = στην κορυφή, null = στο τέλος)· ανοίγουν οι ρυθμίσεις της για να διαλέξει στήλες. */
  const addRegion = (after: string | null) => {
    if (!regions || regions.length >= MAX_REGIONS) return;
    const r = newRegion(`Περιοχή ${regions.filter((x) => !x.fixed).length + 1}`);
    setRegions((rs) => { const i = after === null ? rs.length : rs.findIndex((x) => x.id === after) + 1; return [...rs.slice(0, i), r, ...rs.slice(i)]; });
    onSel(`region:${r.id}`);
  };
  const dupRegion = (r: Region) => {
    const c = { ...r, id: newRegion("").id, name: `${r.name} (αντίγραφο)`.slice(0, 60) };
    change((d) => {
      if (!d.regions || d.regions.length >= MAX_REGIONS) return d;
      const i = d.regions.findIndex((x) => x.id === r.id);
      const copies = d.blocks.filter((b) => regionOfZone(zoneOf(b)) === r.id).map((b) => ({ ...structuredClone(b), id: newBlock(b.type, brand.brandName).id, zone: `${c.id}${zoneOf(b).slice(zoneOf(b).lastIndexOf("-"))}` }));
      return { regions: [...d.regions.slice(0, i + 1), c, ...d.regions.slice(i + 1)], blocks: [...d.blocks, ...copies] };
    }, { quick: true });
    onSel(`region:${c.id}`);
  };
  /** Σύρσιμο περιοχής στον καμβά: μπαίνει πριν από την `before` (null = στο τέλος). */
  const placeRegion = (id: string, before: string | null) => setRegions((rs) => {
    const x = rs.find((r) => r.id === id);
    if (!x || id === before) return rs;
    const l = rs.filter((r) => r.id !== id), at = before ? l.findIndex((r) => r.id === before) : -1;
    l.splice(at < 0 ? l.length : at, 0, x);
    return l;
  });
  /** Ό,τι σύρθηκε (νέο στοιχείο από την παλέτα ή υπάρχον component) πέφτει στη στήλη `zone`, πριν από το `before` ή στο τέλος της. */
  const drop = (zone: string, before: string | null) => {
    const g = dragging.current; dragging.current = null;
    if (!g || "region" in g) return;
    const fresh = "add" in g ? { ...newBlock(g.add, brand.brandName), zone } : null;
    setBlocks((bl) => {
      const b = fresh ?? bl.find((x) => "move" in g && x.id === g.move);
      if (!b || b.id === before) return bl;
      const rest = bl.filter((x) => x.id !== b.id), at = before ? rest.findIndex((x) => x.id === before) : -1;
      return at < 0 ? [...rest, { ...b, zone }] : [...rest.slice(0, at), { ...b, zone }, ...rest.slice(at)];
    }, { quick: true });
    if (fresh) pickBlock(fresh.id);
  };
  /** Γράψιμο πάνω στον καμβά: το κείμενο μπαίνει στο πεδίο του χωρίς να ξαναφορτώσει η σελίδα. */
  const inline = (id: string, spot: TextSpot, value: string) => {
    if (live.current.doc === shown.current) follow.current = true;
    setBlocks((bl) => bl.map((b) => (b.id === id ? setText(b, spot, value) : b)), { tag: `inline:${id}` });
  };
  /** Σε κάθε φόρτωση του καμβά: γράψιμο επί τόπου και σύρσιμο, μέσα στο έγγραφο του iframe. */
  const onDoc = (d: Document) => {
    const blkOf = (t: EventTarget | null) => (t as HTMLElement | null)?.closest?.<HTMLElement>('[data-pick^="blk:"]') ?? null;
    // component που ζωγραφίστηκε αλλά δεν δείχνει τίποτα (π.χ. κείμενο που δεν γράφτηκε ακόμη): στη θέση του το πλαίσιο «δεν έχει ακόμη περιεχόμενο»
    d.querySelectorAll<HTMLElement>('[data-pick^="blk:"]').forEach((box) => {
      const el = box.children.length > 2 ? (box.children[1] as HTMLElement) : null;
      // «δείχνει κάτι» = κείμενο, εικόνα/βίντεο με πηγή, ή φόντο-εικόνα (banner χωρίς κείμενο)· το κενό βίντεο ή το άγραφο κείμενο πιάνει χώρο χωρίς να φαίνεται
      const shows = !el || !!el.innerText.trim() || !!el.querySelector('img[src],img[srcset],source[src],source[srcset],video[src],video[poster]:not([poster=""]),iframe[src],canvas,svg')
        || [el, ...el.querySelectorAll<HTMLElement>("*")].some((n) => d.defaultView!.getComputedStyle(n).backgroundImage !== "none");
      if (el && !shows) { el.hidden = true; box.setAttribute("data-empty", ""); }
    });
    d.addEventListener("mousedown", (e) => {
      const t = e.target as HTMLElement, box = blkOf(t);
      const grip = t.closest?.("[data-rdrag]");
      if (grip) { const sec = grip.closest<HTMLElement>('[data-pick^="region:"]'); if (sec) sec.draggable = true; return; }
      if (!box || t.closest("[contenteditable]")) return;
      if (t.closest("[data-drag]")) { box.draggable = true; return; }
      const id = box.dataset.pick!.slice(4), b = live.current.blocks.find((x) => x.id === id);
      // από το στοιχείο που πατήθηκε προς τα έξω: το πρώτο που το κείμενό του είναι ολόκληρο ένα πεδίο του component
      for (let el: HTMLElement | null = t; b && el && el !== box; el = el.parentElement) {
        const text = el.textContent ?? "", spot = text.length < 4000 ? findText(b, text) : null;
        if (!spot) continue;
        const node = el, stop = new AbortController(), o = { signal: stop.signal };
        node.contentEditable = "plaintext-only"; node.spellcheck = false; typingEl.current = node;
        node.addEventListener("input", () => inline(id, spot, node.textContent ?? ""), o);
        // Enter = τέλος· μέσα σε παράγραφο, Shift+Enter αλλάζει γραμμή
        node.addEventListener("keydown", (k) => { if (k.key === "Escape" || (k.key === "Enter" && !(k.shiftKey && spot.part != null))) { k.preventDefault(); node.blur(); } }, o);
        node.addEventListener("blur", () => { stop.abort(); node.removeAttribute("contenteditable"); typingEl.current = null; if (live.current.doc === live.current.saved) sync(live.current.saved); }, o);
        break;
      }
    }, true);
    const line = d.createElement("div"); line.className = "eu-drop";
    const secs = () => [...d.querySelectorAll<HTMLElement>('[data-pick^="region:"]')];
    /** Η περιοχή ΠΡΙΝ από την οποία πέφτει ό,τι σέρνεται (null = μετά την τελευταία), από το ύψος του ποντικιού. */
    const beforeRegion = (e: DragEvent) => secs().find((x) => { const r = x.getBoundingClientRect(); return e.clientY < r.top + r.height / 2; }) ?? null;
    const isRegion = () => !!dragging.current && "region" in dragging.current;
    const where = (e: DragEvent) => {
      const zone = (e.target as HTMLElement | null)?.closest?.<HTMLElement>('[data-pick^="zone:"]');
      if (!zone || !dragging.current) return null;
      const before = [...zone.querySelectorAll<HTMLElement>('[data-pick^="blk:"]')].find((x) => { const r = x.getBoundingClientRect(); return e.clientY < r.top + r.height / 2; }) ?? null;
      return { zone, before };
    };
    d.addEventListener("dragstart", (e) => {
      const sec = e.target as HTMLElement;
      if (sec.matches?.('[data-pick^="region:"]')) { dragging.current = { region: sec.dataset.pick!.slice(7) }; e.dataTransfer?.setData("text/plain", ""); return; }
      const box = blkOf(e.target); if (!box) return; dragging.current = { move: box.dataset.pick!.slice(4) }; e.dataTransfer?.setData("text/plain", ""); });
    d.addEventListener("dragover", (e) => {
      if (isRegion()) { e.preventDefault(); const b = beforeRegion(e); if (b) b.before(line); else secs().at(-1)?.after(line); return; }
      const w = where(e); if (!w) { line.remove(); return; } e.preventDefault(); if (w.before) w.before.before(line); else w.zone.querySelector("[data-brand-mode]")?.append(line); });
    d.addEventListener("drop", (e) => {
      const g = dragging.current;
      if (g && "region" in g) { e.preventDefault(); line.remove(); dragging.current = null; placeRegion(g.region, beforeRegion(e)?.dataset.pick!.slice(7) ?? null); return; }
      const w = where(e); line.remove(); if (!w) return; e.preventDefault(); drop(w.zone.dataset.pick!.slice(5), w.before?.dataset.pick!.slice(4) ?? null); });
    d.addEventListener("dragend", () => { line.remove(); dragging.current = null; d.querySelectorAll<HTMLElement>('[draggable="true"]').forEach((x) => { x.draggable = false; }); });
  };

  useFocusText(inspector, focusText, sel ?? "");
  const pin = (z: string) => setPinned(pinned === z ? null : z);
  /** Κλικ μέσα στον καμβά / την προεπισκόπηση. */
  const onPick = (key: string, text: string | null) => {
    if (regions) {
      // καμβάς σχεδίασης: «είδος:id» — component, στήλη, περιοχή, «+» στήλης, «νέα περιοχή εδώ», στήλες της περιοχής
      const kind = key.slice(0, key.indexOf(":")), id = key.slice(key.indexOf(":") + 1);
      if (kind === "add") return setAdding(id);
      if (kind === "newregion") return addRegion(id);
      if (kind === "lay") { const rid = id.slice(0, id.indexOf(":")); patchRegion(rid, { layout: id.slice(id.indexOf(":") + 1) as RegionLayout }); onSel(`region:${rid}`); return; }
      if (kind !== "blk") { onSel(`region:${kind === "zone" ? regionOfZone(id) : id}`); return; }
      const b = blocks.find((x) => x.id === id);
      // κείμενο που γράφεται πάνω στη σελίδα μένει εκεί· ό,τι άλλο (εικόνα, λίστα) ανοίγει το πεδίο του δεξιά
      onSel(`blk:${id}`); setFocusText(text && b && !findText(b, text) ? { text, n: Date.now() } : null);
      return;
    }
    const here = inZone(key);
    if (!here.length) { setAdding(key); return; }
    const hit = (text && here.find((b) => JSON.stringify(b).includes(text))) || here[0];
    onSel(`blk:${hit.id}`); setFocusText(text ? { text, n: Date.now() } : null);
  };
  const selVis = selB ? visSummary(selB as Vis) : null;
  const selEmpty = selB && selVis?.live ? emptyOf?.(selB.id) ?? null : null;
  const notice = selB && selVis && !selVis.live ? `«${blockName(selB)}» δεν φαίνεται τώρα: ${selVis.text}.` : selB && selEmpty ? `«${blockName(selB)}» δεν φαίνεται τώρα: ${selEmpty}` : null;

  const locked = (text: string, cls = "") => <div className={`flex items-start gap-1.5 rounded-lg bg-eu-surface text-eu-muted text-[length:var(--fs-13)] px-2.5 py-2 ${cls}`}><Lock className="size-3.5 mt-0.5 shrink-0" aria-hidden />{text}</div>;

  /** Μια ζώνη του χάρτη. compact = στενή στήλη (δίπλα-δίπλα με το κείμενο): γραμμές χωρίς λαβή και μάτι. */
  const zone = (z: string, compact = false) => {
    if (!zones.includes(z)) return null;
    const here = inZone(z);
    const lit = (hover ?? pinned) === z || (drag?.zone === z);
    return (
      <section key={z} id={`zone-${z}`} aria-label={`Ζώνη «${zi(z).label}»`} onMouseEnter={() => setHover(z)} onMouseLeave={() => setHover(null)}
        onDragOver={(e) => { if (!drag) return; e.preventDefault(); if (drag.zone !== z) setDrag({ ...drag, zone: z, over: here.length }); }}
        onDrop={(e) => { e.preventDefault(); if (drag) moveTo(drag.id, drag.zone, drag.over); setDrag(null); }}
        className={`grid gap-1.5 content-start rounded-xl border p-2 min-w-0 transition-colors ${lit ? "border-eu-yellow bg-eu-yellow/10" : "border-eu-line bg-white"}`}>
        <button type="button" onClick={() => pin(z)} onFocus={() => setHover(z)} onBlur={() => setHover(null)} aria-pressed={pinned === z} title={`${zi(z).help} Πάτα για να μείνει τονισμένη στην προεπισκόπηση.`}
          className="flex items-baseline justify-between gap-2 text-left min-h-11 md:min-h-7 px-1 rounded-lg hover:text-eu-blue">
          <span className="font-heading font-bold text-eu-ink text-[length:var(--fs-14)] leading-tight">{zi(z).head}</span>
          <span className="text-eu-muted text-[length:var(--fs-12)] tabular-nums shrink-0">{here.length || "κενή"}</span>
        </button>
        {here.length > 0 && (
          <ol className="m-0 p-0 list-none grid gap-1.5">
            {here.map((b, k) => {
              const v = visSummary(b as Vis);
              const bad = errorsOf(b.id).length > 0;
              const empty = v.live ? emptyOf?.(b.id) : null;
              const meta = bad ? "Θέλει διόρθωση" : empty ? "Κενό, δεν φαίνεται" : v.live && v.plain ? "Φαίνεται" : v.text;
              const ok = v.live && !empty;
              return (
                <li key={b.id} id={`blk-${b.id}`} className="relative"
                  onDragOver={(e) => { if (!drag) return; e.preventDefault(); e.stopPropagation(); const r = e.currentTarget.getBoundingClientRect(); const over = e.clientY < r.top + r.height / 2 ? k : k + 1; if (drag.zone !== z || drag.over !== over) setDrag({ ...drag, zone: z, over }); }}>
                  {drag?.zone === z && drag.over === k && <span aria-hidden className="absolute -top-1 inset-x-0 h-1 rounded-full bg-eu-blue" />}
                  <div className={`flex items-center rounded-xl border bg-white ${selB?.id === b.id ? "border-eu-navy ring-2 ring-eu-navy/30" : bad ? "border-eu-red/60" : "border-eu-line"} ${drag?.id === b.id ? "opacity-40" : ""}`}>
                    {!compact && <span draggable onDragStart={(e) => { e.dataTransfer.effectAllowed = "move"; setDrag({ id: b.id, zone: z, over: k }); }} onDragEnd={() => setDrag(null)} title="Σύρε για αλλαγή σειράς ή ζώνης" aria-hidden className="hidden md:grid place-items-center w-6 self-stretch cursor-grab text-eu-muted hover:text-eu-ink"><GripVertical className="size-4" /></span>}
                    <button type="button" onClick={() => pickBlock(b.id)}
                      onKeyDown={(e) => { if (!e.altKey) return; if (e.key === "ArrowUp" && k > 0) { e.preventDefault(); moveTo(b.id, z, k - 1); } if (e.key === "ArrowDown" && k < here.length - 1) { e.preventDefault(); moveTo(b.id, z, k + 2); } }}
                      aria-label={`${blockName(b)} — ${meta}. Άνοιγμα ρυθμίσεων. Alt + βέλη για αλλαγή σειράς.`}
                      className="flex-1 min-w-0 flex items-center gap-2 text-left px-1.5 py-1.5 min-h-12 rounded-xl hover:bg-eu-surface/70 focus-visible:outline-2 focus-visible:outline-eu-blue">
                      {b.type === "banner" && b.image
                        ? <img src={b.image} alt="" loading="lazy" className={`shrink-0 rounded-md object-cover bg-eu-surface ${compact ? "size-8" : "w-12 h-9"} ${ok ? "" : "opacity-50"}`} />
                        : <span className={`shrink-0 grid place-items-center rounded-md bg-eu-chip text-eu-blue ${compact ? "size-8" : "w-12 h-9"} ${ok ? "" : "opacity-50"}`}>{ico(BLOCK_ICON[b.type] ?? Package, "size-[18px]")}</span>}
                      <span className="grid min-w-0">
                        <span className={`font-bold leading-snug line-clamp-2 text-[length:var(--fs-14)] ${v.live ? "text-eu-ink" : "text-eu-muted line-through decoration-1"}`}>{blockName(b)}</span>
                        <span className={`inline-flex items-center gap-1 text-[length:var(--fs-12)] ${bad ? "text-eu-red font-bold" : ok ? (v.soon ? "text-eu-amber font-bold" : "text-eu-green") : empty ? "text-eu-amber font-bold" : "text-eu-muted"}`}>{bad ? <CircleAlert className="size-3.5 shrink-0" aria-hidden /> : ok ? <Check className="size-3.5 shrink-0" aria-hidden /> : <EyeOff className="size-3.5 shrink-0" aria-hidden />}<span className="truncate">{meta}</span></span>
                      </span>
                      {!compact && <ChevronRight className="ml-auto size-4 shrink-0 text-eu-muted" aria-hidden />}
                    </button>
                  </div>
                  {drag?.zone === z && drag.over === k + 1 && k === here.length - 1 && <span aria-hidden className="absolute -bottom-1 inset-x-0 h-1 rounded-full bg-eu-blue" />}
                </li>
              );
            })}
          </ol>
        )}
        <button type="button" onClick={() => setAdding(z)} aria-label={`Προσθήκη στη ζώνη «${zi(z).label}»`} className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-eu-ink-3/50 text-eu-ink-2 min-h-11 md:min-h-9 font-bold text-[length:var(--fs-13)] hover:border-eu-navy hover:text-eu-navy hover:bg-eu-chip/50"><Plus className="size-4" aria-hidden />{compact ? "Προσθήκη" : "Προσθήκη εδώ"}</button>
      </section>
    );
  };

  const hasAside = zones.includes("aside");
  const quickZone = selB ? zoneOf(selB) : selR && !selR.fixed ? zoneKey(selR.id, 0) : zones[zones.length - 1];
  const quick = QUICK.filter((q) => !allowed || allowed.includes(q.t));
  const map = regions ? (
    <div className="grid gap-3 min-w-0">
      <div data-help="pages.palette" className="grid gap-1.5">
        <h3 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-14)]">Στοιχεία</h3>
        <div className="grid grid-cols-2 gap-1">
          {quick.map((q) => (
            <button key={q.t} type="button" draggable onDragStart={(e) => { e.dataTransfer.effectAllowed = "copy"; e.dataTransfer.setData("text/plain", q.t); dragging.current = { add: q.t }; }} onDragEnd={() => { dragging.current = null; }}
              onClick={() => addBlock(q.t, quickZone)} title={`${BLOCK_INFO[q.t].help} Σύρε το στη στήλη που θέλεις${quickZone ? `, ή πάτα για να μπει στο τέλος της «${zi(quickZone).label}»` : ", ή πάτα για να μπει σε νέα περιοχή"}.`}
              className="flex items-center gap-1 rounded-lg border border-eu-line bg-white px-1.5 min-h-9 cursor-grab font-bold text-eu-ink-2 text-[length:var(--fs-12)] text-left hover:border-eu-navy hover:text-eu-navy">{ico(BLOCK_ICON[q.t] ?? Package, "size-4 shrink-0 text-eu-blue")}{q.label}</button>
          ))}
        </div>
        <button type="button" onClick={() => (quickZone ? setAdding(quickZone) : addRegion(selR?.id ?? null))} title={quickZone ? undefined : "Φτιάχνει πρώτα μια νέα περιοχή· μέσα της διαλέγεις component"} className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-eu-navy text-eu-navy px-2 min-h-9 font-bold text-[length:var(--fs-13)] hover:bg-eu-chip"><LayoutGrid className="size-4" aria-hidden />Όλα τα έτοιμα components</button>
        <p className="m-0 text-eu-muted text-[length:var(--fs-12)]">Σύρε ένα στοιχείο μέσα στη στήλη που θέλεις. Τα κείμενα τα γράφεις πάνω στη σελίδα.</p>
      </div>
      <div className="grid gap-1.5">
        <h3 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-14)]">Περιοχές σελίδας</h3>
        <RegionMap regions={regions} move={moveRegion} rename={(id, name) => patchRegion(id, { name })} add={() => addRegion(selR ? selR.id : null)} zone={(z) => zone(z, true)} sel={selR?.id ?? null} onSelect={(id) => onSel(selR?.id === id ? null : `region:${id}`)} />
      </div>
    </div>
  ) : (
    <div data-help="zones.blocks" className="grid gap-1.5 min-w-0">
      <p className="m-0 text-eu-ink-3 text-[length:var(--fs-13)]">Η σελίδα από πάνω προς τα κάτω. Τα γκρι είναι σταθερά· στις ζώνες βάζεις banner, προσφορές, κουπόνι, καταστήματα. Τίποτα δεν φαίνεται στο site πριν τη «Δημοσίευση».</p>
      {locked("Τίτλος και εισαγωγή")}
      {zone("top")}
      <div className={`grid gap-1.5 items-start ${hasAside ? "grid-cols-[minmax(0,3fr)_minmax(0,2fr)]" : ""}`}>
        <div className="grid gap-1.5 min-w-0">{locked(page!.main ?? "Κείμενο της σελίδας", "min-h-16")}{zone("after", hasAside)}</div>
        {hasAside && <div className={`grid gap-1.5 min-w-0 ${page!.asideSide === "right" ? "" : "order-first"}`}>{page!.asideSide !== "right" && locked("Μενού")}{zone("aside", true)}</div>}
      </div>
      {zone("bottom")}
    </div>
  );

  const settings = selB && (() => {
    const z = zoneOf(selB), here = inZone(z), k = here.findIndex((b) => b.id === selB.id), errs = errorsOf(selB.id), v = visSummary(selB as Vis);
    return (
      <div ref={inspector} data-help="zones.settings" className="rounded-xl bg-white border border-eu-line min-w-0">
        <div className="flex flex-wrap items-center gap-1 p-2 border-b border-eu-line">
          <button type="button" onClick={() => onSel(null)} className="inline-flex items-center gap-1 rounded-full px-2.5 min-h-11 md:min-h-9 font-bold text-eu-blue text-[length:var(--fs-13)] hover:bg-eu-surface"><ArrowLeft className="size-4" aria-hidden /> Όλη η σελίδα</button>
          <span className="ml-auto flex items-center">
            <button type="button" disabled={k <= 0} onClick={() => moveTo(selB.id, z, k - 1)} aria-label="Πιο πάνω στη ζώνη" title="Πιο πάνω" className={iconBtn}><ArrowUp className="size-4" aria-hidden /></button>
            <button type="button" disabled={k >= here.length - 1} onClick={() => moveTo(selB.id, z, k + 2)} aria-label="Πιο κάτω στη ζώνη" title="Πιο κάτω" className={iconBtn}><ArrowDown className="size-4" aria-hidden /></button>
            <button type="button" onClick={() => { const c = { ...structuredClone(selB), id: newBlock(selB.type, brand.brandName).id }; setBlocks((bl) => { const i = bl.findIndex((y) => y.id === selB.id); return [...bl.slice(0, i + 1), c, ...bl.slice(i + 1)]; }, { quick: true }); pickBlock(c.id); }} aria-label="Αντίγραφο" title="Αντίγραφο" className={iconBtn}><Copy className="size-4" aria-hidden /></button>
            <button type="button" onClick={() => { if (!window.confirm(`Διαγραφή του «${blockName(selB)}»; (Για να μη φαίνεται χωρίς να χαθεί, πάτα «Απόκρυψη».)`)) return; setBlocks((bl) => bl.filter((y) => y.id !== selB.id), { quick: true }); onSel(null); }} aria-label="Διαγραφή" title="Διαγραφή" className={`${iconBtn} text-eu-red hover:bg-eu-red/10`}><Trash2 className="size-4" aria-hidden /></button>
          </span>
        </div>
        <div className="p-3 grid gap-4">
          <div className="grid gap-1">
            <h3 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-17)] leading-snug">{blockName(selB)}</h3>
            <p className="m-0 text-eu-ink-3 text-[length:var(--fs-13)]">{BLOCK_INFO[selB.type].help}</p>
          </div>
          {errs.length > 0 && <ul className="m-0 p-0 list-none grid gap-1 rounded-xl bg-eu-red/10 px-3 py-2">{errs.map((e, i) => <li key={i} className="flex items-start gap-2 text-eu-red font-bold text-[length:var(--fs-13)]"><CircleAlert className="size-4 mt-0.5 shrink-0" aria-hidden />{e.msg}</li>)}</ul>}
          {(notesOf?.(selB.id) ?? []).map((m, i) => <p key={i} className="m-0 flex items-start gap-2 rounded-xl bg-eu-amber/15 px-3 py-2 text-eu-ink-2 text-[length:var(--fs-13)]"><CircleAlert className="size-4 mt-0.5 shrink-0" aria-hidden />{m}</p>)}
          {selEmpty && <p role="status" className="m-0 flex items-start gap-2 rounded-xl bg-eu-amber/15 px-3 py-2 text-eu-ink-2 text-[length:var(--fs-13)]"><EyeOff className="size-4 mt-0.5 shrink-0" aria-hidden /><span><b>Δεν φαίνεται στη σελίδα τώρα.</b> {selEmpty}</span></p>}
          <button type="button" aria-pressed={selB.enabled === false} onClick={() => setBlock({ ...selB, enabled: selB.enabled === false })} className={`inline-flex items-center gap-2 rounded-xl border px-3 min-h-11 font-bold text-[length:var(--fs-14)] ${selB.enabled === false ? "border-eu-amber bg-eu-amber/10 text-eu-ink" : "border-eu-line text-eu-ink-2 hover:border-eu-navy"}`}>{selB.enabled === false ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}{selB.enabled === false ? "Κρυφό — πάτα για να εμφανιστεί" : "Φαίνεται — πάτα για απόκρυψη"}</button>
          <BlockFields b={selB} set={setBlock} ctx={{ ...brand, info, onInfo }} />
          <label className="grid gap-1 min-w-0">
            <span className="font-bold text-eu-ink text-[length:var(--fs-14)]">{regions ? "Περιοχή" : "Ζώνη"}</span>
            <select value={z} onChange={(e) => setBlocks((bl) => bl.map((y) => (y.id === selB.id ? { ...y, zone: e.target.value } : y)), { quick: true })} className="w-full rounded-xl border-2 border-eu-line px-3 min-h-12 text-[length:var(--fs-16)] bg-white">{zones.map((zz) => <option key={zz} value={zz}>{zi(zz).label}</option>)}</select>
            <span className="text-eu-muted text-[length:var(--fs-13)]">{zi(z).help}</span>
          </label>
          <details className="rounded-xl border border-eu-line" open={!v.plain}>
            <summary className="cursor-pointer list-none [&::-webkit-details-marker]:hidden flex items-center gap-2 px-3 min-h-11 font-bold text-eu-ink-2 text-[length:var(--fs-14)]"><CalendarClock className="size-4 shrink-0" aria-hidden /><span>Πότε και σε ποιες συσκευές</span><span className="ml-auto font-normal text-eu-muted text-[length:var(--fs-13)] truncate">{v.plain ? "πάντα, παντού" : v.text}</span></summary>
            <div className="px-3 pb-3"><VisibilityForm v={selB as Vis} summary={v.text} audience={false} onChange={(p) => setBlock({ ...selB, ...p } as BrandBlock)} /></div>
          </details>
        </div>
      </div>
    );
  })();

  const ri = selR && regions ? regions.indexOf(selR) : -1;
  const part = selR?.fixed ? fixed[selR.fixed] : null;
  const right = regions && (settings
    || (selR && part && (
      <div ref={inspector} data-help="pages.fixed" className="rounded-xl bg-white border border-eu-line min-w-0">
        <div className="flex items-center gap-1 p-2 border-b border-eu-line">
          <button type="button" onClick={() => onSel(null)} className="inline-flex items-center gap-1 rounded-full px-2.5 min-h-9 font-bold text-eu-blue text-[length:var(--fs-13)] hover:bg-eu-surface"><ArrowLeft className="size-4" aria-hidden /> Σελίδα</button>
          <span className="ml-auto flex items-center">
            <button type="button" disabled={ri === 0} onClick={() => moveRegion(ri, ri - 1)} aria-label="Πιο πάνω στη σελίδα" title="Πιο πάνω" className={iconBtn}><ArrowUp className="size-4" aria-hidden /></button>
            <button type="button" disabled={ri === regions.length - 1} onClick={() => moveRegion(ri, ri + 1)} aria-label="Πιο κάτω στη σελίδα" title="Πιο κάτω" className={iconBtn}><ArrowDown className="size-4" aria-hidden /></button>
          </span>
        </div>
        <div className="p-3 grid gap-4">
          <div className="grid gap-1">
            <h3 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-17)] leading-snug">{part.label}</h3>
            <p className="m-0 text-eu-ink-3 text-[length:var(--fs-13)]">{part.help}</p>
            <p className="m-0 flex items-start gap-1.5 text-eu-muted text-[length:var(--fs-12)]"><Lock className="size-3.5 mt-0.5 shrink-0" aria-hidden />Σταθερό κομμάτι της σελίδας: δεν σβήνεται, αλλά το πας πιο πάνω ή πιο κάτω όπως κάθε περιοχή.</p>
          </div>
          {part.panel}
        </div>
      </div>
    ))
    || (selR && !selR.fixed && <RegionSettings r={selR} index={ri} total={regions.length} only={regions.filter((r) => !r.fixed).length === 1} count={blocks.filter((b) => regionOfZone(zoneOf(b)) === selR.id).length} set={(p) => patchRegion(selR.id, p)} move={(to) => moveRegion(ri, to)} duplicate={() => dupRegion(selR)} remove={() => { setRegions((rs) => rs.filter((x) => x.id !== selR.id)); onSel(null); }} onClose={() => onSel(null)} />)
    || pagePanel);
  const top = tall ? "@5xl:top-24 @5xl:max-h-[calc(100dvh-7rem)]" : "@5xl:top-16 @5xl:max-h-[calc(100dvh-7.5rem)]";
  // τα δύο πλαϊνά στην πυκνή κλίμακα της διαχείρισης (.eu-dense), σε δικό τους div: αλλιώς θα μίκραινε και το κολλημένο ύψος της στήλης
  const side = `min-w-0 @5xl:sticky ${top} @5xl:overflow-y-auto @5xl:pr-1`;

  return (
    <LookDeviceContext value={[device, setDevice]}><PickerBrand.Provider value={brand}>
      {regions ? (
        /* στοιχεία και δομή αριστερά, ο καμβάς στη μέση, ρυθμίσεις του επιλεγμένου δεξιά */
        <div className="grid grid-cols-1 @5xl:grid-cols-[15rem_minmax(0,1fr)_18rem] gap-3 items-start">
          <div className={side}><div className="eu-dense">{map}</div></div>
          <div data-help="zones.preview" className={`min-w-0 @5xl:sticky ${tall ? "@5xl:top-24" : "@5xl:top-16"}`}>
            <LivePreview src={src} attr="data-pick" v={pv} device={device} setDevice={setDevice} saving={saving} focus={selB ? `blk:${selB.id}` : selR ? `region:${selR.id}` : null} notice={notice} onPick={onPick} peek={!selB && !selR && (hover ?? pinned) ? `zone:${hover ?? pinned}` : null}
              canvas={{ css: CANVAS_CSS, hint: "πάτα σε κείμενο και γράψε · σύρε component ή ολόκληρη περιοχή από την ετικέτα της · άλλαξε στήλες από την ετικέτα", onDoc }} />
          </div>
          <div className={side}><div className="eu-dense">{right}</div></div>
        </div>
      ) : (
        /* χάρτης ή ρυθμίσεις αριστερά, προεπισκόπηση δεξιά */
        <div className="grid grid-cols-1 @4xl:grid-cols-[minmax(21rem,27rem)_minmax(0,1fr)] gap-3 items-start">
          {/* φαρδιά οθόνη: η στήλη μένει στη θέση της και κυλά μόνη της (όπως στις Ζώνες αρχικής) — η σελίδα δεν κυλά */}
          <div className="min-w-0 @4xl:sticky @4xl:top-16 @4xl:max-h-[calc(100dvh-7.5rem)] @4xl:overflow-y-auto @4xl:pr-1"><div className="eu-dense">{settings || map}</div></div>
          <div data-help="zones.preview" className="min-w-0 @4xl:sticky @4xl:top-16">
            <LivePreview src={src} attr="data-zone" v={pv} device={device} setDevice={setDevice} saving={saving} focus={selB ? zoneOf(selB) : null} notice={notice} onPick={onPick} peek={selB ? null : hover ?? pinned} />
          </div>
        </div>
      )}
      {adding && <AddDialog after={adding} top={null} allowed={allowed} positions={zones.map((z) => ({ key: z, label: `${regions ? "" : "Ζώνη: "}${zi(z).label}` }))} onAdd={addBlock} onClose={() => setAdding(null)} />}
    </PickerBrand.Provider></LookDeviceContext>
  );
}
