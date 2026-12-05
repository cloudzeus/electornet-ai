"use client";

import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useTransition } from "react";
import {
  ArrowDown, ArrowLeft, ArrowUp, ChevronsDown, ChevronsUp, Circle, Copy, Eye, Image as ImageIcon, Layers, Loader2, Lock, LockOpen,
  Plus, Redo2, Search, Slash, Square, Trash2, Type, Undo2, Upload, X, ZoomIn, ZoomOut,
} from "lucide-react";
import { CATALOG_SIZES, PRODUCT_BITS, PRODUCT_BITS_DEFAULT, pageLabel, newPage, uid, type CatEl, type CatPage, type CatZone, type CatalogDoc, type ZoneItem } from "@/lib/katalogos/model";
import { CatalogPageView, type CatProduct } from "@/lib/katalogos/render";
import { Flipbook } from "@/components/katalogos/Flipbook";
import { issueProductsAction, issueProductsFromFileAction, publishIssueAction, saveIssueAction, unpublishIssueAction } from "@/app/admin/(shell)/katalogoi/actions";
import { MediaPickerDialog } from "@/components/admin/media/MediaPicker";
import { ProductPickerDialog } from "@/components/admin/cms/brand/ProductPicker";
import { DateTime } from "@/components/admin/cms/brand/fields";

/*
 * Ο οπτικός editor σελίδας καταλόγου: αριστερά προσθήκη στοιχείων, στο κέντρο η σελίδα (ο ίδιος renderer με το
 * δημόσιο flipbook και το PDF), δεξιά οι ιδιότητες του επιλεγμένου, κάτω οι σελίδες. Σύρσιμο/μέγεθος/περιστροφή
 * γίνονται απευθείας στο DOM (CSSOM — το CSP δεν επιτρέπει style attributes) και γράφονται στο έγγραφο στο άφημα.
 */

type Props = { initial: CatalogDoc; products: Record<string, CatProduct>; isPublished: boolean; publishedAt: string | null; canPublish: boolean; canUpload: boolean };

const EL_LABEL: Record<CatEl["type"], string> = { image: "Εικόνα", shape: "Σχήμα", text: "Κείμενο", zone: "Ζώνη" };
const ITEM_LABEL: Record<ZoneItem["type"], string> = { heading: "Επικεφαλίδα", text: "Κείμενο", image: "Εικόνα", button: "Κουμπί / σύνδεσμος", product: "Προϊόν", divider: "Διαχωριστικό", spacer: "Κενό" };
const SNAP = 7;

const clone = (d: CatalogDoc): CatalogDoc => JSON.parse(JSON.stringify(d));

