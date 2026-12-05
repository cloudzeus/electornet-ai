import Link from "next/link";
import { List } from "lucide-react";
import { headings, pathOf } from "@/lib/blog/model";
import type { BlogCard, BlogCat, BlogPostFull } from "@/lib/blog/store";
import type { Product } from "@/lib/data/types";
import { PageZone, zoneShows } from "@/components/site/PageZone";
import { StickySidebar } from "@/components/fluid/StickySidebar";
import { BlogBody, HeaderMedia } from "./BlogBody";
import { PostCard } from "./PostCard";
import { fmtDate } from "./preview";

const ZONES = "blog-arthro";
type Props = { post: BlogPostFull; cats: BlogCat[]; products: Map<string, Product>; related: BlogCard[]; preview: boolean };

export function AuthorFace({ photo, name, className = "size-11" }: { photo: string | null; name: string; className?: string }) {
  return photo
    // eslint-disable-next-line @next/next/no-img-element -- μικρή φωτογραφία συγγραφέα
    ? <img src={photo} alt="" loading="lazy" className={`${className} shrink-0 rounded-full object-cover bg-eu-surface`} />
    : <span aria-hidden className={`${className} shrink-0 rounded-full bg-eu-chip text-eu-navy grid place-items-center font-heading font-extrabold`}>{name.trim().slice(0, 1).toLocaleUpperCase("el")}</span>;
}

/** Κατηγορία (με τη διαδρομή της) πάνω από τον τίτλο. */
function Kicker({ post, cats, center }: { post: BlogPostFull; cats: BlogCat[]; center?: boolean }) {
  const path = pathOf(cats, post.categoryId).filter((c) => c.visible);
  if (!path.length) return null;
  return <div className={`flex flex-wrap gap-x-1.5 font-bold text-eu-blue text-[length:var(--fs-15)] ${center ? "justify-center" : ""}`}>{path.map((c, i) => <span key={c.id}>{i > 0 && <span aria-hidden className="text-eu-muted-3 mr-1.5">›</span>}<Link href={`/blog/k/${c.slug}`} className="hover:underline">{c.name}</Link></span>)}</div>;
}

function Byline({ post, center }: { post: BlogPostFull; center?: boolean }) {
  const a = post.author;
  const date = post.publishAt ?? post.createdAt;
  return (
    <div className={`flex flex-wrap items-center gap-x-3 gap-y-2 text-eu-muted text-[length:var(--fs-15)] ${center ? "justify-center" : ""}`}>
      {a && <Link href={`/blog/syggrafeas/${a.slug}`} className="inline-flex items-center gap-2.5 min-h-11 text-eu-ink font-bold hover:text-eu-blue"><AuthorFace photo={a.photo} name={a.name} className="size-10" />{a.name}</Link>}
      {/* Ημερομηνία και χρόνος ανάγνωσης μένουν μαζί, για να μην κρέμεται τελεία στο τέλος της γραμμής στο κινητό. */}
      <span className="whitespace-nowrap"><time dateTime={date.toISOString()}>{fmtDate(date)}</time><span aria-hidden className="mx-2">·</span>{post.minutes}′ ανάγνωση</span>
    </div>
  );
}

function AuthorBox({ post }: { post: BlogPostFull }) {
  const a = post.author;
  if (!a) return null;
  return (
    <aside aria-label="Ο συγγραφέας" className="rounded-2xl bg-eu-surface p-5 flex gap-4 items-start">
      <AuthorFace photo={a.photo} name={a.name} className="size-16 text-[length:var(--fs-24)]" />
      <div className="grid gap-1 min-w-0">
        <span className="text-eu-muted text-[length:var(--fs-14)]">Το έγραψε</span>
        <Link href={`/blog/syggrafeas/${a.slug}`} className="font-heading font-bold text-eu-ink text-[length:var(--fs-18)] hover:text-eu-blue">{a.name}</Link>
        {a.role && <span className="text-eu-ink-2 font-bold text-[length:var(--fs-15)]">{a.role}</span>}
        {a.bio && <p className="m-0 mt-1 text-eu-ink-2 text-[length:var(--fs-15)] leading-relaxed">{a.bio}</p>}
      </div>
    </aside>
  );
}

function Related({ related }: { related: BlogCard[] }) {
  if (!related.length) return null;
  return (
    <section aria-labelledby="blog-more" className="eu-canvas eu-gutter pt-12 pb-12">
      <div className="flex flex-wrap items-baseline justify-between gap-3 mb-5">
        <h2 id="blog-more" className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-26)] leading-tight">Διάβασε ακόμη</h2>
        <Link href="/blog" className="font-bold text-eu-blue text-[length:var(--fs-15)] hover:underline min-h-11 inline-flex items-center">Όλα τα άρθρα</Link>
      </div>
      <ul className="m-0 p-0 list-none grid grid-cols-1 @2xl:grid-cols-2 @5xl:grid-cols-3 gap-6">{related.map((p) => <li key={p.id} className="min-w-0"><PostCard post={p} as="h3" /></li>)}</ul>
    </section>
  );
}

