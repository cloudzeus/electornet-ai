import Link from "next/link";
import type { ReactNode } from "react";
import { docText, type BlogBlock, type BlogHeader, type BlogImage, type BlogVideo, type RichNode } from "@/lib/blog/model";
import type { Product } from "@/lib/data/types";
import { ProductRail } from "@/components/pdp/ProductRail";
import { BlogVideoPlayer } from "./BlogVideoPlayer";
import { GalleryMore } from "./HeaderGallery";
import { Pic } from "./Pic";

/** Κείμενο του κειμενογράφου (JSON) σε στοιχεία React — ποτέ ως HTML. Οι τίτλοι επιπέδου 2 παίρνουν id για τα «Περιεχόμενα». */
function rich(n: RichNode, key: number, ctx: { h: number }): ReactNode {
  const kids = () => (n.content ?? []).map((c, i) => rich(c, i, ctx));
  switch (n.type) {
    case "text": {
      let out: ReactNode = n.text ?? "";
      for (const m of n.marks ?? []) {
        const href = m.type === "link" ? String(m.attrs?.href ?? "") : "";
        out = m.type === "bold" ? <strong className="font-bold text-eu-ink">{out}</strong> : m.type === "italic" ? <em>{out}</em>
          : href.startsWith("/") ? <Link href={href} className="text-eu-blue underline underline-offset-2 hover:text-eu-navy">{out}</Link>
          : href ? <a href={href} target="_blank" rel="noopener noreferrer" className="text-eu-blue underline underline-offset-2 hover:text-eu-navy">{out}</a> : out;
      }
      return <span key={key}>{out}</span>;
    }
    case "hardBreak": return <br key={key} />;
    case "paragraph": return n.content?.length ? <p key={key} className="m-0 text-eu-ink-2 text-[length:var(--fs-17)] leading-[1.75]">{kids()}</p> : null;
    case "heading":
      if (!docText(n).trim()) return null;
      return n.attrs?.level === 3
        ? <h3 key={key} className="m-0 mt-2 font-heading font-bold text-eu-ink text-[length:var(--fs-20)] leading-snug">{kids()}</h3>
        : <h2 key={key} id={`enotita-${++ctx.h}`} className="m-0 mt-4 font-heading font-bold text-eu-ink text-[length:var(--fs-26)] leading-tight tracking-[-0.01em] scroll-mt-28">{kids()}</h2>;
    case "bulletList": return <ul key={key} className="m-0 pl-6 list-disc grid gap-1.5 marker:text-eu-blue">{kids()}</ul>;
    case "orderedList": return <ol key={key} className="m-0 pl-6 list-decimal grid gap-1.5 marker:text-eu-blue marker:font-bold">{kids()}</ol>;
    case "listItem": return <li key={key} className="pl-1 [&>p]:m-0">{kids()}</li>;
    case "blockquote": return <blockquote key={key} className="m-0 border-l-4 border-eu-blue pl-4 grid gap-2 [&>p]:text-eu-ink-3">{kids()}</blockquote>;
    default: return null;
  }
}

function Figure({ im, frame, sizes, priority }: { im: BlogImage; frame: string; sizes: string; priority?: boolean }) {
  return (
    <figure className="m-0 grid gap-2 min-w-0">
      <div className={`relative rounded-2xl overflow-hidden bg-eu-surface ${frame}`}><Pic src={im.src} alt={im.alt} sizes={sizes} priority={priority} /></div>
      {im.caption && <figcaption className="text-eu-muted text-[length:var(--fs-14)] leading-snug">{im.caption}</figcaption>}
    </figure>
  );
}

function VideoFigure({ v, title }: { v: BlogVideo; title: string }) {
  return (
    <figure className="m-0 grid gap-2 min-w-0">
      <BlogVideoPlayer video={v} title={v.caption || title} />
      {v.caption && <figcaption className="text-eu-muted text-[length:var(--fs-14)] leading-snug">{v.caption}</figcaption>}
    </figure>
  );
}

function Photos({ b }: { b: Extract<BlogBlock, { type: "photos" }> }) {
  const im = b.images;
  if (b.layout === "pair") return <div className="grid grid-cols-1 @md:grid-cols-2 gap-4">{im.map((x, i) => <Figure key={i} im={x} frame="aspect-[4/3]" sizes="(max-width: 640px) 100vw, 480px" />)}</div>;
  if (b.layout === "grid") return <div className="grid grid-cols-2 @2xl:grid-cols-3 gap-3">{im.map((x, i) => <Figure key={i} im={x} frame="aspect-square" sizes="(max-width: 640px) 50vw, 320px" />)}</div>;
  if (b.layout === "mosaic" && im.length >= 3) {
    // Οι φωτογραφίες μετά την τρίτη γεμίζουν ολόκληρη σειρά, για να μη μένει κενό κελί.
    const rest = im.slice(3);
    const cols = rest.length === 1 ? "grid-cols-1" : rest.length % 3 === 0 ? "grid-cols-2 @2xl:grid-cols-3 [&>*:last-child:nth-child(odd)]:col-span-2 @2xl:[&>*:last-child:nth-child(odd)]:col-span-1" : "grid-cols-2";
    return (
      <div className="grid gap-3">
        <div className="grid grid-cols-2 @2xl:grid-cols-3 gap-3">
          <div className="col-span-2 @2xl:row-span-2 @2xl:[&>figure]:h-full"><Figure im={im[0]} frame="aspect-[4/3] @2xl:aspect-auto @2xl:h-full @2xl:min-h-[20rem]" sizes="(max-width: 640px) 100vw, 640px" /></div>
          {im.slice(1, 3).map((x, i) => <Figure key={i} im={x} frame="aspect-[4/3]" sizes="(max-width: 640px) 50vw, 320px" />)}
        </div>
        {rest.length > 0 && <div className={`grid gap-3 ${cols}`}>{rest.map((x, i) => <Figure key={i} im={x} frame={rest.length === 1 ? "aspect-[5/2]" : "aspect-[3/2]"} sizes="(max-width: 640px) 50vw, 480px" />)}</div>}
      </div>
    );
  }
  return <div className="grid gap-4">{im.map((x, i) => <Figure key={i} im={x} frame="aspect-[3/2]" sizes="(max-width: 960px) 100vw, 944px" />)}</div>;
}