/* ---------- μικρά πεδία ---------- */
function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="grid gap-1 min-w-0"><span className="font-bold text-eu-ink-3 text-[length:var(--fs-13)]">{label}</span>{children}</label>;
}
function Num({ label, value, onChange, min = -9999, max = 9999, step = 1 }: { label: string; value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number }) {
  return (
    <Row label={label}>
      <input type="number" value={Math.round(value * 100) / 100} min={min} max={max} step={step} onChange={(e) => { const n = Number(e.target.value); if (Number.isFinite(n)) onChange(Math.min(max, Math.max(min, n))); }} className="w-full rounded-lg border-2 border-eu-line px-2 min-h-10 text-[length:var(--fs-14)] bg-white" />
    </Row>
  );
}
function Color({ label, value, onChange, allowNone, fallback = "#ffffff", alpha }: { label: string; value: string | undefined; onChange: (v: string | undefined) => void; allowNone?: boolean; fallback?: string; /** φόντο: δείξε και ρύθμιση διαφάνειας (alpha στο hex, #rrggbbaa) */ alpha?: boolean }) {
  const base = (value ?? fallback).slice(0, 7); // το <input type="color"> δέχεται μόνο 6ψήφιο hex
  const pct = value && value.length === 9 ? Math.round((parseInt(value.slice(7, 9), 16) / 255) * 100) : 100;
  const withAlpha = (hex6: string, p: number) => (p >= 100 ? hex6 : `${hex6}${Math.round((p / 100) * 255).toString(16).padStart(2, "0")}`);
  return (
    <Row label={label}>
      <span className="grid gap-1.5">
        <span className="flex items-center gap-2">
          <input type="color" value={base} onChange={(e) => onChange(withAlpha(e.target.value, pct))} aria-label={label} className="size-10 rounded-lg border-2 border-eu-line bg-white p-0.5" />
          <input value={value ?? ""} placeholder={allowNone ? "διαφανές" : fallback} onChange={(e) => { const v = e.target.value.trim(); onChange(/^#[0-9a-fA-F]{3,8}$/.test(v) ? v : v === "" ? undefined : value); }} className="w-24 rounded-lg border-2 border-eu-line px-2 min-h-10 text-[length:var(--fs-13)] font-mono bg-white" />
          {allowNone && value && <button type="button" onClick={() => onChange(undefined)} aria-label="Χωρίς χρώμα" className="size-9 grid place-items-center rounded-full hover:bg-eu-surface"><X className="size-4" aria-hidden /></button>}
        </span>
        {alpha && (value || !allowNone) && (
          <span className="flex items-center gap-2">
            <input type="range" min={0} max={100} step={5} value={pct} onChange={(e) => onChange(withAlpha(base, Number(e.target.value)))} aria-label={`${label}: διαφάνεια`} className="flex-1 accent-eu-navy" />
            <span className="w-10 text-right text-[length:var(--fs-12)] font-bold text-eu-muted tabular-nums">{pct}%</span>
          </span>
        )}
      </span>
    </Row>
  );
}
function Seg<T extends string>({ label, value, options, onChange }: { label?: string; value: T; options: { v: T; t: string }[]; onChange: (v: T) => void }) {
  const inner = (
    <span className="flex rounded-lg border-2 border-eu-line overflow-hidden bg-white">
      {options.map((o) => <button key={o.v} type="button" aria-pressed={value === o.v} onClick={() => onChange(o.v)} className={`flex-1 px-2 min-h-9 font-bold text-[length:var(--fs-13)] ${value === o.v ? "bg-eu-chip text-eu-blue" : "text-eu-muted hover:text-eu-ink"}`}>{o.t}</button>)}
    </span>
  );
  return label ? <Row label={label}>{inner}</Row> : inner;
}
function ImgField({ label, value, canUpload, onChange }: { label: string; value: string | null | undefined; canUpload: boolean; onChange: (url: string | null) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <Row label={label}>
      <span className="flex items-center gap-2">
        {/* eslint-disable-next-line @next/next/no-img-element -- μικρογραφία */}
        {value ? <img src={value} alt="" className="size-11 rounded-lg border border-eu-line object-cover bg-white" /> : null}
        <button type="button" onClick={() => setOpen(true)} className="inline-flex items-center gap-1.5 rounded-full border-2 border-eu-line px-3 min-h-10 font-bold text-[length:var(--fs-13)] hover:border-eu-navy"><ImageIcon className="size-4" aria-hidden /> {value ? "Αλλαγή" : "Από βιβλιοθήκη"}</button>
        {value && <button type="button" onClick={() => onChange(null)} aria-label="Αφαίρεση εικόνας" className="size-9 grid place-items-center rounded-full text-eu-muted hover:bg-eu-red/10 hover:text-eu-red"><X className="size-4" aria-hidden /></button>}
      </span>
      {open && <MediaPickerDialog accept={["image"]} multiple={false} canWrite={canUpload} onSelect={(a) => { if (a[0]?.url) onChange(a[0].url); setOpen(false); }} onClose={() => setOpen(false)} />}
    </Row>
  );
}

/* ================================================================== */

export function CatalogEditor({ initial, products, isPublished, publishedAt, canPublish, canUpload }: Props) {
  const [doc, setDoc] = useState(initial);
  const [pageIdx, setPageIdx] = useState(0);
  const [sel, setSel] = useState<string | null>(null);
  const [info, setInfo] = useState(products);
  const [zoomPct, setZoomPct] = useState<number | null>(null); // null = χωράει στο πλαίσιο
  const [msg, setMsg] = useState<string | null>(null);
  const [preview, setPreview] = useState(false);
  const [publishing, startPublish] = useTransition();

  const past = useRef<CatalogDoc[]>([]);
  const future = useRef<CatalogDoc[]>([]);
  const apply = useCallback((fn: (d: CatalogDoc) => CatalogDoc) => {
    setDoc((d) => { past.current.push(d); if (past.current.length > 100) past.current.shift(); future.current = []; return fn(clone(d)); });
  }, []);
  const undo = useCallback(() => setDoc((d) => { const p = past.current.pop(); if (!p) return d; future.current.push(d); return p; }), []);
  const redo = useCallback(() => setDoc((d) => { const f = future.current.pop(); if (!f) return d; past.current.push(d); return f; }), []);

  const S = CATALOG_SIZES[doc.size];
  const page = doc.pages[Math.min(pageIdx, doc.pages.length - 1)];
  const selEl = sel ? page.els.find((e) => e.id === sel) ?? null : null;

  /* ---------- αυτόματη αποθήκευση ---------- */
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const t = setTimeout(async () => {
      setSaving(true);
      const r = await saveIssueAction(doc.key, doc).catch(() => ({ ok: false as const, message: "Σφάλμα δικτύου" }));
      setSaving(false);
      if (r.ok && r.at) setSavedAt(r.at);
      else if (!r.ok) setMsg(r.message ?? "Η αποθήκευση απέτυχε.");
    }, 900);
    return () => clearTimeout(t);
  }, [doc]);

  /* ---------- αλλαγές στοιχείων ---------- */
  const updatePage = (fn: (p: CatPage) => CatPage) => apply((d) => ({ ...d, pages: d.pages.map((p, i) => (i === pageIdx ? fn(p) : p)) }));
  const updateEl = (id: string, fn: (el: CatEl) => CatEl) => updatePage((p) => ({ ...p, els: p.els.map((el) => (el.id === id ? fn(el) : el)) }));
  const removeEl = (id: string) => { setSel(null); updatePage((p) => ({ ...p, els: p.els.filter((el) => el.id !== id) })); };
  const addEl = (el: Omit<CatEl, "id"> & Partial<Pick<CatEl, "id">>) => {
    const id = uid();
    updatePage((p) => ({ ...p, els: [...p.els, { ...el, id } as CatEl] }));
    setSel(id);
  };

  /* ---------- πληκτρολόγιο ---------- */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
      else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "y") { e.preventDefault(); redo(); }
      else if ((e.key === "Delete" || e.key === "Backspace") && sel) { e.preventDefault(); removeEl(sel); }
      else if (e.key === "Escape") setSel(null);
      else if (/^Arrow/.test(e.key) && sel) {
        e.preventDefault();
        const d = e.shiftKey ? 10 : 1;
        const dx = e.key === "ArrowLeft" ? -d : e.key === "ArrowRight" ? d : 0;
        const dy = e.key === "ArrowUp" ? -d : e.key === "ArrowDown" ? d : 0;
        updateEl(sel, (el) => ({ ...el, x: el.x + dx, y: el.y + dy }));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  const moveLayer = (id: string, where: "up" | "down" | "front" | "back") => updatePage((p) => {
    const i = p.els.findIndex((e) => e.id === id);
    if (i < 0) return p;
    const els = [...p.els];
    const [el] = els.splice(i, 1);
    const j = where === "front" ? els.length : where === "back" ? 0 : where === "up" ? Math.min(els.length, i + 1) : Math.max(0, i - 1);
    els.splice(j, 0, el);
    return { ...p, els };
  });
  const duplicateEl = (id: string) => {
    const el = page.els.find((e) => e.id === id);
    if (!el) return;
    const copy = clone({ key: "x", title: "x", size: doc.size, pages: [{ id: "x", bg: {}, els: [el] }] }).pages[0].els[0];
    const nid = uid();
    updatePage((p) => ({ ...p, els: [...p.els, { ...copy, id: nid, x: el.x + 24, y: el.y + 24, ...(copy.type === "zone" ? { items: copy.items.map((it) => ({ ...it, id: uid() })) } : {}) } as CatEl] }));
    setSel(nid);
  };

  const loadProducts = useCallback((ids: string[]) => { if (ids.length) issueProductsAction(ids).then((m) => setInfo((x) => ({ ...x, ...m }))).catch(() => null); }, []);

  /* ---------- καμβάς: κλίμακα, σύρσιμο, μέγεθος, περιστροφή ---------- */
  const deskRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const vGuide = useRef<HTMLDivElement>(null);
  const hGuide = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(0.6);
  const scale = (zoomPct ?? Math.round(fit * 100)) / 100;
  useLayoutEffect(() => {
    const el = deskRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setFit(Math.max(0.1, Math.min(1.4, Math.min((e.contentRect.width - 56) / S.w, (e.contentRect.height - 56) / S.h)))));
    ro.observe(el);
    return () => ro.disconnect();
  }, [S.w, S.h]);
  useLayoutEffect(() => {
    const st = stageRef.current, inn = innerRef.current;
    if (!st || !inn) return;
    st.style.width = `${S.w * scale}px`;
    st.style.height = `${S.h * scale}px`;
    inn.style.transform = `scale(${scale})`;
  }, [S.w, S.h, scale]);

  // Το πλαίσιο επιλογής ακολουθεί το επιλεγμένο στοιχείο (θέση σε λογικά px × κλίμακα).
  const syncOverlay = useCallback(() => {
    const ov = overlayRef.current;
    if (!ov) return;
    const el = sel ? doc.pages[pageIdx]?.els.find((e) => e.id === sel) : null;
    if (!el) { ov.style.display = "none"; return; }
    ov.style.display = "block";
    ov.style.left = `${el.x * scale}px`;
    ov.style.top = `${el.y * scale}px`;
    ov.style.width = `${el.w * scale}px`;
    ov.style.height = `${el.h * scale}px`;
    ov.style.transform = el.rot ? `rotate(${el.rot}deg)` : "";
  }, [sel, pageIdx, scale, doc]);
  useLayoutEffect(syncOverlay, [syncOverlay]);

  type Drag = { kind: "move" | "resize" | "rotate"; dir?: string; id: string; sx: number; sy: number; el: CatEl; moved: boolean };
  const drag = useRef<Drag | null>(null);

  const domEl = (id: string) => innerRef.current?.querySelector<HTMLElement>(`[data-cat-el="${CSS.escape(id)}"]`) ?? null;
  const setGuide = (v: boolean | null, h: boolean | null) => {
    if (vGuide.current && v !== null) vGuide.current.style.display = v ? "block" : "none";
    if (hGuide.current && h !== null) hGuide.current.style.display = h ? "block" : "none";
  };

  const liveBox = (b: { x: number; y: number; w: number; h: number; rot?: number }, id: string) => {
    const n = domEl(id), ov = overlayRef.current;
    for (const t of [n, ov]) {
      if (!t) continue;
      const k = t === ov ? scale : 1;
      t.style.left = `${b.x * k}px`; t.style.top = `${b.y * k}px`; t.style.width = `${b.w * k}px`; t.style.height = `${b.h * k}px`;
      t.style.transform = b.rot ? `rotate(${b.rot}deg)` : "";
    }
  };

  const onCanvasPointerDown = (e: React.PointerEvent) => {
    // Όλα τα στοιχεία κάτω από τον δείκτη (από πάνω προς τα κάτω) — ένα μεγάλο ή
    // κλειδωμένο στοιχείο (π.χ. φωτογραφία φόντου) δεν «κλέβει» τα κλικ από τα από κάτω.
    const stack: string[] = [];
    for (const n of document.elementsFromPoint(e.clientX, e.clientY)) {
      const id = (n as HTMLElement).closest?.("[data-cat-el]")?.getAttribute("data-cat-el");
      if (id && !stack.includes(id)) stack.push(id);
    }
    if (!stack.length) { setSel(null); return; }
    const pos = sel ? stack.indexOf(sel) : -1;
    const id = e.altKey && pos >= 0
      ? stack[(pos + 1) % stack.length] // Alt+κλικ: κύκλος στα στοιχεία που είναι από κάτω
      : pos >= 0
        ? sel! // κλικ πάνω στο ήδη επιλεγμένο: μένει επιλεγμένο για σύρσιμο, κι ας το σκεπάζει άλλο
        : stack.find((x) => !page.els.find((p) => p.id === x)?.locked) ?? stack[0];
    setSel(id);
    const el = page.els.find((x) => x.id === id);
    if (!el || el.locked) return;
    e.preventDefault();
    drag.current = { kind: "move", id, sx: e.clientX, sy: e.clientY, el: clone({ key: "x", title: "x", size: doc.size, pages: [{ id: "x", bg: {}, els: [el] }] }).pages[0].els[0], moved: false };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const startHandle = (kind: "resize" | "rotate", dir?: string) => (e: React.PointerEvent) => {
    if (!selEl || selEl.locked) return;
    e.preventDefault(); e.stopPropagation();
    drag.current = { kind, dir, id: selEl.id, sx: e.clientX, sy: e.clientY, el: clone({ key: "x", title: "x", size: doc.size, pages: [{ id: "x", bg: {}, els: [selEl] }] }).pages[0].els[0], moved: false };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    d.moved = true;
    const dx = (e.clientX - d.sx) / scale, dy = (e.clientY - d.sy) / scale;
    if (d.kind === "move") {
      let x = d.el.x + dx, y = d.el.y + dy;
      const snapV = Math.abs(x + d.el.w / 2 - S.w / 2) < SNAP, snapH = Math.abs(y + d.el.h / 2 - S.h / 2) < SNAP;
      if (snapV) x = S.w / 2 - d.el.w / 2;
      if (snapH) y = S.h / 2 - d.el.h / 2;
      setGuide(snapV, snapH);
      liveBox({ x, y, w: d.el.w, h: d.el.h, rot: d.el.rot }, d.id);
    } else if (d.kind === "resize") {
      let { x, y, w, h } = d.el;
      if (d.dir!.includes("e")) w = Math.max(12, d.el.w + dx);
      if (d.dir!.includes("s")) h = Math.max(12, d.el.h + dy);
      if (d.dir!.includes("w")) { w = Math.max(12, d.el.w - dx); x = d.el.x + d.el.w - w; }
      if (d.dir!.includes("n")) { h = Math.max(12, d.el.h - dy); y = d.el.y + d.el.h - h; }
      liveBox({ x, y, w, h, rot: d.el.rot }, d.id);
    } else {
      const st = stageRef.current!.getBoundingClientRect();
      const cx = st.left + (d.el.x + d.el.w / 2) * scale, cy = st.top + (d.el.y + d.el.h / 2) * scale;
      let rot = Math.round(Math.atan2(e.clientY - cy, e.clientX - cx) * (180 / Math.PI) + 90);
      if (rot > 180) rot -= 360;
      const near = [-180, -135, -90, -45, 0, 45, 90, 135, 180].find((a) => Math.abs(rot - a) <= 4);
      if (near !== undefined) rot = near;
      liveBox({ ...d.el, rot }, d.id);
    }
  };
  const onPointerUp = () => {
    const d = drag.current;
    drag.current = null;
    setGuide(false, false);
    if (!d || !d.moved) return;
    const node = domEl(d.id);
    if (!node) return;
    const x = parseFloat(node.style.left), y = parseFloat(node.style.top), w = parseFloat(node.style.width), h = parseFloat(node.style.height);
    const rot = /rotate\((-?[\d.]+)deg\)/.exec(node.style.transform)?.[1];
    updateEl(d.id, (el) => ({ ...el, x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h), ...(rot !== undefined ? { rot: Number(rot) || undefined } : {}) }));
  };

  /* ---------- σελίδες ---------- */
  const dragPage = useRef<number | null>(null);
  const movePage = (from: number, to: number) => {
    if (from === to) return;
    apply((d) => { const pages = [...d.pages]; const [p] = pages.splice(from, 1); pages.splice(to, 0, p); return { ...d, pages }; });
    setPageIdx(to);
  };
  const addPage = () => apply((d) => { const pages = [...d.pages]; pages.splice(Math.max(1, pageIdx + 1), 0, newPage()); return { ...d, pages }; });
  const dupPage = () => apply((d) => {
    const src = clone(d).pages[pageIdx];
    const copy: CatPage = { ...src, id: uid(), els: src.els.map((e) => ({ ...e, id: uid(), ...(e.type === "zone" ? { items: e.items.map((it) => ({ ...it, id: uid() })) } : {}) }) as CatEl) };
    const pages = [...d.pages];
    pages.splice(pageIdx + 1, 0, copy);
    return { ...d, pages };
  });
  const delPage = () => {
    if (doc.pages.length <= 1 || !confirm("Διαγραφή αυτής της σελίδας;")) return;
    apply((d) => ({ ...d, pages: d.pages.filter((_, i) => i !== pageIdx) }));
    setPageIdx((i) => Math.max(0, i - 1));
    setSel(null);
  };

  const publish = () => startPublish(async () => {
    setMsg("Δημοσίευση — ετοιμάζεται και το PDF, μπορεί να πάρει λίγο…");
    const r = await publishIssueAction(doc.key).catch((e) => ({ ok: false, message: e instanceof Error ? e.message : "Σφάλμα" }));
    setMsg(r.message);
  });

  const thumbScale = 64 / S.w;

  /* ================================================================ */
  return (
    <div className="grid grid-rows-[auto_minmax(0,1fr)_auto] h-[calc(100dvh-5rem)] min-h-[34rem] -m-2 rounded-2xl overflow-hidden border border-eu-line bg-eu-surface">
      {/* ----- γραμμή εργαλείων ----- */}
      <div className="flex items-center gap-2 bg-white border-b border-eu-line px-3 py-2 flex-wrap" data-help="katalogos-ergaleia">
        <Link href="/admin/katalogoi" aria-label="Πίσω στα τεύχη" className="size-10 grid place-items-center rounded-xl border border-eu-line text-eu-ink-3 hover:border-eu-navy"><ArrowLeft className="size-4" aria-hidden /></Link>
        <div className="min-w-0">
          <p className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-15)] truncate">{doc.title}</p>
          <p className="m-0 text-eu-muted text-[length:var(--fs-13)]">
            {pageLabel(pageIdx, doc.pages.length) === "Εξώφυλλο" ? "Εξώφυλλο" : pageLabel(pageIdx, doc.pages.length) === "Οπισθόφ." ? "Οπισθόφυλλο" : `Σελίδα ${pageIdx} από ${doc.pages.length - 2}`}
            {saving ? " · αποθήκευση…" : savedAt ? ` · αποθηκεύτηκε ${new Date(savedAt).toLocaleTimeString("el-GR", { hour: "2-digit", minute: "2-digit" })}` : ""}
          </p>
        </div>
        <div className="ml-auto flex items-center gap-1">
          <button type="button" onClick={undo} title="Αναίρεση (Ctrl+Z)" aria-label="Αναίρεση" className="size-10 grid place-items-center rounded-xl hover:bg-eu-surface text-eu-ink-3"><Undo2 className="size-4" aria-hidden /></button>
          <button type="button" onClick={redo} title="Επανάληψη (Ctrl+Shift+Z)" aria-label="Επανάληψη" className="size-10 grid place-items-center rounded-xl hover:bg-eu-surface text-eu-ink-3"><Redo2 className="size-4" aria-hidden /></button>
          <span className="w-px h-6 bg-eu-line mx-1" aria-hidden />
          <button type="button" onClick={() => setZoomPct((z) => Math.max(20, (z ?? Math.round(fit * 100)) - 10))} aria-label="Σμίκρυνση" className="size-10 grid place-items-center rounded-xl hover:bg-eu-surface text-eu-ink-3"><ZoomOut className="size-4" aria-hidden /></button>
          <button type="button" onClick={() => setZoomPct(null)} title="Χωράει στο πλαίσιο" className="min-w-12 px-1 min-h-10 rounded-xl hover:bg-eu-surface font-bold text-[length:var(--fs-13)] text-eu-ink-3">{Math.round(scale * 100)}%</button>
          <button type="button" onClick={() => setZoomPct((z) => Math.min(200, (z ?? Math.round(fit * 100)) + 10))} aria-label="Μεγέθυνση" className="size-10 grid place-items-center rounded-xl hover:bg-eu-surface text-eu-ink-3"><ZoomIn className="size-4" aria-hidden /></button>
        </div>
        <button type="button" onClick={() => setPreview(true)} className="inline-flex items-center gap-2 rounded-full border-2 border-eu-line px-4 min-h-11 font-bold text-[length:var(--fs-14)] hover:border-eu-navy" data-help="katalogos-proepiskopisi"><Eye className="size-4" aria-hidden /> Προεπισκόπηση</button>
        {canPublish && (
          <button type="button" disabled={publishing} onClick={publish} className="inline-flex items-center gap-2 rounded-full bg-eu-navy text-white px-5 min-h-11 font-extrabold text-[length:var(--fs-15)] hover:bg-eu-blue disabled:opacity-60" data-help="katalogos-dimosieysi">
            {publishing ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Upload className="size-4" aria-hidden />} Δημοσίευση
          </button>
        )}
      </div>

      {msg && (
        <p role="status" className="m-0 absolute left-1/2 top-16 -translate-x-1/2 z-30 flex items-center gap-3 rounded-xl bg-eu-navy text-white px-4 py-2.5 text-[length:var(--fs-14)] shadow-lg max-w-[min(42rem,90vw)]">
          <span>{msg}</span>
          <button type="button" onClick={() => setMsg(null)} aria-label="Κλείσιμο" className="shrink-0 size-7 grid place-items-center rounded-full hover:bg-white/15"><X className="size-4" aria-hidden /></button>
        </p>
      )}

      {/* ----- μέση: προσθήκη | καμβάς | ιδιότητες ----- */}
      <div className="grid grid-cols-[13.5rem_minmax(0,1fr)_19.5rem] min-h-0">
        <aside className="bg-white border-r border-eu-line overflow-y-auto p-3 grid gap-4 content-start" data-help="katalogos-prosthiki">
          <AddPanel S={S} addEl={addEl} canUpload={canUpload} />
          <p className="m-0 text-eu-muted text-[length:var(--fs-13)] border-t border-eu-line-2 pt-3">Σύρε τα στοιχεία πάνω στη σελίδα για να τα τοποθετήσεις· με τα βέλη του πληκτρολογίου μετακινείς με ακρίβεια. Alt+κλικ επιλέγει ό,τι βρίσκεται από κάτω, διπλό κλικ σε κείμενο σε πάει στη διόρθωσή του. Μια φωτογραφία που πιάνει όλη τη σελίδα καλύτερα να την κλειδώνεις (🔒) για να μην πιάνει τα κλικ. Τα προϊόντα μπαίνουν μέσα σε ζώνη, από τις ρυθμίσεις της δεξιά.</p>
        </aside>

        <div ref={deskRef} className="relative overflow-auto grid place-items-center p-7 bg-eu-desk" data-help="katalogos-kamvas">
          <div ref={stageRef} className="relative shadow-[0_28px_60px_-28px_rgba(18,42,88,.5)]">
            <div ref={innerRef} className="origin-top-left" onPointerDown={onCanvasPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp}
              onDoubleClick={() => { if (selEl?.type === "text") { const ta = document.querySelector<HTMLTextAreaElement>("[data-cat-text-input]"); ta?.focus(); ta?.select(); } }}
              onClickCapture={(e) => { const a = (e.target as HTMLElement).closest("a"); if (a) e.preventDefault(); }}>
              <CatalogPageView page={page} size={doc.size} products={info} edit />
            </div>
            {/* οδηγοί στοίχισης στο κέντρο */}
            <div ref={vGuide} className="hidden absolute inset-y-0 left-1/2 w-px bg-fuchsia-500 pointer-events-none z-20" aria-hidden />
            <div ref={hGuide} className="hidden absolute inset-x-0 top-1/2 h-px bg-fuchsia-500 pointer-events-none z-20" aria-hidden />
            {/* πλαίσιο επιλογής */}
            <div ref={overlayRef} className="hidden absolute z-10 pointer-events-none">
              <div className={`absolute inset-0 border-2 ${selEl?.locked ? "border-eu-muted border-dashed" : "border-eu-blue"}`} />
              {selEl && !selEl.locked && (
                <>
                  {["nw", "n", "ne", "e", "se", "s", "sw", "w"].map((dir) => (
                    <span key={dir} onPointerDown={startHandle("resize", dir)} onPointerMove={onPointerMove} onPointerUp={onPointerUp}
                      className={`absolute size-3 bg-white border-2 border-eu-blue rounded-[3px] pointer-events-auto ${/n/.test(dir) ? "-top-1.5" : /s/.test(dir) ? "-bottom-1.5" : "top-1/2 -translate-y-1/2"} ${/w/.test(dir) ? "-left-1.5" : /e/.test(dir) ? "-right-1.5" : "left-1/2 -translate-x-1/2"} ${dir === "n" || dir === "s" ? "cursor-ns-resize" : dir === "e" || dir === "w" ? "cursor-ew-resize" : dir === "ne" || dir === "sw" ? "cursor-nesw-resize" : "cursor-nwse-resize"}`} />
                  ))}
                  <span onPointerDown={startHandle("rotate")} onPointerMove={onPointerMove} onPointerUp={onPointerUp} title="Περιστροφή"
                    className="absolute -top-7 left-1/2 -translate-x-1/2 size-3.5 bg-white border-2 border-eu-blue rounded-full pointer-events-auto cursor-grab" />
                </>
              )}
            </div>
          </div>
        </div>

        <aside className="bg-white border-l border-eu-line overflow-y-auto" data-help="katalogos-ruthmiseis">
          {selEl ? (
            <ElInspector key={selEl.id} el={selEl} info={info} canUpload={canUpload} updateEl={updateEl} removeEl={removeEl} duplicateEl={duplicateEl} moveLayer={moveLayer} loadProducts={loadProducts} />
          ) : (
            <DocInspector doc={doc} page={page} isPublished={isPublished} publishedAt={publishedAt} canPublish={canPublish} canUpload={canUpload} apply={apply} updatePage={updatePage} onUnpublish={() => startPublish(async () => setMsg((await unpublishIssueAction(doc.key)).message))} />
          )}
        </aside>
      </div>

      {/* ----- λωρίδα σελίδων ----- */}
      <div className="flex items-end gap-2.5 bg-white border-t border-eu-line px-3 py-2 overflow-x-auto" data-help="katalogos-selides">
        {doc.pages.map((p, i) => (
          <button
            key={p.id} type="button" draggable
            onDragStart={() => { dragPage.current = i; }}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { e.preventDefault(); if (dragPage.current !== null) movePage(dragPage.current, i); dragPage.current = null; }}
            onClick={() => { setPageIdx(i); setSel(null); }}
            className="grid gap-1 justify-items-center shrink-0 cursor-grab active:cursor-grabbing"
            aria-label={`Σελίδα: ${p.name ?? pageLabel(i, doc.pages.length)}`} aria-current={i === pageIdx}
          >
            <span className={`block w-16 overflow-hidden rounded-md border-2 bg-white ${i === pageIdx ? "border-eu-blue shadow-[0_0_0_3px_rgba(29,66,138,.18)]" : "border-eu-line"}`}>
              <PageThumb page={p} size={doc.size} info={info} scale={thumbScale} />
            </span>
            <span className={`text-[length:var(--fs-12)] font-bold ${i === pageIdx ? "text-eu-blue" : "text-eu-muted"}`}>{p.name?.slice(0, 10) || pageLabel(i, doc.pages.length)}</span>
          </button>
        ))}
        <button type="button" onClick={addPage} title="Νέα σελίδα" className="shrink-0 w-16 rounded-md border-2 border-dashed border-eu-line text-eu-muted grid place-items-center text-xl font-bold hover:border-eu-navy hover:text-eu-navy" aria-label="Νέα σελίδα">
          <span className="block py-5"><Plus className="size-5" aria-hidden /></span>
        </button>
        <span className="flex-1" />
        <span className="hidden @3xl:flex items-center gap-1.5 self-center">
          <button type="button" onClick={dupPage} className="inline-flex items-center gap-1.5 rounded-lg border border-eu-line px-2.5 min-h-9 font-bold text-[length:var(--fs-13)] text-eu-ink-2 hover:border-eu-navy"><Copy className="size-3.5" aria-hidden /> Αντιγραφή σελίδας</button>
          <button type="button" onClick={delPage} disabled={doc.pages.length <= 1} className="inline-flex items-center gap-1.5 rounded-lg border border-eu-line px-2.5 min-h-9 font-bold text-[length:var(--fs-13)] text-eu-red hover:border-eu-red disabled:opacity-40"><Trash2 className="size-3.5" aria-hidden /> Διαγραφή</button>
          <span className="text-eu-muted text-[length:var(--fs-12)] ml-1">Σύρε τις μικρογραφίες για αναδιάταξη</span>
        </span>
      </div>

      {preview && <PreviewModal doc={doc} info={info} onClose={() => setPreview(false)} />}
    </div>
  );
}