/** Πρότυπο «Περιοδικό»: τίτλος στο κέντρο, φαρδιά εικόνα, κείμενο σε στενή στήλη· φωτογραφίες και video βγαίνουν πιο φαρδιά. */
export function ArticleMagazine({ post, cats, products, related, preview }: Props) {
  return (
    <>
      <article className="@container/art">
        <div className="eu-canvas eu-gutter pb-8 grid gap-8">
          <header className="max-w-[820px] mx-auto text-center grid gap-4 pt-2">
            <Kicker post={post} cats={cats} center />
            <h1 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-44)] leading-[1.08] tracking-[-0.02em] text-balance">{post.title}</h1>
            {post.excerpt && <p className="m-0 text-eu-ink-2 text-[length:var(--fs-19)] leading-relaxed text-pretty">{post.excerpt}</p>}
            <Byline post={post} center />
          </header>
          <HeaderMedia header={post.header} title={post.title} tall="aspect-[16/10] @3xl:aspect-[21/9]" />
        </div>
        <PageZone page={ZONES} zone="top" preview={preview} />
        <div className="eu-canvas eu-gutter">
          <div className="@container max-w-[720px] mx-auto grid grid-cols-1 gap-7">
            <BlogBody body={post.body} products={products} title={post.title} wide="@5xl/art:-mx-28" />
            <PageZone page={ZONES} zone="after" preview={preview} />
            <AuthorBox post={post} />
          </div>
        </div>
      </article>
      <Related related={related} />
      <PageZone page={ZONES} zone="bottom" preview={preview} />
    </>
  );
}

/** Πρότυπο «Με στήλη»: τίτλος αριστερά, κείμενο και δίπλα στήλη με περιεχόμενα, συγγραφέα και ζώνη banner που μένει στην οθόνη. */
export async function ArticleSidebar({ post, cats, products, related, preview }: Props) {
  const toc = headings(post.body);
  // Χωρίς «Περιεχόμενα» και χωρίς banner, η στήλη θα είχε μόνο το όνομα του συγγραφέα (υπάρχει και κάτω από το κείμενο):
  // τότε δεν μπαίνει καθόλου και φωτογραφίες, video και προϊόντα παίρνουν όλο το πλάτος· το κείμενο μένει σε μήκος γραμμής που διαβάζεται.
  const side = toc.length > 1 || (await zoneShows(ZONES, "aside", preview));
  const measure = side ? "" : "max-w-[900px]";
  const contents = (id: string) => toc.length > 1 && (
    <nav aria-labelledby={id}>
      <ol className="m-0 p-0 list-none grid border-l-2 border-eu-line">
        {toc.map((h) => <li key={h.id}><a href={`#${h.id}`} className="block -ml-0.5 border-l-2 border-transparent pl-3.5 py-2 text-eu-ink-2 text-[length:var(--fs-15)] leading-snug hover:border-eu-blue hover:text-eu-blue">{h.text}</a></li>)}
      </ol>
    </nav>
  );
  return (
    <>
      <article className="@container/art">
        <div className="eu-canvas eu-gutter pb-8 grid gap-6">
          <header className="max-w-[900px] grid gap-3.5 pt-2">
            <Kicker post={post} cats={cats} />
            <h1 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-36)] leading-[1.1] tracking-[-0.02em] text-balance">{post.title}</h1>
            {post.excerpt && <p className="m-0 text-eu-ink-2 text-[length:var(--fs-18)] leading-relaxed text-pretty">{post.excerpt}</p>}
            <Byline post={post} />
          </header>
          <HeaderMedia header={post.header} title={post.title} tall="aspect-[16/10] @3xl:aspect-[5/2]" />
        </div>
        <PageZone page={ZONES} zone="top" preview={preview} />
        <div className={`eu-canvas eu-gutter ${side ? "grid grid-cols-1 @5xl:grid-cols-[minmax(0,1fr)_320px] gap-x-12 gap-y-8 items-stretch" : ""}`}>
          <div className={`@container min-w-0 grid grid-cols-1 gap-7 content-start ${side ? "max-w-[780px]" : ""}`}>
            {toc.length > 1 && (
              <details className="@5xl/art:hidden rounded-2xl bg-eu-surface px-4 group">
                <summary id="toc-m" className="flex items-center gap-2 min-h-12 cursor-pointer font-bold text-eu-ink text-[length:var(--fs-16)] list-none [&::-webkit-details-marker]:hidden"><List className="size-5 text-eu-blue" aria-hidden />Σε αυτό το άρθρο<span className="ml-auto text-eu-muted text-[length:var(--fs-14)] font-normal">{toc.length} ενότητες</span></summary>
                <div className="pb-4">{contents("toc-m")}</div>
              </details>
            )}
            <BlogBody body={post.body} products={products} title={post.title} measure={measure} />
            <PageZone page={ZONES} zone="after" preview={preview} />
            <PageZone page={ZONES} zone="aside" preview={preview} copy className="@5xl/art:hidden" />
            <div className={measure}><AuthorBox post={post} /></div>
          </div>
          {side && <StickySidebar className="hidden @5xl:block min-w-0">
            <div className="grid gap-6">
              {toc.length > 1 && <div className="grid gap-3"><h2 id="toc-d" className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-16)]">Σε αυτό το άρθρο</h2>{contents("toc-d")}</div>}
              {post.author && (
                <Link href={`/blog/syggrafeas/${post.author.slug}`} className="flex items-center gap-3 rounded-2xl border border-eu-line p-3.5 hover:border-eu-blue">
                  <AuthorFace photo={post.author.photo} name={post.author.name} className="size-12 text-[length:var(--fs-18)]" />
                  <span className="grid min-w-0"><b className="text-eu-ink text-[length:var(--fs-15)] truncate">{post.author.name}</b>{post.author.role && <span className="text-eu-muted text-[length:var(--fs-14)] truncate">{post.author.role}</span>}</span>
                </Link>
              )}
              <PageZone page={ZONES} zone="aside" preview={preview} />
            </div>
          </StickySidebar>}
        </div>
      </article>
      <Related related={related} />
      <PageZone page={ZONES} zone="bottom" preview={preview} />
    </>
  );
}
