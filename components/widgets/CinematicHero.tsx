"use client";

import { useSettings } from "@/components/site/SettingsProvider";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import Image from "@/components/ui/Image";
import { getImageProps } from "next/image";
import Link from "next/link";
import { Pause, Play, ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import gsap from "gsap";
import type { HeroSlide } from "@/lib/data/types";
import type { CanvasDevice, HeroCanvasElement, HeroTileDesign, SliderProduct } from "@/lib/cms/hero-slides-model";
import { AREA_CSS, TILE_W, CANVAS_FONTS, CANVAS_SHADOWS, canvasElFor, canvasFramed, canvasImageW, patchCanvasEl } from "@/lib/cms/hero-slides-model";
import { ELEMENT_ANIMS } from "@/lib/promo/banner-design";
import { StickerSvg } from "@/components/stickers/StickerSvg";
import { useDevice } from "@/components/fluid/DeviceProvider";
import { StarLight } from "@/components/motion/StarLight";
import { Spotlight } from "@/components/motion/Spotlight";
import { copyOf } from "@/lib/cms/copy";
import { sx } from "@/components/ui/sx";
import { Price } from "@/components/commerce/Price";
import { HeroArticleCard } from "./HeroArticleCard";
import { discountPct, instalmentLine, priceLong } from "@/lib/format";

const c = copyOf("hero");

/**
 * v4 cinematic hero («Το αστέρι φωτίζει το προϊόν»): navy stage with a
 * slow ambient light, the brand star as light source with rotating rays,
 * the campaign product as a floating cutout that follows the pointer, and
 * a giant three-line title that writes itself word by word. The lifestyle
 * photo stays as a dim backdrop for depth. Slides rotate with a visible
 * pause (WCAG 2.2.2) and a progress line; nothing animates before LCP
 * and nothing under prefers-reduced-motion.
 *
 * Adaptive: two columns from @lg (text | product); on phones the product
 * sits behind the text at the right, smaller, so the title never wraps
 * around it. Every text ≥ 14px.
 */
/**
 * Φωτογραφία φόντου. Με ξεχωριστή φωτογραφία κινητού: <picture> (art direction, getImageProps) ώστε κάθε συσκευή να
 * κατεβάζει μόνο τη δική της — χωρίς preload, όπως ορίζει η τεκμηρίωση του Next για art direction.
 */
function HeroBackdrop({ s, first }: { s: HeroSlide; first: boolean }) {
  const cls = "object-cover opacity-25 scale-105";
  if (!s.image) return null; // σχεδιασμένο slide χωρίς φωτογραφία φόντου: μένει το χρώμα του hero
  if (!s.imageMobile) return <Image src={s.image} alt="" fill preload={first} sizes="(max-width: 1024px) 100vw, 66vw" className={cls} unoptimized={s.image.startsWith("http")} />;
  const common = { alt: "", fill: true, sizes: "(max-width: 767px) 100vw, 66vw", fetchPriority: first ? ("high" as const) : undefined };
  const desktop = getImageProps({ ...common, src: s.image, unoptimized: s.image.startsWith("http") }).props;
  // χωρίς το style του Next (fill): το καλύπτει ο κανόνας img[data-nimg="fill"] στο globals.css
  const { srcSet: mobileSet, ...withStyle } = getImageProps({ ...common, src: s.imageMobile, unoptimized: s.imageMobile.startsWith("http") }).props;
  const rest = { ...withStyle, style: undefined };
  return (
    <picture>
      <source media="(min-width: 768px)" srcSet={desktop.srcSet ?? desktop.src} />
      {/* eslint-disable-next-line jsx-a11y/alt-text -- alt="" μέσα στο rest: διακοσμητικό φόντο */}
      <img {...rest} srcSet={mobileSet} className={cls} />
    </picture>
  );
}

/** Σύνδεση με τον editor (καρτέλα «Σχεδίαση»): ίδιο CinematicHero γίνεται ο ίδιος ο καμβάς — καμία ξεχωριστή
 * προσομοίωση, ώστε η προεπισκόπηση να ταιριάζει πάντα 1-προς-1 με ό,τι θα δει ο πελάτης. */
export interface HeroEditCanvas { selectedId: string | null; onSelect: (id: string | null) => void; onCommit: (next: HeroCanvasElement) => void; /** ποια συσκευή επεξεργάζεται τώρα ο διαχειριστής — αλλάζει x/y/s/rot/w ή το αντίστοιχο el.mobile.* */ device: CanvasDevice }

/** Λαβές σύρσιμου/αλλαγής μεγέθους/περιστροφής πάνω σε ένα στοιχείο — ίδια μαθηματικά ανεξάρτητα από την κλίμακα του
 * γονέα (ScaledPreview): οι υπολογισμοί % διαβάζουν ζωντανά bounding rects, όχι σταθερές τιμές. `base` είναι το
 * αρχικό στοιχείο (με το δικό του el.mobile, πριν τη συγχώνευση) — ώστε η αποθήκευση να ξέρει πού να γράψει. */
function useCanvasDrag(ref: React.RefObject<HTMLDivElement | null>, base: HeroCanvasElement, device: CanvasDevice, edit: HeroEditCanvas | undefined) {
  const el = canvasElFor(base, device);
  const dragFrom = (e: React.PointerEvent) => {
    if (!edit) return;
    e.stopPropagation();
    edit.onSelect(base.id);
    if (base.locked) return;
    const n = ref.current, parent = n?.parentElement;
    if (!n || !parent) return;
    const rect = parent.getBoundingClientRect();
    const startX = e.clientX, startY = e.clientY, baseX = el.x, baseY = el.y;
    let nx = baseX, ny = baseY;
    const move = (ev: PointerEvent) => {
      nx = Math.round(Math.min(250, Math.max(-150, baseX + ((ev.clientX - startX) / rect.width) * 100)) * 10) / 10;
      ny = Math.round(Math.min(250, Math.max(-150, baseY + ((ev.clientY - startY) / rect.height) * 100)) * 10) / 10;
      n.style.left = `${nx}%`;
      n.style.top = `${ny}%`;
    };
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); edit.onCommit(patchCanvasEl(base, device, { x: nx, y: ny })); };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };
  const resizeFrom = (e: React.PointerEvent, axis?: "x" | "y") => {
    if (!edit) return;
    e.stopPropagation();
    const n = ref.current, parent = n?.parentElement;
    if (!n || !parent) return;
    if (el.kind === "text") {
      const rect = parent.getBoundingClientRect(), r = n.getBoundingClientRect(), cx = r.left + r.width / 2;
      let nw = el.w ?? Math.round((r.width / rect.width) * 100);
      const move = (ev: PointerEvent) => {
        const half = Math.max(10, Math.abs(ev.clientX - cx));
        nw = Math.round(Math.min(100, Math.max(10, (half * 2 / rect.width) * 100)));
        n.style.width = `${nw}%`;
      };
      const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); edit.onCommit(patchCanvasEl(base, device, { w: nw })); };
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
      return;
    }
    if (el.kind === "area") {
      // περιοχή φόντου: οι γωνίες αλλάζουν πλάτος και ύψος χωριστά (άρα και την αναλογία), γύρω από το κέντρο της
      const rect = parent.getBoundingClientRect(), r0 = n.getBoundingClientRect(), ax = r0.left + r0.width / 2, ay = r0.top + r0.height / 2, k = el.s || 1;
      let nw = el.w ?? 100, nh = el.h ?? 100;
      const move = (ev: PointerEvent) => {
        if (axis !== "y") nw = Math.round(Math.min(300, Math.max(2, ((Math.abs(ev.clientX - ax) * 2) / k / rect.width) * 100)));
        if (axis !== "x") nh = Math.round(Math.min(300, Math.max(2, ((Math.abs(ev.clientY - ay) * 2) / k / rect.height) * 100)));
        n.style.width = `${nw}%`; n.style.height = `${nh}%`;
      };
      const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); n.style.width = ""; n.style.height = ""; edit.onCommit({ ...base, w: nw, h: nh }); /* shortcut: ίδιο μέγεθος σε υπολογιστή και κινητό, χωριστό θέλει h στο mobile override */ };
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
      return;
    }
    const r = n.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const startDist = Math.max(1, Math.hypot(e.clientX - cx, e.clientY - cy));
    const baseS = el.s;
    let ns = baseS;
    const move = (ev: PointerEvent) => {
      ns = Math.round(Math.min(12, Math.max(0.05, baseS * (Math.hypot(ev.clientX - cx, ev.clientY - cy) / startDist))) * 100) / 100;
      n.style.transform = `translate(-50%,-50%) rotate(${el.rot}deg) scale(${ns})`;
    };
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); edit.onCommit(patchCanvasEl(base, device, { s: ns })); };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };
  const rotateFrom = (e: React.PointerEvent) => {
    if (!edit) return;
    e.stopPropagation();
    const n = ref.current;
    if (!n) return;
    let nr = el.rot;
    const move = (ev: PointerEvent) => {
      const r = n.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      let deg = Math.round((Math.atan2(ev.clientY - cy, ev.clientX - cx) * 180) / Math.PI + 90);
      if (deg > 180) deg -= 360;
      if (deg < -180) deg += 360;
      nr = deg;
      n.style.transform = `translate(-50%,-50%) rotate(${deg}deg) scale(${el.s})`;
    };
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); edit.onCommit(patchCanvasEl(base, device, { rot: nr })); };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };
  return { dragFrom, resizeFrom, rotateFrom };
}