/* ---------- μικρογραφία σελίδας ---------- */
function PageThumb({ page, size, info, scale }: { page: CatPage; size: CatalogDoc["size"]; info: Record<string, CatProduct>; scale: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const S = CATALOG_SIZES[size];
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.transform = `scale(${scale})`;
    el.parentElement!.style.height = `${S.h * scale}px`;
    el.parentElement!.style.width = `${S.w * scale}px`;
  }, [scale, S.h, S.w]);
  return (
    <span className="block relative overflow-hidden pointer-events-none" aria-hidden>
      <div ref={ref} className="origin-top-left"><CatalogPageView page={page} size={size} products={info} /></div>
    </span>
  );
}

/* ---------- αριστερά: προσθήκη ---------- */
function B({ onClick, icon, label }: { onClick: () => void; icon: React.ReactNode; label: string }) {
  return (
    <button type="button" onClick={onClick} className="grid justify-items-center gap-1.5 rounded-xl border border-eu-line px-1 py-2.5 font-semibold text-eu-ink-2 text-[length:var(--fs-13)] hover:border-eu-blue-light bg-white">
      <span className="text-eu-blue">{icon}</span>{label}
    </button>
  );
}

function AddPanel({ S, addEl, canUpload }: { S: { w: number; h: number }; addEl: (el: Omit<CatEl, "id">) => void; canUpload: boolean }) {
  const [media, setMedia] = useState(false);
  const cx = (w: number) => Math.round((S.w - w) / 2), cy = (h: number) => Math.round((S.h - h) / 2);
  return (
    <div className="grid gap-4">
      <section className="grid gap-2">
        <h4 className="m-0 text-[length:var(--fs-12)] font-extrabold uppercase tracking-wider text-eu-muted">Δομή</h4>
        <div className="grid grid-cols-2 gap-1.5">
          <B label="Ζώνη" icon={<Square className="size-5" aria-hidden />} onClick={() => addEl({ type: "zone", x: cx(S.w - 120), y: cy(380), w: S.w - 120, h: 380, layout: "grid", cols: 2, pad: 14, gap: 12, radius: 12, items: [] } as Omit<CatEl, "id">)} />
          <B label="Τίτλος" icon={<Type className="size-5" aria-hidden />} onClick={() => addEl({ type: "text", x: 60, y: 70, w: S.w - 220, h: 110, text: "Γράψε τον τίτλο", size: 44, weight: 800, color: "#122a58", lh: 1.08 } as Omit<CatEl, "id">)} />
          <B label="Κείμενο" icon={<Type className="size-4" aria-hidden />} onClick={() => addEl({ type: "text", x: 60, y: 200, w: 340, h: 70, text: "Γράψε το κείμενο…", size: 15, weight: 400, color: "#2b2b2b", lh: 1.45 } as Omit<CatEl, "id">)} />
          <B label="Εικόνα / SVG" icon={<ImageIcon className="size-5" aria-hidden />} onClick={() => setMedia(true)} />
        </div>
      </section>
      <section className="grid gap-2">
        <h4 className="m-0 text-[length:var(--fs-12)] font-extrabold uppercase tracking-wider text-eu-muted">Γραφικά</h4>
        <div className="grid grid-cols-2 gap-1.5">
          <B label="Ορθογώνιο" icon={<Square className="size-5" aria-hidden />} onClick={() => addEl({ type: "shape", shape: "rect", x: cx(260), y: cy(170), w: 260, h: 170, fill: "#1d428a", radius: 14 } as Omit<CatEl, "id">)} />
          <B label="Κύκλος" icon={<Circle className="size-5" aria-hidden />} onClick={() => addEl({ type: "shape", shape: "circle", x: cx(200), y: cy(200), w: 200, h: 200, fill: "#f1c400" } as Omit<CatEl, "id">)} />
          <B label="Γραμμή" icon={<Slash className="size-5" aria-hidden />} onClick={() => addEl({ type: "shape", shape: "line", x: cx(300), y: cy(4), w: 300, h: 4, fill: "#de3220" } as Omit<CatEl, "id">)} />
        </div>
      </section>
      {media && <MediaPickerDialog accept={["image"]} multiple={false} canWrite={canUpload} onSelect={(a) => { const m = a[0]; if (m?.url) { const w = Math.min(380, m.width ?? 380); const h = m.width && m.height ? Math.round((w * m.height) / m.width) : 260; addEl({ type: "image", url: m.url, alt: m.title ?? "", x: cx(w), y: cy(h), w, h, fit: "contain" } as Omit<CatEl, "id">); } setMedia(false); }} onClose={() => setMedia(false)} />}
    </div>
  );
}

