"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Download, Link2, Maximize2, Minimize2 } from "lucide-react";
import { CATALOG_SIZES, pageLabel, type CatPage, type CatalogDoc } from "@/lib/katalogos/model";
import { CatalogPageView, type CatProduct } from "@/lib/katalogos/render";

/*
 * Το δημόσιο flipbook: ο ίδιος renderer σελίδας με τον editor και το PDF. Στον υπολογιστή δείχνει σαλόνι
 * δύο σελίδων σαν βιβλίο (εξώφυλλο δεξιά, οπισθόφυλλο αριστερά) με πραγματικό 3D γύρισμα φύλλου —
 * το φύλλο που γυρνά έχει μπροστά την τρέχουσα σελίδα και πίσω την επόμενη, όπως ένα αληθινό έντυπο.
 * Στο κινητό μία σελίδα τη φορά. Βέλη, πληκτρολόγιο, σύρσιμο δαχτύλου, μικρογραφίες, πλήρης οθόνη.
 * Η κλιμάκωση και η περιστροφή γίνονται με refs στο DOM (CSSOM) — το CSP δεν επιτρέπει style attributes.
 */

type Props = { doc: CatalogDoc; products: Record<string, CatProduct>; others: { key: string; title: string }[] };
type Spread = (number | null)[]; // [αριστερή, δεξιά] σελίδα του σαλονιού· null = κενή πλευρά (κλειστό βιβλίο)

const TURN_MS = 650;