/** Λαβές επιλεγμένου στοιχείου (αλλαγή μεγέθους/πλαισίου + περιστροφή), μόνο σε edit mode. */
function EditHandles({ selected, locked, label, s, onResize, onRotate, sides }: { /** περιοχή φόντου: λαβές και στο κέντρο κάθε πλευράς (μόνο πλάτος ή μόνο ύψος) */ sides?: boolean; /** κλίμακα του στοιχείου: οι λαβές αντισταθμίζονται (zoom 1/s) ώστε να μένουν ίδιο μέγεθος στην οθόνη */ s: number; selected: boolean; locked?: boolean; /** τι είναι το στοιχείο («Κείμενο», «Εικόνα»…), για να ξέρεις τι έχεις πιάσει */ label: string; onResize: (e: React.PointerEvent, axis?: "x" | "y") => void; onRotate: (e: React.PointerEvent) => void }) {
  if (!selected) return null;
  const k = sx({ zoom: 1 / s });
  const dot = `${k.className} absolute size-3.5 rounded-[4px] bg-white border-2 border-eu-blue shadow-sm`;
  return (
    <>
      {k.node}
      <span className={`${k.className} pointer-events-none absolute left-0 -top-7 rounded-md bg-eu-blue px-1.5 py-0.5 font-sans font-bold not-italic leading-none whitespace-nowrap text-white text-[length:var(--fs-12)]`}>{label}{locked ? " · κλειδωμένο" : ""}</span>
      {!locked && <>
        {/* τέσσερις γωνίες, πάνω στο ίδιο το πλαίσιο της εικόνας: όποια κι αν πιάσεις, αλλάζει το μέγεθος γύρω από το κέντρο */}
        <span onPointerDown={onResize} className={`${dot} -left-2 -top-2 cursor-nwse-resize`} />
        <span onPointerDown={onResize} className={`${dot} -right-2 -top-2 cursor-nesw-resize`} />
        <span onPointerDown={onResize} className={`${dot} -left-2 -bottom-2 cursor-nesw-resize`} />
        <span onPointerDown={onResize} className={`${dot} -right-2 -bottom-2 cursor-nwse-resize`} />
        {sides && <>
          <span onPointerDown={(e) => onResize(e, "x")} title="Πλάτος" className={`${dot} -left-2 top-1/2 -translate-y-1/2 cursor-ew-resize`} />
          <span onPointerDown={(e) => onResize(e, "x")} title="Πλάτος" className={`${dot} -right-2 top-1/2 -translate-y-1/2 cursor-ew-resize`} />
          <span onPointerDown={(e) => onResize(e, "y")} title="Ύψος" className={`${dot} left-1/2 -translate-x-1/2 -bottom-2 cursor-ns-resize`} />
        </>}
        <span onPointerDown={onRotate} title="Περιστροφή" className={`${k.className} absolute left-1/2 -top-8 -translate-x-1/2 size-4 rounded-full bg-eu-blue cursor-grab before:absolute before:left-1/2 before:top-full before:w-px before:h-3 before:bg-eu-blue before:-translate-x-1/2`} />
      </>}
    </>
  );
}

/** Ένα ελεύθερο στοιχείο (κείμενο/εικόνα/βίντεο/sticker) πάνω στο slide — θέση/κλίμακα/περιστροφή/κίνηση από τον διαχειριστή.
 * `x`/`y` είναι left/top % του σταδίου (όχι offset από το κέντρο) — το `translate(-50%,-50%)` μόνο κεντράρει το ίδιο το
 * στοιχείο πάνω στο σημείο του, η περιστροφή/κλίμακα μπαίνουν μετά ώστε να γίνονται γύρω από αυτό το κέντρο.
 * `edit`: όταν δοθεί, το ίδιο στοιχείο γίνεται σύρσιμο/επιλέξιμο — η καρτέλα «Σχεδίαση» δεν ζωγραφίζει δικό της
 * καμβά, χρησιμοποιεί ακριβώς αυτό το rendering ώστε η προεπισκόπηση να ταιριάζει πάντα με το site. */