/* ---------- δεξιά: τεύχος & σελίδα ---------- */
function DocInspector({ doc, page, isPublished, publishedAt, canPublish, canUpload, apply, updatePage, onUnpublish }: {
  doc: CatalogDoc; page: CatPage; isPublished: boolean; publishedAt: string | null; canPublish: boolean; canUpload: boolean;
  apply: (fn: (d: CatalogDoc) => CatalogDoc) => void; updatePage: (fn: (p: CatPage) => CatPage) => void; onUnpublish: () => void;
}) {
  const set = (patch: Partial<CatalogDoc>) => apply((d) => ({ ...d, ...patch }));
  return (
    <div className="grid gap-0 content-start">
      <header className="p-3.5 border-b border-eu-line-2">
        <h3 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-16)]">Τεύχος & σελίδα</h3>
        <p className="m-0 text-eu-muted text-[length:var(--fs-13)]">{isPublished ? `Δημοσιευμένο${publishedAt ? ` · ${new Date(publishedAt).toLocaleDateString("el-GR", { day: "numeric", month: "short" })}` : ""} — οι αλλαγές φαίνονται με νέα δημοσίευση.` : "Πρόχειρο — δεν φαίνεται στο site."}</p>
      </header>
      <section className="grid gap-3 p-3.5 border-b border-eu-line-2">
        <Row label="Τίτλος τεύχους"><input value={doc.title} onChange={(e) => set({ title: e.target.value })} className="w-full rounded-lg border-2 border-eu-line px-2 min-h-10 text-[length:var(--fs-14)] bg-white" /></Row>
        <Row label="Περιγραφή (για τη σελίδα /katalogos)"><textarea value={doc.description ?? ""} rows={2} onChange={(e) => set({ description: e.target.value })} className="w-full rounded-lg border-2 border-eu-line px-2 py-1.5 text-[length:var(--fs-14)] bg-white" /></Row>
        <Row label="Μέγεθος σελίδων">
          <select value={doc.size} onChange={(e) => set({ size: e.target.value as CatalogDoc["size"] })} className="w-full rounded-lg border-2 border-eu-line px-2 min-h-10 text-[length:var(--fs-14)] bg-white">
            {Object.entries(CATALOG_SIZES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </select>
        </Row>
        {/* στοιβαγμένα: στο στενό πλαϊνό τα datetime κόβονταν όταν ήταν δύο σε μία γραμμή */}
        <DateTime label="Ισχύει από" value={doc.validFrom ?? undefined} onChange={(v) => set({ validFrom: v ?? null })} />
        <DateTime label="Ισχύει έως" value={doc.validTo ?? undefined} onChange={(v) => set({ validTo: v ?? null })} help="Μετά τη λήξη κατεβαίνει από το site μόνος του." />
        {isPublished && canPublish && <button type="button" onClick={() => { if (confirm("Να αποσυρθεί από το site; Το πρόχειρο μένει.")) onUnpublish(); }} className="justify-self-start rounded-full border-2 border-eu-line px-3 min-h-10 font-bold text-[length:var(--fs-13)] text-eu-ink-2 hover:border-eu-red hover:text-eu-red">Απόσυρση από το site</button>}
      </section>
      <section className="grid gap-3 p-3.5" data-help="katalogos-fonto">
        <h4 className="m-0 text-[length:var(--fs-12)] font-extrabold uppercase tracking-wider text-eu-muted">Φόντο σελίδας</h4>
        <Row label="Όνομα σελίδας (προαιρετικό)"><input value={page.name ?? ""} placeholder="π.χ. Εικόνα & ήχος" onChange={(e) => updatePage((p) => ({ ...p, name: e.target.value || undefined }))} className="w-full rounded-lg border-2 border-eu-line px-2 min-h-10 text-[length:var(--fs-14)] bg-white" /></Row>
        <div className="grid grid-cols-2 gap-2">
          <Color label="Χρώμα" value={page.bg.color} fallback="#ffffff" onChange={(v) => updatePage((p) => ({ ...p, bg: { ...p.bg, color: v ?? "#ffffff" } }))} />
          <Color label="Διαβάθμιση προς" value={page.bg.color2} allowNone onChange={(v) => updatePage((p) => ({ ...p, bg: { ...p.bg, color2: v } }))} />
        </div>
        <ImgField label="Εικόνα φόντου" value={page.bg.image} canUpload={canUpload} onChange={(url) => updatePage((p) => ({ ...p, bg: { ...p.bg, image: url } }))} />
        {page.bg.image && (
          <div className="grid grid-cols-2 gap-2">
            <Seg label="Γέμισμα" value={page.bg.fit ?? "cover"} options={[{ v: "cover", t: "Κόβεται" }, { v: "contain", t: "Χωράει" }]} onChange={(v) => updatePage((p) => ({ ...p, bg: { ...p.bg, fit: v } }))} />
            <Num label="Διαφάνεια %" value={Math.round((page.bg.opacity ?? 1) * 100)} min={5} max={100} onChange={(v) => updatePage((p) => ({ ...p, bg: { ...p.bg, opacity: v / 100 } }))} />
          </div>
        )}
      </section>
    </div>
  );
}

