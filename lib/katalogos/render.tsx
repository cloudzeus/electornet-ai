import type { ReactNode } from "react";
import { sx } from "@/components/ui/sx";
import { EnergyChip } from "@/components/commerce/EnergyChip";
import type { EnergyClass } from "@/lib/data/types";
import { CATALOG_SIZES, PRODUCT_BITS_DEFAULT, type CatEl, type CatPage, type CatalogSize, type CatBg, type ZoneItem } from "./model";

/**
 * Ο ΕΝΑΣ renderer σελίδας καταλόγου (απαίτηση §11): το ίδιο HTML βγαίνει στον editor (edit=true, με
 * data-cat-el για επιλογή/σύρσιμο), στη δημόσια προβολή και στην εκτύπωση PDF. Χωρίς style attributes (CSP) — sx().
 */

export type CatProduct = {
  id: string; brand: string; title: string; sku: string; href: string; image: string | null;
  price: number; wasPrice: number | null; energy: { cls: EnergyClass; fiche: string } | null;
  avail: string | null; desc?: string;
};

const eur = (v: number) => `${v.toLocaleString("el-GR", { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 })} €`;

function bgCss(bg: CatBg): string {
  const c = bg.color ?? "#ffffff";
  return bg.color2 ? `linear-gradient(165deg, ${c} 0%, ${bg.color2} 100%)` : c;
}

function Txt({ node: Tag, text, s }: { node: "div" | "p" | "h2" | "h3" | "h4" | "h5" | "h6"; text: string; s: { className: string; node: ReactNode } }) {
  return <Tag className={`m-0 whitespace-pre-wrap ${s.className}`}>{s.node}{text}</Tag>;
}

const PRICE_PX = { s: 15, m: 19, l: 26, xl: 34 } as const;