function CanvasElementVariant({ base, device, reducedMotion, saveData, edit, unit }: { /** πλακίδιο: πλάτος σχεδίασης σε px· τα γράμματα γίνονται ποσοστό του πλάτους (cqi) αντί για σταθερά px */ unit?: number; base: HeroCanvasElement; device: CanvasDevice; reducedMotion: boolean; saveData: boolean; edit?: HeroEditCanvas }) {
  const el = canvasElFor(base, device);
  const ref = useRef<HTMLDivElement>(null);
  const selected = edit?.selectedId === base.id;
  // ποτέ κάτω από 11px: σε κινητό το ποσοστό θα έβγαζε γράμματα που δεν διαβάζονται
  // hero slide (χωρίς unit): τα γράμματα μεγαλώνουν μαζί με το slide πάνω από το πλάτος σχεδίασης του editor (880 υπολογιστής, 390 κινητό),
  // αλλιώς σε φαρδιά οθόνη έβγαιναν μικρότερα απ' ό,τι σχεδιάστηκαν· ποτέ μικρότερα από τα px που όρισε ο διαχειριστής
  const fs = (px: number) => (unit ? `max(0.6875rem, ${Math.round((px / unit) * 10000) / 100}cqi)` : `max(${px}px, ${Math.round((px / (device === "mobile" ? 390 : 880)) * 10000) / 100}cqi)`);
  // αναλογίες της ίδιας της φωτογραφίας (πλάτος/ύψος), μόλις φορτώσει: το πλαίσιο αγκαλιάζει την εικόνα αντί για σταθερό 3:4
  const [nat, setNat] = useState<number>();
  useEffect(() => {
    const i = el.kind === "image" ? ref.current?.querySelector("img") : null;
    if (!i) return;
    const read = () => { if (i.naturalWidth && i.naturalHeight) setNat(i.naturalWidth / i.naturalHeight); };
    // ήδη φορτωμένη (cache): το load δεν θα ξαναέρθει
    const raf = i.complete ? requestAnimationFrame(read) : 0;
    i.addEventListener("load", read);
    return () => { cancelAnimationFrame(raf); i.removeEventListener("load", read); };
  }, [el.kind, el.content]);
  const { dragFrom, resizeFrom, rotateFrom } = useCanvasDrag(ref, base, device, edit);
  // Η θέση/περιστροφή/κλίμακα ΔΕΝ μπορούν να μοιράζονται το ίδιο `transform` με την κίνηση σε βρόχο (eu-sticker-*):
  // τα keyframes του ELEMENT_ANIMS γράφουν δικό τους `transform` και θα έσβηναν το translate/rotate/scale του
  // στοιχείου. Γι' αυτό η κίνηση μπαίνει σε ξεχωριστό εσωτερικό wrapper, όχι στο ίδιο στοιχείο με τη θέση.
  const anim = !!el.anim && !reducedMotion && el.anim in ELEMENT_ANIMS;
  const animSx = anim ? sx({ animation: ELEMENT_ANIMS[el.anim!].css }) : null;
  const pos = sx({ left: `${el.x}%`, top: `${el.y}%`, zIndex: 15 + el.z, transform: `translate(-50%,-50%) rotate(${el.rot}deg) scale(${el.s})`, opacity: el.opacity, filter: el.shadow ? CANVAS_SHADOWS[el.shadow] : undefined, boxShadow: el.borderColor ? `0 0 0 ${el.borderW ?? 2}px ${el.borderColor}` : undefined });
  // οι γωνίες μπαίνουν τελευταίες στο className ώστε να νικούν τη δική τους προεπιλογή κάθε είδους
  const rad = el.radius !== undefined ? sx({ borderRadius: el.radius }) : null;
  const unopt = el.content.startsWith("http");
  // το περίγραμμα επιλογής μένει λεπτό όσο κι αν μεγεθυνθεί το στοιχείο
  const ol = edit && selected ? sx({ outlineWidth: `${2 / el.s}px`, outlineOffset: `${2 / el.s}px` }) : null;
  const editCls = edit ? `cursor-grab active:cursor-grabbing select-none ${el.locked ? "!cursor-default" : ""} ${selected ? `outline outline-eu-blue ${ol?.className ?? ""}` : "outline outline-1 outline-transparent hover:outline-white/60"}` : "";
  const onDown = edit ? dragFrom : undefined;
  // σε πραγματικό ποντίκι/trackpad (όχι στον αυτοματισμό δοκιμών) το native «σύρε το επιλεγμένο κείμενο» του browser
  // (dragstart) μπορεί να «κλέψει» το gesture πριν προλάβει το δικό μας pointer-drag· το μπλοκάρουμε ρητά.
  const noNativeDrag = edit ? { "data-cel": "", draggable: false as const, onDragStart: (e: React.DragEvent) => e.preventDefault() } : {};
  const handles = <>{rad?.node}{ol?.node}<EditHandles s={el.s} selected={selected} locked={el.locked} label={el.productId ? "Προϊόν" : { text: "Κείμενο", image: "Εικόνα", video: "Βίντεο", sticker: "Sticker", button: "Κουμπί", area: "Περιοχή φόντου", products: "Προϊόντα" }[el.kind]} onResize={resizeFrom} onRotate={rotateFrom} sides={el.kind === "area"} /></>;
  if (el.kind === "text") {
    const font = CANVAS_FONTS.find((f) => f.key === el.font)?.css ?? CANVAS_FONTS[0].css;
    // edit mode: αόρατο «περιθώριο» γύρω από το κείμενο μεγαλώνει την περιοχή σύρσιμου (δύσκολο να «πιάσεις» λεπτό
    // κείμενο ακριβώς πάνω στα γράμματα) — content-box ώστε να ΜΗΝ τρώει το πλάτος που όρισε ο διαχειριστής (el.w)
    const txt = sx({ fontFamily: font, fontSize: fs(el.size ?? 16), fontWeight: el.weight ?? 800, fontStyle: el.italic ? "italic" : undefined, textAlign: el.align ?? "left", color: el.color ?? "#ffffff", width: el.w ? `${el.w}%` : undefined, maxWidth: el.w ? undefined : "80cqi", whiteSpace: el.reveal === "typewriter" ? undefined : "pre-wrap", lineHeight: el.lh ?? 1.15, letterSpacing: el.ls ? `${el.ls}em` : undefined, textTransform: el.upper ? "uppercase" : undefined, ...(el.bg ? { background: el.bg, borderRadius: "0.25em" } : {}), ...(el.bg || el.borderColor ? { padding: "0.3em 0.5em", boxSizing: "content-box" } : edit ? { padding: "0.5em 0.6em", boxSizing: "content-box" } : {}) }); // και με σκέτο πλαίσιο: να μην ακουμπά στα γράμματα
    const inner = el.reveal === "typewriter" ? (() => {
      const chars = Math.max(1, el.content.length);
      const tw = sx({ "--eu-tw-chars": `${chars}ch`, "--eu-tw-steps": chars });
      return <span className={`eu-typewriter ${tw.className}`}>{tw.node}{el.content}</span>;
    })() : el.content;
    return <div ref={ref} onPointerDown={onDown} {...noNativeDrag} className={`absolute ${pos.className} ${txt.className} ${editCls} ${rad?.className ?? ""}`}>{pos.node}{txt.node}{animSx ? <span className={animSx.className}>{animSx.node}{inner}</span> : inner}{handles}</div>;
  }
  if (el.kind === "button") {
    const font = CANVAS_FONTS.find((f) => f.key === el.font)?.css ?? CANVAS_FONTS[0].css;
    const btn = sx({ fontFamily: font, fontSize: fs(el.size ?? 15), fontWeight: el.weight ?? 800, color: el.color || undefined, background: el.bg || undefined });
    const link = <Link href={el.href || "#"} className={`inline-flex items-center gap-2 rounded-full bg-eu-yellow text-eu-navy whitespace-nowrap ${unit ? "px-[1.3em] py-[0.6em]" : "px-5 py-2.5 min-h-11"} ${btn.className}`}>{btn.node}{el.content}<ArrowRight className={unit ? "size-[1em]" : "size-4"} aria-hidden /></Link>;
    return <div ref={ref} onPointerDown={onDown} {...noNativeDrag} className={`absolute ${pos.className} ${editCls} ${rad?.className ?? ""}`}>{pos.node}{animSx ? <span className={animSx.className}>{animSx.node}{link}</span> : link}{handles}</div>;
  }
  if (el.kind === "area") {
    // περιοχή φόντου: κουτί σε % του καμβά με χρώμα ή/και εικόνα (μία φορά ή σε επανάληψη) και σχήμα. Το φόντο μπαίνει σε
    // εσωτερικό κουτί, ώστε το κόψιμο του σχήματος να μην κόβει τις λαβές του editor.
    const rep = el.repeat, t = el.tile ?? 25;
    const size = sx({ width: `${el.w ?? 100}%`, height: `${el.h ?? 100}%` });
    const fill = sx({ backgroundColor: el.bg ?? (el.content ? undefined : "#f1c400"), ...(el.content ? { backgroundImage: `url("${el.content.replace(/["\\\n]/g, "")}")`, backgroundRepeat: rep === "x" ? "repeat-x" : rep === "y" ? "repeat-y" : rep === "xy" ? "repeat" : "no-repeat", backgroundSize: rep === "y" ? `auto ${t}%` : rep ? `${t}% auto` : "cover", backgroundPosition: "center" } : {}), ...AREA_CSS[el.shape ?? "rect"] });
    // επανάληψη σε μία κατεύθυνση με κομμένο το διάφανο περιθώριο του αρχείου: το CSS background δεν κόβει το πλακίδιο, άρα
    // μπαίνουν αληθινά πλακίδια κολλητά το ένα στο άλλο (αλλιώς κάθε αντίγραφο αφήνει κενό όσο το περιθώριο).
    // μία φορά + περικοπή: αληθινή εικόνα που γεμίζει το κουτί, με το ζουμ και το σημείο που διάλεξε ο διαχειριστής
    const c = el.crop, one = c && el.content && !rep ? (() => {
      const cs = sx({ objectPosition: `${c.x}% ${c.y}%`, transformOrigin: `${c.x}% ${c.y}%`, transform: `scale(${c.zoom})` });
      const bgc = sx({ backgroundColor: el.bg, ...AREA_CSS[el.shape ?? "rect"] });
      return <span aria-hidden className={`absolute inset-0 rounded-[inherit] overflow-hidden ${bgc.className} ${animSx?.className ?? ""}`}>{bgc.node}{cs.node}<Image src={el.content} alt="" fill sizes="100vw" className={`object-cover ${cs.className}`} unoptimized={unopt} /></span>;
    })() : null;
    const tiles = c && el.content && (rep === "x" || rep === "y") ? (() => {
      const tile = sx(rep === "x" ? { flex: `0 0 ${t}%`, aspectRatio: String(c.ar) } : { flex: `0 0 ${t}%`, aspectRatio: String(c.ar), height: `${t}%` });
      const cs = sx({ objectPosition: `${c.x}% ${c.y}%`, transformOrigin: `${c.x}% ${c.y}%`, transform: `scale(${c.zoom})` });
      const bgc = sx({ backgroundColor: el.bg, ...AREA_CSS[el.shape ?? "rect"] });
      return <span aria-hidden className={`absolute inset-0 rounded-[inherit] overflow-hidden flex ${rep === "y" ? "flex-col" : ""} items-center justify-center ${bgc.className} ${animSx?.className ?? ""}`}>{bgc.node}{tile.node}{cs.node}{Array.from({ length: Math.ceil(100 / t) + 2 }, (_, i) => <span key={i} className={`relative overflow-hidden ${tile.className}`}><Image src={el.content} alt="" fill sizes="50vw" className={`object-cover ${cs.className}`} unoptimized={unopt} /></span>)}</span>;
    })() : null;
    return <div ref={ref} onPointerDown={onDown} {...noNativeDrag} className={`absolute ${pos.className} ${size.className} ${editCls} ${rad?.className ?? ""}`}>{pos.node}{size.node}{fill.node}{animSx?.node}{one ?? tiles ?? <span aria-hidden className={`absolute inset-0 rounded-[inherit] ${fill.className} ${animSx?.className ?? ""}`} />}{handles}</div>;
  }
  if (el.kind === "sticker") {
    if (!el.stickerParams) return null;
    const sticker = <StickerSvg p={{ ...el.stickerParams, rotate: 0, animation: "none" }} id={`hc-${el.id}`} />;
    return <div ref={ref} onPointerDown={onDown} {...noNativeDrag} className={`absolute ${pos.className} ${editCls} ${rad?.className ?? ""}`}>{pos.node}{animSx ? <span className={animSx.className}>{animSx.node}{sticker}</span> : sticker}{handles}</div>;
  }
  if (el.kind === "products") {
    // στο site, slider χωρίς κανένα διαθέσιμο προϊόν δεν ζωγραφίζεται· στον editor μένει πλαίσιο για να το πιάνεις
    if (!el.products?.length && !edit) return null;
    const box = sx({ width: "max(9rem, 24cqi)" });
    const slider = el.products?.length ? <ProductsSlider items={el.products} interval={el.interval ?? 4} still={reducedMotion} edit={!!edit} white={el.card === "white"} /> : <span className="grid place-items-center aspect-[3/4] rounded-xl border-2 border-dashed border-white/60 text-white text-center p-2 text-[length:var(--fs-13)]">Πρόσθεσε προϊόντα από τις ρυθμίσεις δεξιά</span>;
    return <div ref={ref} onPointerDown={onDown} {...noNativeDrag} className={`absolute ${pos.className} ${box.className} ${editCls} ${rad?.className ?? ""}`}>{pos.node}{box.node}{animSx ? <div className={animSx.className}>{animSx.node}{slider}</div> : slider}{handles}</div>;
  }
  if (el.kind === "video") {
    const box = sx({ width: "32cqi", aspectRatio: "16/9", borderRadius: "0.75rem" });
    const video = !reducedMotion && !saveData ? <video src={el.content} autoPlay muted loop playsInline className="size-full object-cover" /> : null;
    return (
      <div ref={ref} onPointerDown={onDown} {...noNativeDrag} className={`absolute overflow-hidden ${pos.className} ${box.className} ${editCls} ${rad?.className ?? ""}`}>
        {pos.node}{box.node}
        {animSx ? <div className={`size-full ${animSx.className}`}>{animSx.node}{video}</div> : video}
        {handles}
      </div>
    );
  }
  // image: το πλαίσιο έχει τις αναλογίες της περικοπής ή της ίδιας της φωτογραφίας. Το πλάτος κρατά το ορατό μέγεθος που
  // είχε η εικόνα στο παλιό σταθερό κουτί 22cqi × 3:4, ώστε τα υπάρχοντα slides να μην αλλάξουν μέγεθος.
  const ar = el.crop?.ar ?? nat ?? 0.75;
  const box = sx({ width: `${canvasImageW(ar)}cqi`, aspectRatio: String(ar) });
  const c = el.crop, cropSx = c ? sx({ objectPosition: `${c.x}% ${c.y}%`, transformOrigin: `${c.x}% ${c.y}%`, transform: `scale(${el.flip ? -c.zoom : c.zoom}, ${c.zoom})` }) : null;
  const img = <Image src={el.content} alt="" fill sizes="(max-width: 1024px) 40vw, 22vw" className={`rounded-[inherit] ${cropSx ? `object-cover ${cropSx.className}` : `object-contain ${el.flip ? "-scale-x-100" : ""}`} ${el.cutout ? "eu-cutout-shadow-dark" : ""}`} unoptimized={unopt} />;
  // η περικοπή κόβει μέσα σε δικό της κουτί, ώστε οι λαβές του editor (έξω από το πλαίσιο) να μένουν ορατές
  const image = cropSx ? <div className="relative size-full overflow-hidden rounded-[inherit]">{cropSx.node}{img}</div> : img;
  return (
    <div ref={ref} onPointerDown={onDown} {...noNativeDrag} className={`absolute ${pos.className} ${box.className} ${canvasFramed(el) ? "rounded-xl bg-white p-[6%]" : ""} ${editCls} ${rad?.className ?? ""}`}>
      {pos.node}{box.node}
      {animSx ? <div className={`relative size-full ${animSx.className}`}>{animSx.node}{image}</div> : image}
      {handles}
    </div>
  );
}