/* ---------- δεξιά: στοιχείο ---------- */
function ElInspector({ el, info, canUpload, updateEl, removeEl, duplicateEl, moveLayer, loadProducts }: {
  el: CatEl; info: Record<string, CatProduct>; canUpload: boolean;
  updateEl: (id: string, fn: (el: CatEl) => CatEl) => void; removeEl: (id: string) => void; duplicateEl: (id: string) => void;
  moveLayer: (id: string, where: "up" | "down" | "front" | "back") => void; loadProducts: (ids: string[]) => void;
}) {
  const set = (patch: Record<string, unknown>) => updateEl(el.id, (e) => ({ ...e, ...patch } as CatEl));
  const tool = "size-9 grid place-items-center rounded-lg border border-eu-line text-eu-ink-3 hover:border-eu-navy";
  return (
    <div className="grid content-start">
      <header className="flex items-center gap-2 p-3.5 border-b border-eu-line-2">
        <h3 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-16)] flex-1">{EL_LABEL[el.type]}</h3>
        <button type="button" title={el.locked ? "Ξεκλείδωμα" : "Κλείδωμα"} aria-pressed={!!el.locked} onClick={() => set({ locked: el.locked ? undefined : true })} className={tool}>{el.locked ? <Lock className="size-4" aria-hidden /> : <LockOpen className="size-4" aria-hidden />}</button>
        <button type="button" title="Διπλό" onClick={() => duplicateEl(el.id)} className={tool}><Copy className="size-4" aria-hidden /></button>
        <button type="button" title="Διαγραφή" onClick={() => removeEl(el.id)} className={`${tool} text-eu-red hover:border-eu-red`}><Trash2 className="size-4" aria-hidden /></button>
      </header>

      <section className="grid gap-2.5 p-3.5 border-b border-eu-line-2">
        <div className="grid grid-cols-4 gap-1.5">
          <Num label="X" value={el.x} onChange={(v) => set({ x: v })} />
          <Num label="Y" value={el.y} onChange={(v) => set({ y: v })} />
          <Num label="Πλάτος" value={el.w} min={8} onChange={(v) => set({ w: v })} />
          <Num label="Ύψος" value={el.h} min={8} onChange={(v) => set({ h: v })} />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Num label="Περιστροφή °" value={el.rot ?? 0} min={-180} max={180} onChange={(v) => set({ rot: v || undefined })} />
          <Num label="Διαφάνεια %" value={Math.round((el.opacity ?? 1) * 100)} min={5} max={100} onChange={(v) => set({ opacity: v === 100 ? undefined : v / 100 })} />
        </div>
        <Row label="Σειρά επιπέδων">
          <span className="flex gap-1.5">
            <button type="button" title="Πίσω απ' όλα" onClick={() => moveLayer(el.id, "back")} className={tool}><ChevronsDown className="size-4" aria-hidden /></button>
            <button type="button" title="Ένα πίσω" onClick={() => moveLayer(el.id, "down")} className={tool}><ArrowDown className="size-4" aria-hidden /></button>
            <button type="button" title="Ένα μπροστά" onClick={() => moveLayer(el.id, "up")} className={tool}><ArrowUp className="size-4" aria-hidden /></button>
            <button type="button" title="Μπροστά απ' όλα" onClick={() => moveLayer(el.id, "front")} className={tool}><ChevronsUp className="size-4" aria-hidden /></button>
            <Layers className="size-4 text-eu-muted self-center ml-1" aria-hidden />
          </span>
        </Row>
        <Seg label="Σκιά" value={String(el.shadow ?? 0)} options={[{ v: "0", t: "Όχι" }, { v: "1", t: "Απαλή" }, { v: "2", t: "Μέτρια" }, { v: "3", t: "Έντονη" }]} onChange={(v) => set({ shadow: Number(v) || undefined })} />
        <div className="grid grid-cols-2 gap-2">
          <Color label="Περίγραμμα" value={el.borderColor ?? undefined} allowNone fallback="#122a58" onChange={(v) => set({ borderColor: v ?? undefined, borderW: v ? el.borderW ?? 2 : undefined })} />
          {el.borderColor ? <Num label="Πάχος" value={el.borderW ?? 2} min={1} max={20} onChange={(v) => set({ borderW: v })} /> : <span />}
        </div>
      </section>

      {el.type === "text" && (
        <section className="grid gap-2.5 p-3.5">
          <Row label="Κείμενο"><textarea data-cat-text-input value={el.text} rows={3} onChange={(e) => set({ text: e.target.value })} className="w-full rounded-lg border-2 border-eu-line px-2 py-1.5 text-[length:var(--fs-14)] bg-white" /></Row>
          <div className="grid grid-cols-2 gap-2">
            <Num label="Μέγεθος" value={el.size} min={8} max={200} onChange={(v) => set({ size: v })} />
            <Num label="Πάχος" value={el.weight ?? 700} min={300} max={900} step={100} onChange={(v) => set({ weight: v })} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Color label="Χρώμα" value={el.color} fallback="#122a58" onChange={(v) => set({ color: v })} />
            <Num label="Διάστιχο" value={el.lh ?? 1.15} min={0.8} max={3} step={0.05} onChange={(v) => set({ lh: v })} />
          </div>
          <Seg label="Στοίχιση" value={el.align ?? "left"} options={[{ v: "left", t: "Αριστερά" }, { v: "center", t: "Κέντρο" }, { v: "right", t: "Δεξιά" }]} onChange={(v) => set({ align: v === "left" ? undefined : v })} />
          <div className="grid grid-cols-2 gap-2">
            <Color label="Φόντο κειμένου" value={el.bg} allowNone alpha fallback="#f1c400" onChange={(v) => set({ bg: v ?? undefined })} />
            <Num label="Γέμισμα" value={el.pad ?? 0} min={0} max={120} onChange={(v) => set({ pad: v || undefined })} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Num label="Γωνίες" value={el.radius ?? 0} min={0} max={120} onChange={(v) => set({ radius: v || undefined })} />
            <Num label="Αραίωση" value={el.ls ?? 0} min={-5} max={20} step={0.5} onChange={(v) => set({ ls: v || undefined })} />
          </div>
        </section>
      )}

      {el.type === "shape" && (
        <section className="grid gap-2.5 p-3.5">
          <Seg label="Σχήμα" value={el.shape} options={[{ v: "rect", t: "Ορθογώνιο" }, { v: "circle", t: "Κύκλος" }, { v: "line", t: "Γραμμή" }]} onChange={(v) => set({ shape: v })} />
          <div className="grid grid-cols-2 gap-2">
            <Color label="Χρώμα" value={el.fill} fallback="#1d428a" onChange={(v) => set({ fill: v ?? "#1d428a" })} />
            {el.shape === "rect" && <Num label="Γωνίες" value={el.radius ?? 0} min={0} max={300} onChange={(v) => set({ radius: v })} />}
          </div>
        </section>
      )}

      {el.type === "image" && (
        <section className="grid gap-2.5 p-3.5">
          <ImgField label="Εικόνα" value={el.url} canUpload={canUpload} onChange={(url) => url && set({ url })} />
          <Row label="Περιγραφή (alt)"><input value={el.alt ?? ""} onChange={(e) => set({ alt: e.target.value })} className="w-full rounded-lg border-2 border-eu-line px-2 min-h-10 text-[length:var(--fs-14)] bg-white" /></Row>
          <div className="grid grid-cols-2 gap-2">
            <Seg label="Γέμισμα" value={el.fit ?? "contain"} options={[{ v: "contain", t: "Χωράει" }, { v: "cover", t: "Κόβεται" }]} onChange={(v) => set({ fit: v })} />
            <Num label="Γωνίες" value={el.radius ?? 0} min={0} max={300} onChange={(v) => set({ radius: v })} />
          </div>
          <Seg label="Καθρέφτισμα" value={el.flip ? "1" : "0"} options={[{ v: "0", t: "Κανονικά" }, { v: "1", t: "Ανάποδα (↔)" }]} onChange={(v) => set({ flip: v === "1" ? true : undefined })} />
          <Row label="Σύνδεσμος στο πάτημα (προαιρετικός)"><input value={el.href ?? ""} placeholder="/proion/… ή https://…" onChange={(e) => set({ href: e.target.value || undefined })} className="w-full rounded-lg border-2 border-eu-line px-2 min-h-10 text-[length:var(--fs-14)] bg-white" /></Row>
        </section>
      )}

      {el.type === "zone" && <ZoneInspector zone={el} info={info} canUpload={canUpload} set={set} loadProducts={loadProducts} />}
    </div>
  );
}