/**
 * Οι ενότητες του άρθρου με τη σειρά τους. `wide`: κλάση για ό,τι «βγαίνει» από τη στήλη του κειμένου (φωτογραφίες, video,
 * προϊόντα) στο πρότυπο «Περιοδικό»· στο «Με στήλη» μένουν όλα στο πλάτος της στήλης. `measure`: όριο πλάτους για κείμενο και
 * παράθεμα, όταν η στήλη είναι πιο φαρδιά από όσο διαβάζεται άνετα μια γραμμή.
 */
export function BlogBody({ body, products, title, wide = "", measure = "" }: { body: BlogBlock[]; products: Map<string, Product>; title: string; wide?: string; measure?: string }) {
  const ctx = { h: 0 };
  const text = (b: Extract<BlogBlock, { type: "text" }>) => <div className="grid gap-4 min-w-0 content-start">{(b.doc.content ?? []).map((n, i) => rich(n, i, ctx))}</div>;
  const out: ReactNode[] = [];
  for (let i = 0; i < body.length; i++) {
    const b = body[i], next = body[i + 1];
    if (b.type === "text") out.push(<div key={b.id} className={measure}>{text(b)}</div>);
    else if (b.type === "photos" && b.images.length) {
      // «Δίπλα στο κείμενο»: η πρώτη φωτογραφία δεξιά από την ενότητα κειμένου που ακολουθεί (σε κινητό από πάνω της)
      if (b.layout === "aside" && next?.type === "text") {
        out.push(<div key={b.id} className={`grid grid-cols-1 @2xl:grid-cols-[minmax(0,1fr)_42%] gap-6 items-start ${wide}`}><div className="@2xl:order-2"><Figure im={b.images[0]} frame="aspect-[4/5]" sizes="(max-width: 768px) 100vw, 400px" /></div>{text(next)}</div>);
        i++;
      } else out.push(<div key={b.id} className={`@container ${wide}`}><Photos b={b} /></div>);
    } else if (b.type === "video" && b.src) out.push(<div key={b.id} className={`@container ${wide}`}><VideoFigure v={b} title={title} /></div>);
    else if (b.type === "quote" && b.text.trim()) out.push(
      <figure key={b.id} className={`m-0 my-2 border-l-4 border-eu-blue pl-5 grid gap-2 ${measure}`}>
        <blockquote className="m-0 font-heading font-bold text-eu-navy text-[length:var(--fs-24)] leading-snug">{b.text}</blockquote>
        {b.by && <figcaption className="text-eu-muted text-[length:var(--fs-15)]">{b.by}</figcaption>}
      </figure>);
    else if (b.type === "products") {
      const list = b.productIds.flatMap((id) => products.get(id) ?? []);
      if (list.length) out.push(<div key={b.id} className={`min-w-0 ${wide}`}><ProductRail title={b.title || "Προϊόντα του άρθρου"} products={list} /></div>);
    }
  }
  return <>{out}</>;
}

/** Η κεφαλίδα του άρθρου: μία φωτογραφία, gallery (μωσαϊκό με «+Ν φωτογραφίες») ή video. `tall`: χαμηλό, φαρδύ κάδρο. */
export function HeaderMedia({ header, title, tall }: { header: BlogHeader; title: string; tall: string }) {
  if (header.kind === "video" && header.video) return <div className="@container w-full max-w-[1100px] mx-auto"><VideoFigure v={header.video} title={title} /></div>;
  const im = header.images;
  if (!im.length) return null;
  if (header.kind === "gallery" && im.length >= 3) return (
    <div className="relative grid grid-cols-2 @3xl:grid-cols-[2fr_1fr] @3xl:grid-rows-2 gap-2 @3xl:gap-3 @3xl:h-[30rem]">
      <div className="relative col-span-2 @3xl:col-span-1 @3xl:row-span-2 aspect-[16/10] @3xl:aspect-auto rounded-2xl overflow-hidden bg-eu-surface"><Pic src={im[0].src} alt={im[0].alt} sizes="(max-width: 960px) 100vw, 900px" priority /></div>
      {im.slice(1, 3).map((x, i) => <div key={i} className="relative aspect-[4/3] @3xl:aspect-auto rounded-2xl overflow-hidden bg-eu-surface"><Pic src={x.src} alt={x.alt} sizes="(max-width: 960px) 50vw, 450px" /></div>)}
      <GalleryMore images={im} from={3} />
    </div>
  );
  if (header.kind === "gallery" && im.length === 2) return <div className="grid grid-cols-1 @xl:grid-cols-2 gap-3">{im.map((x, i) => <div key={i} className="relative aspect-[4/3] rounded-2xl overflow-hidden bg-eu-surface"><Pic src={x.src} alt={x.alt} sizes="(max-width: 640px) 100vw, 680px" priority={i === 0} /></div>)}</div>;
  return <div className={`relative rounded-2xl overflow-hidden bg-eu-surface ${tall}`}><Pic src={im[0].src} alt={im[0].alt} sizes="(max-width: 1360px) 100vw, 1308px" priority /></div>;
}