/** Slider προϊόντων του καμβά: ένα προϊόν τη φορά, εναλλαγή με σβήσιμο. Όλες οι κάρτες στο ίδιο κελί, ώστε το κουτί
 * να έχει πάντα το ύψος της ψηλότερης και να μη «χοροπηδά». Με «λιγότερη κίνηση» μένει στο πρώτο. */
function ProductsSlider({ items, interval, still, edit, white }: { /** λευκή κάρτα με σκούρα γράμματα, για ανοιχτό φόντο */ white?: boolean; items: SliderProduct[]; interval: number; still: boolean; /** στον editor η κάρτα δεν είναι σύνδεσμος: το κλικ την επιλέγει */ edit?: boolean }) {
  const [i, setI] = useState(0);
  const n = items.length, cur = i % n;
  const Card = (edit ? "div" : Link) as React.ElementType;
  // το `i` στις εξαρτήσεις: μετά από βελάκι ο χρόνος ξεκινά από την αρχή, ώστε να μην αλλάξει αμέσως ξανά
  useEffect(() => {
    if (still || n < 2) return;
    const t = setInterval(() => setI((x) => (x + 1) % n), interval * 1000);
    return () => clearInterval(t);
  }, [still, n, interval, i]);
  // βελάκι: 44px περιοχή αφής γύρω από μικρό κύκλο· το pointerdown δεν φτάνει στον καμβά, αλλιώς ο editor θα έσερνε το στοιχείο
  const arrow = (dir: -1 | 1) => (
    <button type="button" onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.preventDefault(); e.stopPropagation(); setI((x) => (x + dir + n) % n); }} aria-label={dir < 0 ? "Προηγούμενο προϊόν" : "Επόμενο προϊόν"} className={`absolute top-[38%] -translate-y-1/2 z-[1] grid place-items-center size-11 cursor-pointer ${dir < 0 ? "left-0 -translate-x-1/2" : "right-0 translate-x-1/2"}`}>
      <span className={`grid place-items-center size-7 rounded-full shadow-md ${white ? "bg-eu-navy text-white" : "bg-white text-eu-navy"}`}>{dir < 0 ? <ChevronLeft className="size-4" aria-hidden /> : <ChevronRight className="size-4" aria-hidden />}</span>
    </button>
  );
  return (
    <div className="grid gap-[0.8cqi] rounded-[inherit]">
      <div className="relative grid rounded-[inherit]">
        {n > 1 && arrow(-1)}{n > 1 && arrow(1)}
        {items.map((p, k) => (
          <Card key={p.id} {...(edit ? {} : { href: p.href, tabIndex: k === cur ? undefined : -1 })} aria-hidden={k !== cur || undefined} className={`[grid-area:1/1] grid content-start gap-[0.7cqi] rounded-xl p-[1.2cqi] no-underline ${white ? "bg-white text-eu-ink shadow-lg" : "bg-white/10 ring-1 ring-inset ring-white/25 text-white"} transition-opacity duration-500 motion-reduce:transition-none ${k === cur ? "opacity-100" : "opacity-0 pointer-events-none"}`}>
            <span className={`relative block aspect-square ${p.cutout ? "" : "rounded-lg bg-white"}`}>{p.image && <Image src={p.image} alt="" fill sizes="(max-width: 1024px) 40vw, 24vw" className={`object-contain ${p.cutout ? "eu-cutout-shadow-dark" : "p-[6%]"}`} unoptimized={p.image.startsWith("http")} />}</span>
            <span className="font-bold leading-tight line-clamp-2 text-[length:max(0.75rem,1.15cqi)]">{p.title}</span>
            {p.price ? (
              <span className="flex flex-wrap items-baseline gap-x-[0.7cqi]">
                <b className={`font-heading font-extrabold leading-none tabular-nums text-[length:max(1.0625rem,2cqi)] ${white ? "text-eu-navy" : "text-eu-yellow"}`}><Price value={p.price} /></b>
                {p.wasPrice && p.wasPrice > p.price ? <s className={`tabular-nums ${white ? "text-eu-ink-3" : "text-white/80"} text-[length:max(0.75rem,1.05cqi)]`}><span className="sr-only">Αρχική τιμή </span>{priceLong(p.wasPrice)}</s> : null}
              </span>
            ) : null}
          </Card>
        ))}
      </div>
      {n > 1 && <div aria-hidden className="flex justify-center gap-1">{items.map((p, k) => <span key={p.id} className={`h-1 rounded-full transition-all ${k === cur ? "w-4 bg-eu-yellow" : "w-1.5 bg-white/50"}`} />)}</div>}
    </div>
  );
}