/* ---------- ζώνη: διάταξη + περιεχόμενο ---------- */
function ZoneInspector({ zone, info, canUpload, set, loadProducts }: { zone: CatZone; info: Record<string, CatProduct>; canUpload: boolean; set: (patch: Record<string, unknown>) => void; loadProducts: (ids: string[]) => void }) {
  const [picking, setPicking] = useState<string | null>(null); // item id που διαλέγει προϊόν
  const [importing, setImporting] = useState(false); // μαζική προσθήκη από αρχείο/επικόλληση
  const items = zone.items;
  const setItems = (next: ZoneItem[]) => set({ items: next });
  const updateItem = (id: string, patch: Record<string, unknown>) => setItems(items.map((it) => (it.id === id ? ({ ...it, ...patch } as ZoneItem) : it)));
  const moveItem = (i: number, d: number) => { const x = [...items]; const j = i + d; if (j < 0 || j >= x.length) return; [x[i], x[j]] = [x[j], x[i]]; setItems(x); };
  const add = (t: ZoneItem["type"]) => {
    const id = uid();
    const base: Record<ZoneItem["type"], ZoneItem> = {
      heading: { id, type: "heading", level: 3, text: "Επικεφαλίδα", size: 26, weight: 800 },
      text: { id, type: "text", text: "Κείμενο…", size: 14 },
      image: { id, type: "image", url: "", h: 140 },
      button: { id, type: "button", label: "Δες περισσότερα", href: "/prosfores" },
      product: { id, type: "product", productId: "", show: { ...PRODUCT_BITS_DEFAULT } },
      divider: { id, type: "divider" },
      spacer: { id, type: "spacer", size: 16 },
    };
    setItems([...items, base[t]]);
    if (t === "product") setPicking(id);
  };
  const inp = "w-full rounded-lg border-2 border-eu-line px-2 min-h-10 text-[length:var(--fs-14)] bg-white";
  return (
    <>
      <section className="grid gap-2.5 p-3.5 border-b border-eu-line-2">
        <h4 className="m-0 text-[length:var(--fs-12)] font-extrabold uppercase tracking-wider text-eu-muted">Διάταξη ζώνης</h4>
        <Seg value={zone.layout ?? "v"} options={[{ v: "v", t: "Κάθετη" }, { v: "h", t: "Οριζόντια" }, { v: "grid", t: "Πλέγμα" }]} onChange={(v) => set({ layout: v })} />
        <div className="grid grid-cols-3 gap-1.5">
          {(zone.layout ?? "v") === "grid" && <Num label="Στήλες" value={zone.cols ?? 2} min={1} max={6} onChange={(v) => set({ cols: v })} />}
          <Num label="Εσωτ. περιθώριο" value={zone.pad ?? 14} min={0} max={120} onChange={(v) => set({ pad: v })} />
          <Num label="Απόσταση" value={zone.gap ?? 12} min={0} max={80} onChange={(v) => set({ gap: v })} />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Color label="Φόντο" value={zone.bg} allowNone alpha onChange={(v) => set({ bg: v })} />
          <Color label="Περίγραμμα" value={zone.border ?? undefined} allowNone onChange={(v) => set({ border: v ?? null })} />
        </div>
        <Num label="Γωνίες" value={zone.radius ?? 12} min={0} max={120} onChange={(v) => set({ radius: v })} />
      </section>
      <section className="grid gap-2.5 p-3.5" data-help="katalogos-zoni-periexomeno">
        <h4 className="m-0 text-[length:var(--fs-12)] font-extrabold uppercase tracking-wider text-eu-muted">Περιεχόμενο ζώνης</h4>
        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(ITEM_LABEL) as ZoneItem["type"][]).map((t) => (
            <button key={t} type="button" onClick={() => add(t)} className="inline-flex items-center gap-1 rounded-full border border-eu-line px-2.5 min-h-9 font-bold text-[length:var(--fs-13)] text-eu-ink-2 hover:border-eu-navy"><Plus className="size-3.5" aria-hidden />{ITEM_LABEL[t]}</button>
          ))}
          <button type="button" onClick={() => setImporting(true)} data-help="katalogos-proionta-arxeio" className="inline-flex items-center gap-1 rounded-full border border-eu-navy text-eu-navy px-2.5 min-h-9 font-bold text-[length:var(--fs-13)] hover:bg-eu-navy hover:text-white"><Upload className="size-3.5" aria-hidden /> Προϊόντα από Excel</button>
        </div>
        {items.length === 0 && <p className="m-0 text-eu-muted text-[length:var(--fs-13)]">Κενή ζώνη — πρόσθεσε επικεφαλίδα, κείμενο ή προϊόντα.</p>}
        <ul className="m-0 p-0 list-none grid gap-1.5">
          {items.map((it, i) => (
            <li key={it.id} className="rounded-xl border border-eu-line bg-white">
              <details>
                <summary className="flex items-center gap-2 px-2.5 min-h-11 cursor-pointer list-none [&::-webkit-details-marker]:hidden">
                  <span className="font-bold text-[length:var(--fs-13)] text-eu-ink flex-1 truncate">
                    {ITEM_LABEL[it.type]}
                    <span className="font-normal text-eu-muted"> · {it.type === "product" ? info[it.productId]?.title ?? "χωρίς προϊόν" : "text" in it ? (it as { text: string }).text.slice(0, 24) : it.type === "button" ? it.label : ""}</span>
                  </span>
                  <button type="button" onClick={(e) => { e.preventDefault(); moveItem(i, -1); }} disabled={i === 0} aria-label="Πιο πάνω" className="size-8 grid place-items-center rounded-full hover:bg-eu-surface disabled:opacity-30"><ArrowUp className="size-3.5" aria-hidden /></button>
                  <button type="button" onClick={(e) => { e.preventDefault(); moveItem(i, 1); }} disabled={i === items.length - 1} aria-label="Πιο κάτω" className="size-8 grid place-items-center rounded-full hover:bg-eu-surface disabled:opacity-30"><ArrowDown className="size-3.5" aria-hidden /></button>
                  <button type="button" onClick={(e) => { e.preventDefault(); setItems(items.filter((x) => x.id !== it.id)); }} aria-label="Αφαίρεση" className="size-8 grid place-items-center rounded-full text-eu-red hover:bg-eu-red/10"><X className="size-3.5" aria-hidden /></button>
                </summary>
                <div className="grid gap-2 px-2.5 pb-2.5 border-t border-eu-line-2 pt-2">
                  {(it.type === "heading" || it.type === "text") && (
                    <>
                      <textarea value={it.text} rows={2} onChange={(e) => updateItem(it.id, { text: e.target.value })} className={inp} aria-label="Κείμενο" />
                      <div className="grid grid-cols-3 gap-1.5">
                        <Num label="Μέγεθος" value={it.size ?? (it.type === "heading" ? 26 : 14)} min={8} max={120} onChange={(v) => updateItem(it.id, { size: v })} />
                        <Num label="Πάχος" value={it.weight ?? (it.type === "heading" ? 800 : 400)} min={300} max={900} step={100} onChange={(v) => updateItem(it.id, { weight: v })} />
                        <Color label="Χρώμα" value={it.color} fallback="#122a58" onChange={(v) => updateItem(it.id, { color: v })} />
                      </div>
                      {it.type === "heading" && <Seg label="Επίπεδο" value={String(it.level) as "2"} options={[{ v: "2", t: "H2" }, { v: "3", t: "H3" }, { v: "4", t: "H4" }, { v: "5", t: "H5" }, { v: "6", t: "H6" }]} onChange={(v) => updateItem(it.id, { level: Number(v) })} />}
                      <Seg label="Στοίχιση" value={it.align ?? "left"} options={[{ v: "left", t: "Αριστερά" }, { v: "center", t: "Κέντρο" }, { v: "right", t: "Δεξιά" }]} onChange={(v) => updateItem(it.id, { align: v === "left" ? undefined : v })} />
                    </>
                  )}
                  {it.type === "image" && (
                    <>
                      <ImgField label="Εικόνα" value={it.url || null} canUpload={canUpload} onChange={(url) => updateItem(it.id, { url: url ?? "" })} />
                      <div className="grid grid-cols-3 gap-1.5">
                        <Num label="Ύψος" value={it.h ?? 140} min={20} max={1200} onChange={(v) => updateItem(it.id, { h: v })} />
                        <Num label="Γωνίες" value={it.radius ?? 0} min={0} max={200} onChange={(v) => updateItem(it.id, { radius: v })} />
                        <Seg label="Γέμισμα" value={it.fit ?? "contain"} options={[{ v: "contain", t: "Όλη" }, { v: "cover", t: "Κόψε" }]} onChange={(v) => updateItem(it.id, { fit: v })} />
                      </div>
                      <Row label="Σύνδεσμος (προαιρετικός)"><input value={it.href ?? ""} onChange={(e) => updateItem(it.id, { href: e.target.value || undefined })} className={inp} /></Row>
                    </>
                  )}
                  {it.type === "button" && (
                    <>
                      <div className="grid grid-cols-2 gap-1.5">
                        <Row label="Κείμενο"><input value={it.label} onChange={(e) => updateItem(it.id, { label: e.target.value })} className={inp} /></Row>
                        <Row label="Σύνδεσμος"><input value={it.href} placeholder="/prosfores" onChange={(e) => updateItem(it.id, { href: e.target.value })} className={inp} /></Row>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        <Seg label="Μορφή" value={it.kind ?? "button"} options={[{ v: "button", t: "Κουμπί" }, { v: "link", t: "Σύνδεσμος" }]} onChange={(v) => updateItem(it.id, { kind: v })} />
                        <Color label="Χρώμα" value={it.color} fallback="#122a58" onChange={(v) => updateItem(it.id, { color: v })} />
                        <Color label="Φόντο" value={it.bg} fallback="#f1c400" alpha onChange={(v) => updateItem(it.id, { bg: v })} />
                      </div>
                      <label className="inline-flex items-center gap-2 font-semibold text-[length:var(--fs-13)] text-eu-ink-2"><input type="checkbox" checked={!!it.newTab} onChange={(e) => updateItem(it.id, { newTab: e.target.checked || undefined })} className="size-4 accent-eu-navy" /> Άνοιγμα σε νέα καρτέλα</label>
                    </>
                  )}
                  {it.type === "product" && (
                    <>
                      <div className="flex items-center gap-2">
                        {/* eslint-disable-next-line @next/next/no-img-element -- μικρογραφία */}
                        {info[it.productId]?.image ? <img src={info[it.productId]!.image!} alt="" className="size-10 rounded-lg border border-eu-line object-contain bg-white" /> : null}
                        <span className="flex-1 min-w-0 text-[length:var(--fs-13)]"><b className="block truncate">{info[it.productId]?.title ?? "Δεν έχει επιλεγεί προϊόν"}</b>{info[it.productId] && <span className="text-eu-muted">SKU {info[it.productId]!.sku}</span>}</span>
                        <button type="button" onClick={() => setPicking(it.id)} className="inline-flex items-center gap-1.5 rounded-full border-2 border-eu-navy text-eu-navy px-3 min-h-9 font-bold text-[length:var(--fs-13)] hover:bg-eu-navy hover:text-white"><Search className="size-3.5" aria-hidden /> {it.productId ? "Αλλαγή" : "Επιλογή"}</button>
                      </div>
                      <fieldset className="m-0 p-0 border-0 grid grid-cols-2 gap-1">
                        <legend className="font-bold text-eu-ink-3 text-[length:var(--fs-13)] mb-1">Τι εμφανίζεται</legend>
                        {PRODUCT_BITS.map((b) => {
                          const on = (it.show ?? PRODUCT_BITS_DEFAULT)[b.key] ?? false;
                          return <label key={b.key} className="inline-flex items-center gap-1.5 font-semibold text-[length:var(--fs-13)] text-eu-ink-2"><input type="checkbox" checked={!!on} onChange={(e) => updateItem(it.id, { show: { ...(it.show ?? PRODUCT_BITS_DEFAULT), [b.key]: e.target.checked } })} className="size-4 accent-eu-navy" />{b.label}</label>;
                        })}
                      </fieldset>
                      <div className="grid grid-cols-2 gap-1.5">
                        <Seg label="Διάταξη" value={it.layout ?? "v"} options={[{ v: "v", t: "Κάθετη" }, { v: "h", t: "Οριζόντια" }]} onChange={(v) => updateItem(it.id, { layout: v })} />
                        <Seg label="Μέγεθος τιμής" value={it.priceSize ?? "m"} options={[{ v: "s", t: "S" }, { v: "m", t: "M" }, { v: "l", t: "L" }, { v: "xl", t: "XL" }]} onChange={(v) => updateItem(it.id, { priceSize: v })} />
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <Color label="Χρώμα τιμής" value={it.priceColor} fallback="#122a58" onChange={(v) => updateItem(it.id, { priceColor: v })} />
                        <Color label="Φόντο κάρτας" value={it.bg} fallback="#ffffff" alpha onChange={(v) => updateItem(it.id, { bg: v })} />
                      </div>
                    </>
                  )}
                  {it.type === "divider" && (
                    <div className="grid grid-cols-2 gap-1.5">
                      <Color label="Χρώμα" value={it.color} fallback="#e2e2e2" onChange={(v) => updateItem(it.id, { color: v })} />
                      <Num label="Πάχος" value={it.thickness ?? 1} min={1} max={20} onChange={(v) => updateItem(it.id, { thickness: v })} />
                    </div>
                  )}
                  {it.type === "spacer" && <Num label="Ύψος κενού" value={it.size ?? 16} min={2} max={400} onChange={(v) => updateItem(it.id, { size: v })} />}
                </div>
              </details>
            </li>
          ))}
        </ul>
      </section>
      {picking && (
        <ProductPickerDialog
          brandId={null} brandName="Euronics" single selected={[]}
          onClose={() => setPicking(null)}
          onDone={(ids) => { if (ids[0]) { updateItem(picking, { productId: ids[0] }); loadProducts([ids[0]]); } setPicking(null); }}
        />
      )}
      {importing && (
        <ProductsFileDialog
          onClose={() => setImporting(false)}
          onAdd={(ids) => {
            const room = Math.max(0, 60 - items.length); // όριο στοιχείων ζώνης
            const take = ids.slice(0, room);
            setItems([...items, ...take.map((productId): ZoneItem => ({ id: uid(), type: "product", productId, show: { ...PRODUCT_BITS_DEFAULT } }))]);
            loadProducts(take);
          }}
        />
      )}
    </>
  );
}