function ProductCard({ it, p }: { it: Extract<ZoneItem, { type: "product" }>; p: CatProduct | undefined }) {
  const show = it.show ?? PRODUCT_BITS_DEFAULT;
  const card = sx({ background: it.bg ?? "#ffffff", borderRadius: it.radius ?? 10, border: "1px solid #e5e7ee", display: "flex", flexDirection: it.layout === "h" ? "row" : "column", gap: 8, padding: 10, minWidth: 0, position: "relative", alignItems: it.layout === "h" ? "center" : "stretch", flex: 1 });
  if (!p) return <div className={card.className}>{card.node}<span className="text-[13px] font-bold text-eu-red p-2">Το προϊόν δεν βρέθηκε — διάλεξε άλλο.</span></div>;
  const img = it.imageUrl ?? p.image;
  const pct = show.discount && p.wasPrice && p.wasPrice > p.price ? Math.round((1 - p.price / p.wasPrice) * 100) : 0;
  const imgBox = sx({ background: "linear-gradient(160deg,#f7f8fb,#edf0f6)", borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden", ...(it.layout === "h" ? { width: "38%", alignSelf: "stretch", minHeight: 90 } : { height: 110 }) });
  const price = sx({ fontSize: PRICE_PX[it.priceSize ?? "m"], fontWeight: 800, color: it.priceColor ?? "#122a58", letterSpacing: "-0.01em", lineHeight: 1 });
  const body = sx({ display: "flex", flexDirection: "column", gap: 4, minWidth: 0, flex: 1 });
  return (
    <div className={card.className}>
      {card.node}
      {show.energy && p.energy && <span className="absolute top-2 right-2 inline-flex"><EnergyChip cls={p.energy.cls} fiche={p.energy.fiche} compact /></span>}
      {show.image && (
        <div className={imgBox.className}>
          {imgBox.node}
          {/* eslint-disable-next-line @next/next/no-img-element -- σταθερό μέγεθος σελίδας, ίδιο HTML και στο PDF */}
          {img ? <img src={img} alt={p.title} loading="lazy" className="max-w-full max-h-full object-contain" /> : <span className="text-eu-muted text-[12px]">χωρίς φωτογραφία</span>}
        </div>
      )}
      <div className={body.className}>
        {body.node}
        {show.brand && <span className="text-[10px] font-extrabold tracking-[0.08em] uppercase text-eu-muted">{p.brand}</span>}
        {show.title && <span className="text-[13px] font-bold leading-snug text-eu-ink">{p.title}</span>}
        {show.sku && <span className="text-[11px] text-eu-muted">SKU {p.sku}</span>}
        {show.desc && p.desc && <span className="text-[11.5px] leading-snug text-eu-ink-3 line-clamp-3">{p.desc}</span>}
        {(show.price || (show.was && p.wasPrice) || pct > 0) && (
          <span className="mt-auto flex items-baseline gap-2 flex-wrap">
            {show.was && p.wasPrice && p.wasPrice > p.price ? <s className="text-[12px] text-eu-muted">{eur(p.wasPrice)}</s> : null}
            {show.price && <b className={price.className}>{price.node}{eur(p.price)}</b>}
            {pct > 0 && <span className="text-[10.5px] font-extrabold text-white bg-eu-red rounded px-1 py-0.5">-{pct}%</span>}
          </span>
        )}
        {show.availability && p.avail && <span className="text-[11px] font-semibold text-eu-green">{p.avail}</span>}
        {(show.view || show.cart) && (
          <span className="flex gap-1.5 mt-1">
            {show.view && <a href={p.href} className="flex-1 text-center text-[11.5px] font-extrabold text-eu-navy border border-eu-navy rounded-lg px-2 py-1.5 no-underline">Δες το</a>}
            {show.cart && <a href={p.href} className="flex-1 text-center text-[11.5px] font-extrabold text-eu-navy bg-eu-yellow rounded-lg px-2 py-1.5 no-underline">Στο καλάθι</a>}
          </span>
        )}
      </div>
    </div>
  );
}

function ZoneItemView({ it, products }: { it: ZoneItem; products: Record<string, CatProduct> }) {
  switch (it.type) {
    case "heading": {
      const s = sx({ fontSize: it.size ?? 28, fontWeight: it.weight ?? 800, color: it.color ?? "#122a58", textAlign: it.align, lineHeight: it.lh ?? 1.15, letterSpacing: it.ls ? `${it.ls / 100}em` : undefined });
      return <Txt node={`h${it.level}` as "h3"} text={it.text} s={s} />;
    }
    case "text": {
      const s = sx({ fontSize: it.size ?? 14, fontWeight: it.weight ?? 400, color: it.color ?? "#2b2b2b", textAlign: it.align, lineHeight: it.lh ?? 1.45 });
      return <Txt node="p" text={it.text} s={s} />;
    }
    case "image": {
      const s = sx({ height: it.h ?? 160, borderRadius: it.radius ?? 0, objectFit: it.fit ?? "contain", width: "100%", opacity: it.opacity, display: "block" });
      // eslint-disable-next-line @next/next/no-img-element -- renderer σελίδας καταλόγου (και PDF)
      const img = <img src={it.url} alt={it.alt ?? ""} loading="lazy" className={s.className} />;
      return <>{s.node}{it.href ? <a href={it.href}>{img}</a> : img}</>;
    }
    case "button": {
      const wrap = sx({ textAlign: it.align ?? "left" });
      const s = sx({
        display: "inline-block", fontSize: it.size ?? 14, fontWeight: 800, textDecoration: it.kind === "link" ? "underline" : "none",
        color: it.color ?? "#122a58", background: it.kind === "link" ? "transparent" : it.bg ?? "#f1c400",
        borderRadius: it.radius ?? 10, padding: it.kind === "link" ? "2px 0" : "9px 16px",
      });
      return <div className={wrap.className}>{wrap.node}{s.node}<a href={it.href || "#"} {...(it.newTab ? { target: "_blank", rel: "noopener" } : {})} className={s.className}>{it.label}</a></div>;
    }
    case "product":
      return <ProductCard it={it} p={products[it.productId]} />;
    case "divider": {
      const s = sx({ height: it.thickness ?? 1, background: it.color ?? "#e2e2e2", border: 0, width: "100%", margin: 0 });
      return <>{s.node}<hr className={s.className} /></>;
    }
    case "spacer": {
      const s = sx({ height: it.size ?? 16, flex: "none" });
      return <div aria-hidden className={s.className}>{s.node}</div>;
    }
  }
}

/** Κοινές σκιές στοιχείων: 0=καμία, 1=απαλή, 2=μέτρια, 3=έντονη. */
const EL_SHADOWS = ["none", "0 2px 10px rgba(13,24,48,.16)", "0 8px 24px rgba(13,24,48,.22)", "0 16px 44px rgba(13,24,48,.32)"] as const;

function ElView({ el, products, edit }: { el: CatEl; products: Record<string, CatProduct>; edit: boolean }) {
  const radius = "radius" in el && el.radius ? (el.type === "shape" && el.shape === "circle" ? "50%" : el.radius) : undefined;
  const wrap = sx({
    position: "absolute", left: el.x, top: el.y, width: el.w, height: el.h,
    transform: el.rot ? `rotate(${el.rot}deg)` : undefined, opacity: el.opacity,
    boxShadow: el.shadow ? EL_SHADOWS[el.shadow] : undefined,
    border: el.borderColor ? `${el.borderW ?? 2}px solid ${el.borderColor}` : undefined,
    borderRadius: el.shadow || el.borderColor ? radius : undefined,
  });
  const attrs = edit ? { "data-cat-el": el.id } : {};
  let body: ReactNode = null;
  if (el.type === "image") {
    const s = sx({ width: "100%", height: "100%", objectFit: el.fit ?? "contain", borderRadius: el.radius ?? 0, display: "block", transform: el.flip ? "scaleX(-1)" : undefined });
    // eslint-disable-next-line @next/next/no-img-element -- renderer σελίδας καταλόγου (και PDF)
    const img = <img src={el.url} alt={el.alt ?? ""} loading="lazy" className={s.className} />;
    body = <>{s.node}{el.href && !edit ? <a href={el.href}>{img}</a> : img}</>;
  } else if (el.type === "shape") {
    const s = sx({ width: "100%", height: "100%", background: el.fill, borderRadius: el.shape === "circle" ? "50%" : el.radius ?? 0 });
    body = <div className={s.className}>{s.node}</div>;
  } else if (el.type === "text") {
    const s = sx({ fontSize: el.size, fontWeight: el.weight ?? 700, color: el.color ?? "#122a58", textAlign: el.align, lineHeight: el.lh ?? 1.15, letterSpacing: el.ls ? `${el.ls / 100}em` : undefined, background: el.bg, padding: el.pad || undefined, borderRadius: el.radius || undefined, ...(el.bg ? { minHeight: "100%" } : {}) });
    body = <Txt node="div" text={el.text} s={s} />;
  } else if (el.type === "zone") {
    const z = sx({
      width: "100%", height: "100%", background: el.bg ?? "transparent", borderRadius: el.radius ?? 12,
      border: el.border ? `1.5px solid ${el.border}` : undefined, padding: el.pad ?? 14, overflow: "hidden",
      display: el.layout === "grid" ? "grid" : "flex", gap: el.gap ?? 12,
      ...(el.layout === "grid" ? { gridTemplateColumns: `repeat(${el.cols ?? 2}, minmax(0, 1fr))`, alignContent: "start" } : { flexDirection: el.layout === "h" ? "row" : "column" }),
    });
    body = (
      <div className={z.className}>
        {z.node}
        {el.items.map((it) => <ZoneItemView key={it.id} it={it} products={products} />)}
        {edit && !el.items.length && <span className="text-[12px] font-bold text-eu-muted self-center justify-self-center m-auto">Κενή ζώνη — πρόσθεσε περιεχόμενο από δεξιά</span>}
      </div>
    );
  }
  return <div {...attrs} className={wrap.className}>{wrap.node}{body}</div>;
}

/** Μία σελίδα καταλόγου σε λογικό μέγεθος (CATALOG_SIZES). Η κλίμακα είναι ευθύνη αυτού που την δείχνει. */
export function CatalogPageView({ page, size, products, edit = false }: { page: CatPage; size: CatalogSize; products: Record<string, CatProduct>; edit?: boolean }) {
  const S = CATALOG_SIZES[size];
  const root = sx({ width: S.w, height: S.h, position: "relative", overflow: "hidden", background: bgCss(page.bg), flex: "none" });
  const im = page.bg.image ? sx({ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: page.bg.fit ?? "cover", objectPosition: `${page.bg.posX ?? 50}% ${page.bg.posY ?? 50}%`, opacity: page.bg.opacity ?? 1 }) : null;
  return (
    <div className={`cat-page ${root.className}`} data-cat-page={page.id}>
      {root.node}
      {/* eslint-disable-next-line @next/next/no-img-element -- φόντο σελίδας καταλόγου */}
      {page.bg.image && im && <>{im.node}<img src={page.bg.image} alt="" className={im.className} /></>}
      {page.els.map((el) => <ElView key={el.id} el={el} products={products} edit={edit} />)}
    </div>
  );
}