/** Στον επεξεργαστή: μόνο η συσκευή που βλέπει τώρα ο διαχειριστής (edit.device). Στη βιτρίνα, χωρίς παράκαμψη
 * κινητού: ένα rendering (ίδιο παντού). Με παράκαμψη: ΔΥΟ, εναλλάξ ανά πλάτος container — ίδιο breakpoint @md με τα
 * υπόλοιπα container queries του hero — ώστε να αλλάζει αυτόματα με το πραγματικό πλάτος, όχι με toggle. */
function CanvasElement({ el, reducedMotion, saveData, edit, unit }: { el: HeroCanvasElement; reducedMotion: boolean; saveData: boolean; edit?: HeroEditCanvas; unit?: number }) {
  if (edit) return <CanvasElementVariant base={el} device={edit.device} reducedMotion={reducedMotion} saveData={saveData} edit={edit} unit={unit} />;
  if (!el.mobile && !el.tablet) return <CanvasElementVariant base={el} device="desktop" reducedMotion={reducedMotion} saveData={saveData} unit={unit} />;
  // tablet = πλάτος banner από @md έως @3xl (448–768px)· κάτω από @md το κινητό, πάνω ο υπολογιστής. Όποια συσκευή δεν έχει δική της θέση, παίρνει του υπολογιστή.
  return (
    <>
      {el.mobile && <div className="contents @md:hidden"><CanvasElementVariant base={el} device="mobile" reducedMotion={reducedMotion} saveData={saveData} unit={unit} /></div>}
      {el.tablet && <div className="hidden @md:contents @3xl:hidden"><CanvasElementVariant base={el} device="tablet" reducedMotion={reducedMotion} saveData={saveData} unit={unit} /></div>}
      <div className={el.mobile && el.tablet ? "hidden @3xl:contents" : el.tablet ? "contents @md:hidden @3xl:contents" : "hidden @md:contents"}><CanvasElementVariant base={el} device="desktop" reducedMotion={reducedMotion} saveData={saveData} unit={unit} /></div>
    </>
  );
}