/** Μαζική προσθήκη προϊόντων σε ζώνη — .xlsx/.csv ή επικόλληση κωδικών, όπως στις ειδικές τιμές των προσφορών. */
function ProductsFileDialog({ onAdd, onClose }: { onAdd: (ids: string[]) => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); }, []);
  const [busy, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<{ added: number; missing: string[] } | null>(null);
  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    start(async () => {
      const r = await issueProductsFromFileAction(fd).catch(() => ({ ok: false as const, error: "Σφάλμα δικτύου — ξαναδοκίμασε." }));
      if (!r.ok) { setErr(r.error); return; }
      setErr(null);
      if (r.ids.length) onAdd(r.ids);
      if (r.missing.length) setDone({ added: r.ids.length, missing: r.missing });
      else onClose();
    });
  };
  return (
    <dialog ref={ref} onClose={onClose} onCancel={onClose} aria-label="Προϊόντα από αρχείο" className="m-auto w-[min(34rem,92vw)] rounded-2xl border border-eu-line p-0 backdrop:bg-black/50">
      {done ? (
        <div className="grid gap-3 p-5">
          <h3 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-18)]">Προστέθηκαν {done.added} προϊόντα</h3>
          <p className="m-0 text-eu-ink-2 text-[length:var(--fs-14)]">Δεν βρέθηκαν ή δεν μπήκαν:</p>
          <ul className="m-0 max-h-48 overflow-y-auto rounded-xl bg-eu-surface p-3 pl-7 text-[length:var(--fs-13)] text-eu-ink-3">
            {done.missing.map((m) => <li key={m}>{m}</li>)}
          </ul>
          <button type="button" onClick={onClose} className="justify-self-end rounded-full bg-eu-navy text-white px-5 min-h-11 font-bold text-[length:var(--fs-14)]">Εντάξει</button>
        </div>
      ) : (
        <form onSubmit={submit} className="grid gap-3 p-5">
          <h3 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-18)]">Προϊόντα από Excel ή επικόλληση</h3>
          <p className="m-0 text-eu-ink-3 text-[length:var(--fs-14)]">Όπως στις ειδικές τιμές: .xlsx ή .csv με τους κωδικούς στην πρώτη στήλη (SKU, EAN ή κωδικός SoftOne) — ή επικόλλησε τους κωδικούς, έναν ανά γραμμή. Κάθε κωδικός γίνεται κάρτα προϊόντος στη ζώνη.</p>
          <Row label="Αρχείο .xlsx / .csv"><input type="file" name="file" accept=".xlsx,.csv,.txt" className="w-full rounded-lg border-2 border-eu-line px-2 py-2 text-[length:var(--fs-14)] bg-white file:mr-3 file:rounded-full file:border-0 file:bg-eu-chip file:px-3 file:py-1.5 file:font-bold file:text-eu-blue" /></Row>
          <Row label="ή επικόλληση κωδικών"><textarea name="paste" rows={4} placeholder={"π.χ.\n143679\n5025232915798"} className="w-full rounded-lg border-2 border-eu-line px-2 py-1.5 text-[length:var(--fs-14)] font-mono bg-white" /></Row>
          {err && <p role="alert" className="m-0 rounded-xl bg-eu-red/10 text-eu-red font-bold px-3 py-2 text-[length:var(--fs-14)]">{err}</p>}
          <span className="flex justify-end gap-2">
            <button type="button" onClick={onClose} className="rounded-full border-2 border-eu-line px-4 min-h-11 font-bold text-[length:var(--fs-14)] text-eu-ink-2 hover:border-eu-navy">Άκυρο</button>
            <button type="submit" disabled={busy} className="inline-flex items-center gap-2 rounded-full bg-eu-navy text-white px-5 min-h-11 font-bold text-[length:var(--fs-14)] hover:bg-eu-blue disabled:opacity-60">{busy && <Loader2 className="size-4 animate-spin" aria-hidden />} Προσθήκη στη ζώνη</button>
          </span>
        </form>
      )}
    </dialog>
  );
}