export function Flipbook({ doc, products, others }: Props) {
  const S = CATALOG_SIZES[doc.size];
  const pages = doc.pages;
  const [single, setSingle] = useState(false);
  const [idxRaw, setIdx] = useState(0); // δείκτης σαλονιού
  const [turn, setTurn] = useState<null | { dir: 1 | -1; from: number; to: number }>(null);
  const [full, setFull] = useState(false);
  const [copied, setCopied] = useState(false);

  // Σαλόνια σαν βιβλίο: εξώφυλλο μόνο του δεξιά, ζευγάρια, τελευταία σελίδα μόνη της αριστερά.
  const spreads = useMemo<Spread[]>(() => {
    if (single) return pages.map((_, i) => [i]);
    const out: Spread[] = [[null, 0]];
    for (let i = 1; i < pages.length; i += 2) out.push(i + 1 < pages.length ? [i, i + 1] : [i, null]);
    return out;
  }, [pages, single]);
  const idx = Math.min(idxRaw, spreads.length - 1); // σε αλλαγή μονής/διπλής προβολής ο δείκτης μένει εντός ορίων
  const spread = spreads[idx];

  const rootRef = useRef<HTMLDivElement>(null);
  const deskRef = useRef<HTMLDivElement>(null);
  const leafRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.4);
  useEffect(() => {
    const el = deskRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      const w = e.contentRect.width, h = e.contentRect.height;
      setSingle(w < 720);
      const cols = w < 720 ? 1 : 2;
      setScale(Math.max(0.05, Math.min((w - 16) / (S.w * cols), (h - 8) / S.h)));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [S.w, S.h]);

  const go = useCallback((d: number) => {
    if (turn) return; // το φύλλο γυρνά ήδη
    const to = Math.max(0, Math.min(spreads.length - 1, idx + d));
    if (to === idx) return;
    const animate = !single && Math.abs(to - idx) === 1 && !(typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    if (animate) setTurn({ dir: d > 0 ? 1 : -1, from: idx, to });
    else setIdx(to);
  }, [turn, spreads.length, idx, single]);

  // Το γύρισμα: το φύλλο ξεκινά επίπεδο (0°) και στρίβει γύρω από τη ράχη έως τις ±180°.
  useEffect(() => {
    const leaf = leafRef.current;
    if (!turn || !leaf) return;
    leaf.style.transition = "none";
    leaf.style.transform = "rotateY(0deg)";
    void leaf.offsetWidth; // reflow — να πιάσει η αρχική θέση πριν την κίνηση
    leaf.style.transition = `transform ${TURN_MS}ms cubic-bezier(0.45, 0.05, 0.2, 1)`;
    leaf.style.transform = `rotateY(${turn.dir > 0 ? -180 : 180}deg)`;
    const t = setTimeout(() => { setIdx(turn.to); setTurn(null); }, TURN_MS + 60); // δίχτυ αν χαθεί το transitionend
    return () => clearTimeout(t);
  }, [turn]);
  const onLeafEnd = () => { if (turn) { setIdx(turn.to); setTurn(null); } };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") go(-1);
      else if (e.key === "ArrowRight") go(1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go]);

  // σύρσιμο δαχτύλου / ποντικιού για αλλαγή σελίδας
  const swipe = useRef<number | null>(null);
  const onPointerDown = (e: React.PointerEvent) => { if (!(e.target as HTMLElement).closest("a,button")) swipe.current = e.clientX; };
  const onPointerUp = (e: React.PointerEvent) => {
    if (swipe.current === null) return;
    const dx = e.clientX - swipe.current;
    swipe.current = null;
    if (Math.abs(dx) > 48) go(dx < 0 ? 1 : -1);
  };

  const toggleFull = () => {
    const el = rootRef.current;
    if (!el) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else void el.requestFullscreen().catch(() => null);
  };
  useEffect(() => {
    const on = () => setFull(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);

  const share = async () => {
    const url = typeof location !== "undefined" ? location.href : "";
    try {
      if (navigator.share) { await navigator.share({ title: doc.title, url }); return; }
    } catch { /* ο χρήστης το έκλεισε */ }
    try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* χωρίς πρόσβαση */ }
  };

  // Τι δείχνει κάθε πλευρά όσο γυρνά το φύλλο: μπροστά η σελίδα που φεύγει, πίσω αυτή που έρχεται.
  const from = turn ? spreads[turn.from] : spread, to = turn ? spreads[turn.to] : spread;
  const baseL = turn ? (turn.dir > 0 ? from[0] : to[0]) : spread[0];
  const baseR = single ? undefined : turn ? (turn.dir > 0 ? to[1] : from[1]) : spread[1];
  const leafFront = turn ? (turn.dir > 0 ? from[1] : from[0]) : null;
  const leafBack = turn ? (turn.dir > 0 ? to[0] : to[1]) : null;

  const pg = (i: number | null | undefined) => (i === null || i === undefined ? null : pages[i] ?? null);
  const label = spread.filter((i): i is number => i !== null).map((i) => pageLabel(i, pages.length)).map((l) => (l === "Οπισθόφ." ? "Οπισθόφυλλο" : l)).join(" – ");
  const btn = "inline-flex items-center gap-1.5 rounded-full border-2 border-eu-line bg-white px-3.5 min-h-11 font-bold text-[length:var(--fs-14)] text-eu-ink hover:border-eu-navy no-underline";

  return (
    <div ref={rootRef} className={`grid gap-3 ${full ? "bg-eu-navy p-4 h-dvh grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden" : ""}`}>
      {/* κεφαλίδα τεύχους + ενέργειες */}
      <div className="flex items-center gap-2.5 flex-wrap">
        <div className="min-w-0 mr-auto">
          <h1 className={`m-0 font-heading font-extrabold text-[length:var(--fs-26)] ${full ? "text-white" : "text-eu-ink"}`}>{doc.title}</h1>
          {doc.validTo && !full && <p className="m-0 text-eu-muted text-[length:var(--fs-14)]">Ισχύει έως {new Date(doc.validTo).toLocaleDateString("el-GR", { day: "numeric", month: "long", timeZone: "Europe/Athens" })} — οι τιμές είναι οι τρέχουσες του eshop.</p>}
        </div>
        {/* το PDF κάθεται σε άλλο domain (CDN): το download αγνοείται εκεί, οπότε ανοίγει σε νέα καρτέλα και μένει το τεύχος ανοιχτό */}
        {doc.pdf?.url && <a href={doc.pdf.url} download target="_blank" rel="noopener" className={btn}><Download className="size-4" aria-hidden /> PDF</a>}
        <button type="button" onClick={share} className={btn}><Link2 className="size-4" aria-hidden /> {copied ? "Αντιγράφηκε!" : "Κοινοποίηση"}</button>
        <button type="button" onClick={toggleFull} className={btn}>{full ? <Minimize2 className="size-4" aria-hidden /> : <Maximize2 className="size-4" aria-hidden />} {full ? "Έξοδος" : "Πλήρης οθόνη"}</button>
      </div>

      {/* το ανοιχτό τεύχος */}
      <div ref={deskRef} className={`relative grid place-items-center rounded-2xl ${full ? "min-h-0" : "bg-eu-surface border border-eu-line h-[min(74vh,56rem)] min-h-[26rem]"}`} onPointerDown={onPointerDown} onPointerUp={onPointerUp}>
        <div className="relative flex [perspective:2800px] drop-shadow-[0_30px_45px_rgba(18,42,88,.4)]">
          <Sheet page={pg(baseL)} size={doc.size} products={products} scale={scale} />
          {!single && <Sheet page={pg(baseR)} size={doc.size} products={products} scale={scale} />}
          {turn && (
            <div
              ref={leafRef} onTransitionEnd={onLeafEnd}
              className={`absolute inset-y-0 w-1/2 z-10 [transform-style:preserve-3d] ${turn.dir > 0 ? "right-0 origin-left" : "left-0 origin-right"}`}
            >
              <div className="absolute inset-0 [backface-visibility:hidden] shadow-[0_0_28px_rgba(18,42,88,.35)]">
                <Sheet page={pg(leafFront)} size={doc.size} products={products} scale={scale} />
              </div>
              <div className="absolute inset-0 [backface-visibility:hidden] [transform:rotateY(180deg)] shadow-[0_0_28px_rgba(18,42,88,.35)]">
                <Sheet page={pg(leafBack)} size={doc.size} products={products} scale={scale} />
              </div>
            </div>
          )}
        </div>
        <button type="button" onClick={() => go(-1)} disabled={idx === 0 && !turn} aria-label="Προηγούμενη σελίδα" className="absolute left-2 top-1/2 -translate-y-1/2 size-12 grid place-items-center rounded-full bg-white/95 border border-eu-line shadow-md text-eu-navy hover:bg-eu-yellow disabled:opacity-0">
          <ChevronLeft className="size-6" aria-hidden />
        </button>
        <button type="button" onClick={() => go(1)} disabled={idx >= spreads.length - 1 && !turn} aria-label="Επόμενη σελίδα" className="absolute right-2 top-1/2 -translate-y-1/2 size-12 grid place-items-center rounded-full bg-white/95 border border-eu-line shadow-md text-eu-navy hover:bg-eu-yellow disabled:opacity-0">
          <ChevronRight className="size-6" aria-hidden />
        </button>
        <p className={`m-0 absolute bottom-2 left-1/2 -translate-x-1/2 rounded-full px-3 py-1 font-bold text-[length:var(--fs-13)] ${full ? "bg-white/15 text-white" : "bg-white/90 border border-eu-line text-eu-ink-2"}`} aria-live="polite">{label}</p>
      </div>

      {/* μικρογραφίες */}
      <div className="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Σελίδες καταλόγου">
        {spreads.map((sp, i) => (
          <button key={sp.find((x) => x !== null) ?? i} type="button" role="tab" aria-selected={i === idx} onClick={() => { if (!turn) setIdx(i); }} aria-label={`Μετάβαση: ${sp.filter((x): x is number => x !== null).map((p) => pageLabel(p, pages.length)).join("–")}`}
            className={`shrink-0 flex rounded-lg overflow-hidden border-2 ${i === idx ? "border-eu-yellow" : full ? "border-white/20" : "border-eu-line hover:border-eu-blue-light"}`}>
            {sp.filter((x): x is number => x !== null).map((pi) => <Thumb key={pages[pi].id} page={pages[pi]} size={doc.size} products={products} />)}
          </button>
        ))}
      </div>

      {!full && others.length > 0 && (
        <p className="m-0 text-eu-ink-3 text-[length:var(--fs-14)]">
          Άλλα τεύχη:{" "}
          {others.map((o, i) => (
            <span key={o.key}>{i > 0 && " · "}<Link href={`/katalogos/${encodeURIComponent(o.key)}`} className="font-bold text-eu-blue underline">{o.title}</Link></span>
          ))}
        </p>
      )}
    </div>
  );
}

/** Μια πλευρά του βιβλίου σε κλίμακα: wrapper με τις τελικές διαστάσεις, περιεχόμενο σε transform scale (CSSOM). null = κενή πλευρά. */
function Sheet({ page, size, products, scale }: { page: CatPage | null; size: CatalogDoc["size"]; products: Record<string, CatProduct>; scale: number }) {
  const S = CATALOG_SIZES[size];
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (outer.current) { outer.current.style.width = `${S.w * scale}px`; outer.current.style.height = `${S.h * scale}px`; }
    if (inner.current) inner.current.style.transform = `scale(${scale})`;
  }, [S.w, S.h, scale]);
  return (
    <div ref={outer} className={`relative overflow-hidden ${page ? "bg-white" : ""}`}>
      {/* το inner μένει πάντα στο DOM: αν έμπαινε μαζί με τη σελίδα (κενή πλευρά → σελίδα), το effect δεν θα ξανάτρεχε και η σελίδα θα έμενε ακλιμάκωτη */}
      <div ref={inner} className="origin-top-left">{page && <CatalogPageView page={page} size={size} products={products} />}</div>
    </div>
  );
}

function Thumb({ page, size, products }: { page: CatPage; size: CatalogDoc["size"]; products: Record<string, CatProduct> }) {
  const S = CATALOG_SIZES[size];
  return (
    <span className="block pointer-events-none" aria-hidden>
      <Sheet page={page} size={size} products={products} scale={56 / S.w} />
    </span>
  );
}