/** Τα ελεύθερα στοιχεία ενός banner πάνω στο ίδιο το banner: ο γονιός πρέπει να είναι `relative` και `@container`. */
export function CanvasLayer({ canvas, edit, unit }: { canvas?: HeroCanvasElement[]; edit?: HeroEditCanvas; unit: number }) {
  const { reducedMotion, saveData } = useDevice();
  if (!canvas?.length) return null;
  return <>{canvas.slice().sort((a, b) => a.z - b.z).map((el) => <CanvasElement key={el.id} el={el} reducedMotion={reducedMotion} saveData={saveData} edit={edit} unit={unit} />)}</>;
}

/**
 * Πλακίδιο δεξιά του hero (πάνω ή κάτω) σχεδιασμένο στον καμβά: ίδια στοιχεία και ίδιος κώδικας με τη «Σχεδίαση» των
 * slides. Σταθερές αναλογίες (5:4, ή 5:2 το φαρδύ κάτω) και μεγέθη σε ποσοστό πλάτους → ό,τι στήνεται στη διαχείριση
 * φαίνεται ίδιο σε κάθε οθόνη. Αν η θέση είναι ψηλότερη, το σχέδιο κεντράρεται πάνω στο χρώμα φόντου του.
 */
export function HeroTileCanvas({ design, wide, edit }: { design: HeroTileDesign; /** κάτω δεξιά: φαρδύ 5:2 */ wide?: boolean; /** διαχείριση: το πλακίδιο γίνεται ο καμβάς */ edit?: HeroEditCanvas }) {
  const { reducedMotion, saveData } = useDevice();
  const bg = design.bgColor ? sx({ background: design.bgColor }) : null;
  const label = design.canvas.find((e) => e.kind === "text" || e.kind === "button")?.content || "Δες περισσότερα";
  return (
    <div className={`relative h-full grid content-center overflow-hidden rounded-lg shadow-[var(--shadow-card)] ${bg?.className ?? "bg-eu-navy-2"}`}>
      {bg?.node}
      <div data-canvas-stage onPointerDown={edit ? () => edit.onSelect(null) : undefined} onClickCapture={edit ? (e) => { if ((e.target as HTMLElement).closest("a")) e.preventDefault(); } : undefined} className={`[container-type:inline-size] relative isolate w-full ${edit ? "" : "overflow-clip"} ${wide ? "aspect-[5/2]" : "aspect-[5/4]"}`}>
        {design.canvas.slice().sort((a, b) => a.z - b.z).map((el) => <CanvasElement key={el.id} el={el} reducedMotion={reducedMotion} saveData={saveData} edit={edit} unit={TILE_W} />)}
      </div>
      {/* όλο το πλακίδιο σύνδεσμος: πάνω από τα στοιχεία, άρα τα δικά τους κουμπιά γίνονται διακοσμητικά */}
      {!edit && design.href && <Link href={design.href} aria-label={label} className="absolute inset-0 z-[300] rounded-lg focus-visible:outline-2 focus-visible:outline-eu-yellow" />}
    </div>
  );
}