/* ---------- προεπισκόπηση ---------- */
function PreviewModal({ doc, info, onClose }: { doc: CatalogDoc; info: Record<string, CatProduct>; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); }, []);
  const [mode, setMode] = useState<"flip" | "pages">("flip");
  const S = CATALOG_SIZES[doc.size];
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(900);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, [mode]);
  const scale = Math.min(1, (Math.min(w, 980) - 24) / S.w);
  const pages = useMemo(() => doc.pages, [doc.pages]);
  const seg = (on: boolean) => `px-3.5 min-h-9 font-bold text-[length:var(--fs-13)] rounded-full ${on ? "bg-eu-yellow text-eu-navy" : "text-white/80 hover:text-white"}`;
  return (
    <dialog ref={ref} onClose={onClose} onCancel={onClose} aria-label="Προεπισκόπηση καταλόγου" className="m-0 w-screen h-dvh max-w-none max-h-none p-0 bg-eu-navy/95 backdrop:bg-black/60">
      <div className="h-full grid grid-rows-[auto_minmax(0,1fr)]">
        <div className="flex items-center gap-3 px-4 py-3 text-white flex-wrap">
          <b className="font-heading text-[length:var(--fs-16)]">{doc.title}</b>
          <span className="flex rounded-full bg-white/10 p-1" role="tablist" aria-label="Μορφή προεπισκόπησης">
            <button type="button" role="tab" aria-selected={mode === "flip"} onClick={() => setMode("flip")} className={seg(mode === "flip")}>Flipbook</button>
            <button type="button" role="tab" aria-selected={mode === "pages"} onClick={() => setMode("pages")} className={seg(mode === "pages")}>Όλες οι σελίδες</button>
          </span>
          <span className="text-white/70 text-[length:var(--fs-13)]">Προεπισκόπηση προχείρου — έτσι θα φαίνεται στο site και στο PDF</span>
          <button type="button" onClick={onClose} className="ml-auto inline-flex items-center gap-2 rounded-full bg-white/15 hover:bg-white/25 px-4 min-h-10 font-bold text-[length:var(--fs-14)]"><X className="size-4" aria-hidden /> Κλείσιμο (Esc)</button>
        </div>
        {mode === "flip" ? (
          // το αληθινό flipbook του site, με το πρόχειρο· οι σύνδεσμοι των προϊόντων κόβονται για να μη φύγεις από τον editor
          <div className="overflow-y-auto px-4 pb-4" onClickCapture={(e) => { const a = (e.target as HTMLElement).closest("a"); if (a) e.preventDefault(); }}>
            <div className="rounded-2xl bg-white p-4"><Flipbook doc={doc} products={info} others={[]} /></div>
          </div>
        ) : (
          <div ref={box} className="overflow-y-auto grid gap-6 justify-items-center py-4 px-3">
            {pages.map((p, i) => <ScaledPage key={p.id} page={p} size={doc.size} info={info} scale={scale} label={pageLabel(i, pages.length)} />)}
          </div>
        )}
      </div>
    </dialog>
  );
}
function ScaledPage({ page, size, info, scale, label }: { page: CatPage; size: CatalogDoc["size"]; info: Record<string, CatProduct>; scale: number; label: string }) {
  const S = CATALOG_SIZES[size];
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (outer.current) { outer.current.style.width = `${S.w * scale}px`; outer.current.style.height = `${S.h * scale}px`; }
    if (inner.current) inner.current.style.transform = `scale(${scale})`;
  }, [S.w, S.h, scale]);
  return (
    <figure className="m-0 grid gap-1.5 justify-items-center">
      <div ref={outer} className="relative overflow-hidden rounded shadow-2xl">
        <div ref={inner} className="origin-top-left"><CatalogPageView page={page} size={size} products={info} /></div>
      </div>
      <figcaption className="text-white/70 text-[length:var(--fs-13)] font-bold">{label}</figcaption>
    </figure>
  );
}