export function CinematicHero({ slides, intervalMs: intervalProp, emblem, editCanvas }: { slides: HeroSlide[]; intervalMs?: number; /** σήμα καμπάνιας: στη θέση του αστεριού, στα slides χωρίς προϊόν */ emblem?: string; /** καρτέλα «Σχεδίαση»: το ίδιο hero γίνεται ο καμβάς — βλ. HeroEditCanvas */ editCanvas?: HeroEditCanvas }) {
  const { motion } = useSettings();
  const intervalMs = intervalProp ?? motion.hero.intervalMs;
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const { reducedMotion, saveData } = useDevice();
  const root = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLSpanElement>(null);
  const s = slides[i];
  const n = slides.length;
  const [changed, setChanged] = useState(false);
  // Only slides after the first one animate in (the first is static for LCP and never flickers).
  const anim = changed && !reducedMotion;
  // αρχική απόκρυψη ως κλάση (όχι style attribute — CSP)· το GSAP μετά γράφει opacity στο element.style, που υπερισχύει
  const hidden = anim ? "opacity-0" : "";
  const hid = (k: NonNullable<HeroSlide["hide"]>[number]) => !!s?.hide?.includes(k);
  const chars = sx({ "--chars": Math.max(6, ...s.title.map((l) => l.length)) });
  // απόχρωση kicker/κύριο κουμπί — χωρίς τιμή, το σταθερό κίτρινο branding (κλάση bg-eu-yellow)
  const accentSx = s.accentColor ? sx({ background: s.accentColor }) : null;

  const go = useCallback(
    (k: number) => {
      setChanged(true);
      setI(((k % n) + n) % n);
    },
    [n],
  );

  // Autoplay with progress line.
  useEffect(() => {
    const b = bar.current;
    if (paused || reducedMotion || n < 2) return;
    const tw = b ? gsap.fromTo(b, { scaleX: 0 }, { scaleX: 1, duration: intervalMs / 1000, ease: "none", onComplete: () => go(i + 1) }) : null;
    const t = tw ? null : setTimeout(() => go(i + 1), intervalMs);
    return () => {
      tw?.kill();
      if (t) clearTimeout(t);
    };
  }, [i, paused, reducedMotion, intervalMs, n, go]);

  // Entrance choreography on slide change: words rise, product slides in from the right.
  // Elements start hidden via the `opacity-0` class (no first-frame flash) and are always left visible.
  useLayoutEffect(() => {
    const el = root.current;
    if (!el || !anim) return;
    const words = el.querySelectorAll("[data-word]");
    const copy = el.querySelectorAll("[data-copy]");
    const product = el.querySelector("[data-product]");
    const backdrop = el.querySelector("[data-backdrop]");
    const tl = gsap.timeline();
    if (words.length) tl.fromTo(words, { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.55, ease: "power3.out", stagger: motion.hero.wordStagger, clearProps: "transform" }, 0);
    if (copy.length) tl.fromTo(copy, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.4, ease: "power2.out", stagger: 0.06, clearProps: "transform" }, 0.2);
    if (product) tl.fromTo(product, { opacity: 0, x: 50 }, { opacity: 1, x: 0, duration: 0.8, ease: "expo.out", clearProps: "transform" }, 0.1);
    if (backdrop) tl.fromTo(backdrop, { opacity: 0.5 }, { opacity: 1, duration: 0.9, ease: "power2.out" }, 0);
    return () => {
      tl.kill();
      // μόνο πραγματικά στοιχεία: άδεια NodeList μέσα στον πίνακα (slide με κρυμμένα σταθερά μέρη) έριχνε το gsap σε κάθε καρέ και κρέμαγε τη σελίδα
      const all = [...words, ...copy, product, backdrop].filter((x): x is Element => !!x);
      if (all.length) gsap.set(all, { opacity: 1, clearProps: "transform" });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i]);

  // Product parallax with the pointer (fine pointer only).
  useEffect(() => {
    const st = stage.current;
    if (!st || reducedMotion || window.matchMedia("(hover: none)").matches) return;
    const px = gsap.quickTo("[data-product-inner]", "x", { duration: 0.8, ease: "power3.out" });
    const py = gsap.quickTo("[data-product-inner]", "y", { duration: 0.8, ease: "power3.out" });
    const rot = gsap.quickTo("[data-product-inner]", "rotate", { duration: 0.8, ease: "power3.out" });
    const onMove = (e: PointerEvent) => {
      const r = st.getBoundingClientRect();
      const dx = (e.clientX - r.left) / r.width - 0.5;
      const dy = (e.clientY - r.top) / r.height - 0.5;
      px(dx * 26);
      py(dy * 18);
      rot(dx * 4);
    };
    const onLeave = () => {
      px(0);
      py(0);
      rot(0);
    };
    st.addEventListener("pointermove", onMove);
    st.addEventListener("pointerleave", onLeave);
    return () => {
      st.removeEventListener("pointermove", onMove);
      st.removeEventListener("pointerleave", onLeave);
    };
  }, [reducedMotion, i]);

  return (
    // overflow-clip, όχι hidden: το «hidden» αφήνει το slide να κυλήσει εσωτερικά (εστίαση με Tab, scrollIntoView) και κόβει τη φωτογραφία
    // edit mode (καρτέλα «Σχεδίαση»): κλικ στο φόντο αποεπιλέγει· τα links μέσα στο hero δεν πλοηγούν, για να μη φύγει η σελίδα της διαχείρισης
    <div ref={stage} onPointerDown={editCanvas ? () => editCanvas.onSelect(null) : undefined} onClickCapture={editCanvas ? (e) => { if ((e.target as HTMLElement).closest("a")) e.preventDefault(); } : undefined} className="[container-type:size] relative overflow-clip rounded-lg bg-eu-navy-2 h-[640px] @md:h-[480px] @lg:h-[500px] @xl:h-[540px] isolate" aria-roledescription="carousel" aria-label={c.kampanies}>
      {/* backdrop photos of ALL slides, stacked: each loads once and slides crossfade by opacity. (One keyed layer per
          slide used to unmount on every change and reload its photo — a navy flash between slides.) */}
      {slides.map((sl, k) => { const bg = sl.bgColor ? sx({ backgroundColor: sl.bgColor }) : null; return (
        <div key={`bd-${sl.id}`} data-backdrop={k === i ? "" : undefined} aria-hidden className={`absolute inset-0 transition-opacity duration-700 ease-out ${k === i ? "opacity-100" : "opacity-0"} ${bg?.className ?? ""}`}>
          {bg?.node}
          <HeroBackdrop s={sl} first={k === 0} />
          {k === i && sl.video && motion.hero.video && !reducedMotion && !saveData && (
            // Ambient loop, muted and decorative; the photo underneath is the poster and the fallback.
            <video src={sl.video} poster={sl.image} autoPlay muted loop playsInline preload="metadata" aria-hidden className="absolute inset-0 size-full object-cover opacity-35" />
          )}
        </div>
      ); })}
      {/* δικό του χρώμα φόντου: χωρίς το μπλε πέπλο, αλλιώς το χρώμα δεν θα φαινόταν */}
      {!slides[i]?.bgColor && <div className="absolute inset-0 eu-hero-veil" aria-hidden />}
      {/* the products of the other slides load ahead, with the same sizes, so the next slide finds them in the cache */}
      <div aria-hidden className="absolute size-px overflow-hidden opacity-0 pointer-events-none">
        {slides.map((sl, k) => (k !== i && sl.cutout ? <Image key={`pre-${sl.id}`} src={sl.cutout} alt="" fill sizes="(max-width: 1024px) 90vw, 640px" loading="eager" fetchPriority="low" unoptimized={sl.cutout.startsWith("http")} /> : null))}
      </div>
      {motion.hero.ambient && <span className="eu-ambient" aria-hidden />}
      {motion.hero.spotlight && <Spotlight />}
      {emblem
        ? !slides[i]?.cutout && <img src={emblem} alt="" className="pointer-events-none absolute right-[5%] top-1/2 -translate-y-1/2 w-[40%] max-h-[70%] object-contain hidden @lg:block" />
        : motion.hero.rays && <StarLight size={64} className="right-[12%] top-[10%] hidden @lg:block" />}

      <div ref={root} key={s.id} className="relative h-full grid grid-cols-1 content-start @lg:content-normal @lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] @lg:items-center">
        {/* text */}
        <div className="relative z-10 px-4 pt-4 @md:p-7 @lg:px-[5cqi] @lg:pt-[6cqh] @lg:pb-0 text-white max-w-[40rem] self-start">
          {accentSx?.node}
          {!hid("kicker") && <div data-copy className={`${hidden} inline-flex items-center gap-2 self-start ${accentSx ? accentSx.className : "bg-eu-yellow"} text-eu-navy font-extrabold text-[length:var(--fs-13)] tracking-wide px-2.5 py-1.5 rounded-sm mb-[3cqh]`}>{s.kicker}</div>}
          {chars.node}
          <h1 className={`${hid("title") ? "sr-only " : ""}m-0 font-heading font-extrabold text-[color:var(--hero-title,inherit)] [--col:150] @lg:[--col:82] ${s.price ? "text-[length:clamp(1.625rem,min(8cqi,8cqh,calc(var(--col)*0.72cqi/var(--chars))),3rem)]" : "text-[length:clamp(1.75rem,min(11cqi,12.5cqh,calc(var(--col)*1cqi/var(--chars))),5rem)]"} leading-[0.98] tracking-[-0.035em] mb-[3cqh] ${chars.className}`}>
            {s.title.map((line, k) => (
              <span key={k} className="block">
                {line.split(" ").map((w, j) => (
                  <span key={j} data-word className={`inline-block mr-[0.22em] last:mr-0 ${hidden}`}>
                    {w}
                  </span>
                ))}
              </span>
            ))}
          </h1>
          {hid("body") ? null : s.price ? (
            // τιμή μέσα στο μήνυμα (αίτημα 1/12: δυσδιάκριτη ως χάπι κάτω από το προϊόν)· η περιγραφή δίνει τη θέση της
            <div data-copy className={`mb-[3cqh] ${hidden}`}>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2 @lg:gap-x-4">
                <span className="font-heading font-extrabold leading-none tracking-[-0.03em] text-[color:var(--hero-title,inherit)] text-[length:clamp(2.5rem,min(13cqi,11cqh),4rem)]"><Price value={s.price} euroSmall /></span>
                {s.wasPrice && s.wasPrice > s.price ? (
                  <span className="flex flex-col items-start gap-1.5">
                    <s className="font-bold tabular-nums whitespace-nowrap text-[color:var(--hero-body,var(--color-eu-on-dark))] decoration-eu-red decoration-[3px] text-[length:clamp(1.125rem,min(5.5cqi,4cqh),1.375rem)]"><span className="sr-only">Αρχική τιμή </span>{priceLong(s.wasPrice)}</s>
                    <span className="rounded-md bg-eu-red text-white font-extrabold tabular-nums whitespace-nowrap px-2 py-1 leading-none text-[length:var(--fs-15)]">−{discountPct(s.price, s.wasPrice)}% · −{Math.round(s.wasPrice - s.price)}&nbsp;€</span>
                  </span>
                ) : null}
              </div>
              {instalmentLine(s.price) && <p className="m-0 mt-2 font-semibold text-[color:var(--hero-body,var(--color-eu-on-dark))] text-[length:var(--fs-15)]">ή <b className="text-white">{instalmentLine(s.price)}</b></p>}
            </div>
          ) : (
            <p data-copy className={`m-0 text-[color:var(--hero-body,var(--color-eu-on-dark))] text-[length:clamp(0.9375rem,3cqh,1.0625rem)] leading-[1.5] mb-[3.5cqh] max-w-[28em] line-clamp-2 ${hidden}`}>
              {s.body}
            </p>
          )}
          {!hid("buttons") && <div data-copy className={`flex flex-wrap gap-2 mb-[3cqh] ${hidden}`}>
            <Link href={s.primary.href} className={`group inline-flex items-center gap-2 rounded-full ${accentSx ? accentSx.className : "bg-eu-yellow hover:bg-eu-yellow-dark"} text-eu-navy font-extrabold text-[length:var(--fs-15)] px-5 py-2.5 min-h-11 whitespace-nowrap transition-colors`}>
              {s.primary.label} <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden />
            </Link>
            {s.secondary && (
              <Link href={s.secondary.href} className="rounded-full border-2 border-white/40 text-white font-bold text-[length:var(--fs-15)] px-4 py-2 min-h-11 hidden @md:inline-flex items-center whitespace-nowrap hover:border-white hover:bg-white/10 transition-colors">
                {s.secondary.label}
              </Link>
            )}
          </div>}
          {!hid("bullets") && <ul data-copy className={`hidden @6xl:flex flex-wrap gap-x-5 gap-y-1 m-0 p-0 list-none font-semibold text-[length:var(--fs-14)] text-eu-on-dark border-t border-white/15 pt-4 ${hidden}`}>
            {s.bullets.map((b, k) => (
              <li key={b} className="flex items-center gap-5">
                {k > 0 && (
                  <span className="text-eu-yellow" aria-hidden>
                    ·
                  </span>
                )}
                {b}
              </li>
            ))}
          </ul>}
        </div>

        {/* slide «άρθρο του blog»: η κάρτα του άρθρου στη θέση του προϊόντος, μέσα στο ίδιο πλαίσιο */}
        {s.article ? (
          <div data-product className={`${hidden} relative order-first mx-4 mt-4 h-[26cqh] @md:h-[26cqh] @md:mx-7 @md:mt-7 @lg:order-none @lg:absolute @lg:mx-0 @lg:mt-0 @lg:right-[3cqi] @lg:top-[8%] @lg:bottom-[13%] @lg:h-auto @lg:w-[42%]`}>
            <HeroArticleCard article={s.article} alt={s.alt} />
          </div>
        ) : null}

        {/* floating product */}
        {!s.article && s.cutout && (
          <div data-product className={`${hidden} relative order-first mx-4 mt-4 ${s.price ? "h-[30cqh] @md:h-[30cqh]" : "h-[42cqh] @md:h-[36cqh]"} @md:mx-7 @md:mt-7 flex items-center justify-center @lg:order-none @lg:absolute @lg:mx-0 @lg:mt-0 @lg:right-[2cqi] @lg:top-[4%] @lg:bottom-[11%] @lg:h-auto @lg:w-[47%]`}>
            <span className="eu-rays hidden @lg:block w-[140%] left-[-20%] top-[-20%]" aria-hidden />
            <Link href={s.productHref ?? s.primary.href} data-product-inner aria-label={s.alt} className="relative block w-full h-full eu-float">
              <Image src={s.cutout} alt="" fill sizes="(max-width: 1024px) 90vw, 640px" preload={i === 0} className="object-contain eu-cutout-shadow-dark" unoptimized={s.cutout.startsWith("http")} />
            </Link>
          </div>
        )}

        {/* ελεύθερα στοιχεία που πρόσθεσε ο διαχειριστής (Hero slides → Σχεδίαση) */}
        {/* ταξινόμηση κατά στρώση (z): χωρίς αυτήν, δύο στοιχεία με ίδιο z βγαίνουν με τη σειρά που μπήκαν στον πίνακα, όχι με τη σειρά «Μπροστά/Πίσω» */}
        {s.canvas?.slice().sort((a, b) => a.z - b.z).map((el) => <CanvasElement key={el.id} el={el} reducedMotion={reducedMotion} saveData={saveData} edit={editCanvas} />)}
      </div>

      {/* controls */}
      <div className="absolute bottom-4 left-4 right-4 @md:bottom-6 @md:left-7 @md:right-7 @lg:left-[5cqi] @lg:right-[2cqi] @lg:bottom-[4cqh] flex items-center justify-between gap-3 z-20">
        <div className="flex gap-2" role="tablist" aria-label={c.epilogi_diafaneias}>
          {slides.map((sl, k) => (
            <button key={sl.id} type="button" role="tab" aria-selected={k === i} aria-label={`Διαφάνεια ${k + 1}`} onClick={() => go(k)} className="group/dot relative w-10 h-11 flex items-center bg-transparent">
              <span className="relative block w-full h-[6px] rounded-full bg-white/30 overflow-hidden group-hover/dot:bg-white/50 transition-colors">
                {k === i && <span ref={bar} className="absolute inset-0 origin-left bg-eu-yellow scale-x-0" aria-hidden />}
                {k === i && reducedMotion && <span className="absolute inset-0 bg-eu-yellow" aria-hidden />}
              </span>
            </button>
          ))}
        </div>
        <button type="button" onClick={() => setPaused((p) => !p)} aria-pressed={paused} className="inline-flex items-center gap-1.5 rounded-full bg-eu-navy/70 backdrop-blur text-white font-semibold text-[length:var(--fs-13)] px-3 py-2 min-h-9 hover:bg-eu-navy">
          {paused ? <Play className="size-3" aria-hidden /> : <Pause className="size-3" aria-hidden />}
          <span>{paused ? "Συνέχεια" : "Παύση"}</span>
        </button>
      </div>
    </div>
  );
}
