import { BRAND, abs, esc, emailImg, money, renderEmail, type Block as EmailBlock, type EmailCtx } from "../email/layout-core";
import type { Block } from "./core";
import { bgCss, fontStack, googleFonts, isDark, labelOn, typo, type BlockStyle, type Role } from "./style";

/**
 * Απόδοση του newsletter προσφοράς σε τελικό HTML + απλό κείμενο.
 * Καθαρή συνάρτηση: το ctx και τα προϊόντα περνούν ως όρισμα (καμία ανάγνωση ρυθμίσεων/βάσης) — την τρέχει και ο designer
 * στον browser για κάθε ζώνη (`renderZone`). Το κέλυφος και το υποσέλιδο έρχονται από το `renderEmail` του email design system.
 * Κάθε ζώνη πιάνει όλο το πλάτος της κάρτας (φόντο / εικόνα φόντου ως τις άκρες) με δικό της εσωτερικό περιθώριο.
 */
export type NewsletterProduct = { title: string; brand: string; image: string | null; href: string; price: number; listPrice: number | null };

export interface RenderNewsletterInput {
  subject: string;
  preheader: string;
  blocks: Block[];
  products: Map<string, NewsletterProduct>;
  ctx: EmailCtx;
  /** Παράμετροι UTM χωρίς αρχικό `?`/`&`, π.χ. `utm_source=newsletter&utm_medium=email&utm_campaign=BF26`. */
  utm: string;
  /** URL διαγραφής ή το placeholder του Mailgun `%recipient.unsub%` — δεν παίρνει UTM. */
  unsubscribe: string;
  /** «Προβολή στον browser» — null όταν δεν υπάρχει (π.χ. πριν την αποθήκευση). */
  viewUrl: string | null;
}

const FOOTER_NOTE = "Το λαμβάνετε γιατί έχετε εγγραφεί στο newsletter ή δώσει συναίνεση για προσφορές του euronics.gr.";
/** Πλάτος περιεχομένου: κάρτα 600 − 2 × 36 περιθώριο. */
const W = 528;
const SIDE = 36;

/**
 * Μεγάλη εικόνα (κεφαλίδα, εικόνα, φόντο): JPG / PNG / GIF μπαίνουν όπως είναι (ο designer τις έχει ήδη φέρει ≤ 1200px)·
 * οτιδήποτε άλλο περνά από τη μετατροπή του email (JPG 360px), ώστε να φαίνεται έστω και θολό αντί για σπασμένο.
 */
const big = (ctx: EmailCtx, u: string) => (/\.(jpe?g|png|gif)(\?|#|$)/i.test(u) ? abs(ctx, u) : emailImg(ctx, u));

/** Κείμενο χωρίς tags (το περιεχόμενο των admins/προϊόντων δεν πρέπει να βγάζει HTML ούτε στο text). */
const plain = (s: string) => s.replace(/<[^>]*>/g, "");
/** Κείμενο → HTML με **έντονα** και αλλαγές γραμμής· όλα τα άλλα escape. */
const rich = (s: string) => esc(s).replace(/\*\*([^*\n]+)\*\*/g, "<b>$1</b>").replace(/\n/g, "<br>");
const unbold = (s: string) => plain(s).replace(/\*\*([^*\n]+)\*\*/g, "$1");

/** Σύνδεσμος του site (σχετικός ή με το baseUrl) → απόλυτος με UTM· οτιδήποτε άλλο μένει ως έχει. */
function tag(ctx: EmailCtx, utm: string, href: string, content: string): string {
  const base = new URL(ctx.baseUrl);
  let u: URL;
  try { u = new URL(href, base); } catch { return href; }
  if (u.origin !== base.origin) return href;
  for (const [k, v] of new URLSearchParams(utm)) u.searchParams.set(k, v);
  if (content) u.searchParams.set("utm_content", content);
  return u.toString();
}

/** Τα χρώματα και η γραμματοσειρά μιας ζώνης, μετά τις προεπιλογές. */
type Look = { /** `font-size:…;font-weight:…` του κομματιού */ f: (r: Role) => string; btnSize: number; radius: number; font: string; ink: string; body: string; muted: string; accent: string; onAccent: string; align: "left" | "center" | "right"; dark: boolean; bg: string | null; card: string };
function look(type: string, s: BlockStyle | undefined, align: Look["align"]): Look {
  const bg = s?.bg ?? null;
  const dark = !!bg && isDark(bg);
  const accent = s?.accent ?? BRAND.yellow;
  return {
    f: (r) => { const x = typo(type, s, r); return `font-size:${x.size}px;font-weight:${x.weight};line-height:${x.line}${x.spacing ? `;letter-spacing:${x.spacing}px` : ""}`; },
    btnSize: typo(type, s, "btn").size,
    radius: s?.btnRadius ?? 999,
    font: fontStack(s?.font),
    ink: s?.color ?? (dark ? "#FFFFFF" : BRAND.ink),
    body: s?.color ?? (dark ? "#E3E8F4" : BRAND.ink2),
    muted: dark ? "#C9D4EE" : BRAND.muted,
    accent,
    onAccent: labelOn(accent),
    align: s?.align ?? align,
    dark,
    bg,
    card: bg && bg.toUpperCase() !== "#FFFFFF" && !dark ? "#FFFFFF" : BRAND.surface,
  };
}

/** Κουμπί: το εσωτερικό κενό ακολουθεί το μέγεθος των γραμμάτων (16px → 14 × 26), ώστε να κρατά σχήμα σε κάθε μέγεθος. */
const btn = (L: Look, label: string, href: string, margin = "8px 0 0") => {
  const pv = Math.round(L.btnSize * 0.875), ph = Math.round(L.btnSize * 1.6), r = `border-radius:${L.radius}px`;
  return `<table role="presentation" cellspacing="0" cellpadding="0" border="0" align="${L.align === "center" ? "center" : L.align === "right" ? "right" : "left"}" style="margin:${margin}"><tr><td style="${r};background:${L.accent}"><a href="${esc(href)}" style="display:inline-block;padding:${pv}px ${ph}px;font-family:${L.font};${L.f("btn")};color:${L.onAccent};text-decoration:none;${r}">${esc(label)}</a></td></tr></table>`;
};

type Env = { ctx: EmailCtx; utm: string; products: Map<string, NewsletterProduct> };

/** Το περιεχόμενο μιας ζώνης (χωρίς το περιτύλιγμα). null = δεν έχει τι να δείξει (π.χ. προϊόντα που δεν βρέθηκαν). */
function inner(env: Env, b: Block, L: Look): EmailBlock | null {
  const { ctx, utm } = env;
  const t = `font-family:${L.font};text-align:${L.align}`;
  switch (b.type) {
    case "hero": {
      const link = tag(ctx, utm, b.href, "hero");
      const head = `<h1 style="margin:0 0 8px;${t};${L.f("title")};color:${L.ink}">${esc(b.headline)}</h1>${b.sub ? `<p style="margin:0;${t};${L.f("text")};color:${L.body}">${esc(b.sub)}</p>` : ""}`;
      const text = `${plain(b.headline)}\n${plain(b.sub)}\n${link}`;
      if (b.image) return { html: `<a href="${esc(link)}" style="text-decoration:none"><img src="${esc(big(ctx, b.image))}" width="${W}" alt="${esc(b.alt)}" style="display:block;width:100%;max-width:${W}px;height:auto;border:0;border-radius:14px;margin:0 0 16px"></a>${head}`, text };
      // παλιά newsletter χωρίς φόντο: η μπλε κάρτα όπως πριν
      if (!L.bg) return { html: `<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td style="background:${BRAND.navy};border-radius:14px;padding:30px 26px;${t}"><a href="${esc(link)}" style="text-decoration:none;color:#ffffff"><div style="${L.f("title")};color:#ffffff">${esc(b.headline)}</div></a>${b.sub ? `<div style="margin-top:8px;${L.f("text")};color:#c9d4ee">${esc(b.sub)}</div>` : ""}</td></tr></table>`, text };
      return { html: `<a href="${esc(link)}" style="text-decoration:none">${head}</a>`, text };
    }
    case "heading":
      return { html: `<h2 style="margin:0;${t};${L.f("title")};color:${L.ink}">${esc(b.text)}</h2>`, text: `\n${plain(b.text)}` };
    case "text": {
      const paras = b.body.split(/\n\s*\n/).map((s) => s.trim()).filter(Boolean);
      if (!paras.length) return null;
      return { html: paras.map((s, i) => `<p style="margin:${i ? "12px" : "0"} 0 0;${t};${L.f("text")};color:${L.body}">${rich(s)}</p>`).join(""), text: paras.map(unbold).join("\n\n") };
    }
    case "cta": {
      const link = tag(ctx, utm, b.href, "cta");
      return { html: btn(L, plain(b.label), link, "0"), text: `${plain(b.label)}: ${link}` };
    }
    case "image": {
      const img = `<img src="${esc(big(ctx, b.src))}" width="${W}" alt="${esc(b.alt)}" style="display:block;width:100%;max-width:${W}px;height:auto;border:0;border-radius:12px">`;
      const link = b.href ? tag(ctx, utm, b.href, "image") : null;
      return { html: link ? `<a href="${esc(link)}" style="text-decoration:none">${img}</a>` : img, text: `${plain(b.alt)}${link ? `\n${link}` : ""}` };
    }
    case "split": {
      const link = tag(ctx, utm, b.href, "split");
      const img = `<td class="nl-col" width="50%" valign="middle" style="width:50%;padding:0;vertical-align:middle"><a href="${esc(link)}" style="text-decoration:none"><img src="${esc(big(ctx, b.image))}" width="252" alt="${esc(b.alt)}" style="display:block;width:100%;max-width:252px;height:auto;border:0;border-radius:12px"></a></td>`;
      const txt = `<td class="nl-col" width="50%" valign="middle" style="width:50%;padding:${b.side === "right" ? "0 24px 0 0" : "0 0 0 24px"};vertical-align:middle;${t}"><div style="${L.f("title")};color:${L.ink}">${esc(b.title)}</div>${b.body ? `<div style="margin-top:8px;${L.f("text")};color:${L.body}">${rich(b.body)}</div>` : ""}${b.label ? btn(L, b.label, link, "14px 0 0") : ""}</td>`;
      // στο κινητό οι στήλες στοιβάζονται με τη σειρά του HTML: η εικόνα μένει πάντα πρώτη, άρα «δεξιά» = dir=rtl
      return { html: `<table role="presentation" width="100%" cellspacing="0" cellpadding="0"${b.side === "right" ? ' dir="rtl"' : ""}><tr>${img}${txt.replace("<td ", '<td dir="ltr" ')}</tr></table>`, text: `${plain(b.title)}\n${unbold(b.body)}${b.label ? `\n${plain(b.label)}: ${link}` : ""}` };
    }
    case "products": {
      const items = b.ids.map((id) => env.products.get(id)).filter((x): x is NewsletterProduct => !!x);
      if (!items.length) return null;
      const cols = b.cols ?? 2, pct = Math.floor(100 / cols), im = cols === 3 ? 140 : cols === 1 ? 220 : 160;
      const price = L.dark ? "#FFFFFF" : BRAND.navy;
      const label = b.cta?.trim() || "Δες το";
      const card = (it: NewsletterProduct, c: number) => {
        const link = tag(ctx, utm, it.href, "products");
        const old = it.listPrice != null && it.listPrice > it.price ? ` <span style="font-size:14px;font-weight:400;color:${L.muted};text-decoration:line-through">${money(it.listPrice)}</span>` : "";
        const pad = cols === 1 ? "0 0 16px" : c === 0 ? "0 8px 16px 0" : c === cols - 1 ? "0 0 16px 8px" : "0 4px 16px";
        return `<td class="nl-col" width="${pct}%" valign="top" style="width:${pct}%;padding:${pad};vertical-align:top;font-family:${L.font};text-align:${L.align}"><a href="${esc(link)}" style="text-decoration:none;color:${L.ink}"><div style="background:${L.card};border-radius:12px;padding:10px;text-align:center">${it.image ? `<img src="${esc(emailImg(ctx, it.image))}" width="${im}" alt="${esc(it.title)}" style="display:block;margin:0 auto;width:${im}px;max-width:100%;height:${im}px;object-fit:contain;border:0">` : `<div style="height:${im}px"></div>`}</div><div style="${L.f("text")};color:${L.muted};margin-top:8px">${esc(it.brand)}</div><div style="${L.f("title")};color:${L.ink}">${esc(it.title)}</div><div style="${L.f("price")};color:${price};margin-top:4px">${money(it.price)}${old}</div></a>${btn(L, label, link)}</td>`;
      };
      const rows: string[] = [];
      for (let i = 0; i < items.length; i += cols) {
        const row = items.slice(i, i + cols);
        rows.push(`<tr>${row.map((it, c) => card(it, c)).join("")}${Array.from({ length: cols - row.length }, () => `<td class="nl-col" width="${pct}%" style="width:${pct}%"></td>`).join("")}</tr>`);
      }
      return {
        html: `<table role="presentation" width="100%" cellspacing="0" cellpadding="0">${rows.join("")}</table>`,
        text: items.map((it) => `- ${plain(it.brand)} ${plain(it.title)} — ${money(it.price)}${it.listPrice != null && it.listPrice > it.price ? ` (αντί ${money(it.listPrice)})` : ""}\n  ${tag(ctx, utm, it.href, "products")}`).join("\n"),
      };
    }
    case "coupon": {
      const line = L.dark ? "rgba(255,255,255,.55)" : BRAND.navy;
      return {
        html: `<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td style="border:2px dashed ${line};border-radius:14px;padding:20px;font-family:${L.font};text-align:center">${b.text ? `<div style="${L.f("text")};color:${L.body}">${rich(b.text)}</div>` : ""}<div style="margin:10px 0 0;${L.f("title")};color:${L.ink}">${esc(b.code)}</div>${b.until ? `<div style="margin-top:8px;font-size:14px;color:${L.muted}">Ισχύει έως ${esc(b.until)}</div>` : ""}</td></tr></table>`,
        text: `${unbold(b.text)}\nΚΩΔΙΚΟΣ: ${b.code}${b.until ? `\nΙσχύει έως ${b.until}` : ""}`,
      };
    }
    case "divider":
      return { html: `<div style="border-top:1px solid ${L.dark ? "rgba(255,255,255,.25)" : BRAND.line};font-size:1px;line-height:1px">&nbsp;</div>`, text: "-".repeat(40) };
    case "spacer":
      return { html: `<div style="height:${b.h}px;line-height:${b.h}px;font-size:1px">&nbsp;</div>`, text: "" };
    case "ermis":
      return {
        html: `<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td width="60" style="vertical-align:top"><img src="${esc(ctx.advisorUrl)}" width="52" height="52" alt="Ερμής" style="display:block;width:52px;height:52px;border-radius:50%;border:3px solid ${L.accent}"></td><td style="padding-left:12px;vertical-align:top;font-family:${L.font};${L.f("text")};color:${L.body}"><div style="font-size:14px;font-weight:800;color:${L.dark ? L.accent : BRAND.blue}">Ο Ερμής προτείνει</div>${rich(b.quote)}<div style="margin-top:6px"><a href="${esc(tag(ctx, utm, "/", "ermis"))}" style="font-size:14px;font-weight:700;color:${L.dark ? "#FFFFFF" : BRAND.blue}">Ρώτα τον Ερμή στο euronics.gr</a></div></td></tr></table>`,
        text: `Ο Ερμής: ${unbold(b.quote)}`,
      };
  }
}

/** Προεπιλεγμένη ευθυγράμμιση ανά ζώνη. */
const ALIGN: Partial<Record<Block["type"], Look["align"]>> = { coupon: "center" };

/**
 * Μία ζώνη έτοιμη για το email: φόντο / εικόνα φόντου σε όλο το πλάτος, περιθώρια, ορατότητα ανά συσκευή.
 * `i` / `n`: θέση στη λίστα (η πρώτη και η τελευταία παίρνουν το περιθώριο της κάρτας). Το χρησιμοποιεί και ο designer.
 */
export function renderZone(env: Env, b: Block, i: number, n: number): EmailBlock | null {
  const s = b.style;
  const L = look(b.type, s, ALIGN[b.type] ?? "left");
  const body = inner(env, b, L);
  if (!body) return null;
  const filled = !!(s?.bg || s?.bgImage);
  const top = s?.padTop ?? (filled ? 28 : i === 0 ? 32 : 0);
  const bottom = s?.padBottom ?? (filled ? 28 : i === n - 1 ? 32 : 20);
  const side = s?.padX ?? SIDE;
  const bgImg = s?.bgImage ? big(env.ctx, s.bgImage) : "";
  const mX = s?.mX ?? 0, mT = s?.mTop ?? 0, mB = s?.mBottom ?? 0;
  // το εξωτερικό περιθώριο κρατά το φόντο της ζώνης, εκτός αν οριστεί άλλο χρώμα
  const mBg = s?.mBg ?? s?.bg ?? null;
  // με πλάγιο περιθώριο σε άλλο χρώμα η γεμάτη ζώνη γίνεται κάρτα με στρογγυλές γωνίες
  const round = filled && mX > 0 && mBg?.toUpperCase() !== s?.bg?.toUpperCase() ? "border-radius:14px;" : "";
  const tdStyle = `padding:${top}px ${side}px ${bottom}px;${round}${s?.bg ? `background-color:${s.bg};` : ""}${bgImg ? `${bgCss(s!, bgImg)};` : ""}`;
  const attrs = `${s?.bg ? ` bgcolor="${s.bg}"` : ""}${bgImg ? ` background="${esc(bgImg)}"` : ""}`;
  // στο κινητό τα πλάγια κενά μικραίνουν στα 18px· όσα είναι ήδη ≤ 18 (π.χ. 0 για εικόνα ως τις άκρες) μένουν
  const zone = `<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td${side > 18 ? ' class="nl-pad"' : ""}${attrs} style="${esc(tdStyle)}">${body.html}</td></tr></table>`;
  const outer = mX || mT || mB ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td${mX > 12 ? ' class="nl-mx"' : ""}${mBg ? ` bgcolor="${mBg}"` : ""} style="padding:${mT}px ${mX}px ${mB}px${mBg ? `;background-color:${mBg}` : ""}">${zone}</td></tr></table>` : zone;
  // «μόνο κινητό»: κρυφό παντού (και στο Outlook) εκτός αν το ανοίξει το @media του κινητού
  const show = s?.show === "desktop" ? ' class="nl-desk"' : s?.show === "mobile" ? ' class="nl-mob" style="display:none;max-height:0;overflow:hidden;mso-hide:all"' : "";
  return {
    html: show ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0"${show}><tr><td>${outer}</td></tr></table>` : outer,
    text: body.text,
  };
}

export const NEWSLETTER_CSS = "@media (max-width:480px){.nl-col{display:block!important;width:100%!important;max-width:100%!important;padding:0 0 16px!important}.nl-col img{max-width:100%!important}.nl-pad{padding-left:18px!important;padding-right:18px!important}.nl-mx{padding-left:12px!important;padding-right:12px!important}.nl-desk{display:none!important}.nl-mob{display:table!important;max-height:none!important;overflow:visible!important}}";

export function renderNewsletter(input: RenderNewsletterInput): { html: string; text: string } {
  const { ctx, utm, products } = input;
  const env: Env = { ctx, utm, products };
  const blocks = input.blocks.map((b, i) => renderZone(env, b, i, input.blocks.length)).filter((x): x is EmailBlock => !!x);
  const footerNote = `${esc(FOOTER_NOTE)}${input.viewUrl ? ` <a href="${esc(input.viewUrl)}" style="color:${BRAND.blue}">Προβολή στον browser</a>` : ""}`;
  const fonts = googleFonts(["manrope", ...input.blocks.map((b) => b.style?.font)]);
  const r = renderEmail({ ...ctx, unsubscribeUrl: input.unsubscribe }, { subject: input.subject, preheader: input.preheader, blocks, footerNote, marketing: true, css: NEWSLETTER_CSS, fonts, flush: true });
  // Ό,τι άλλο δείχνει στο site (λογότυπο, Απόρρητο, Όροι) παίρνει UTM χωρίς block· τα unsubscribe/προβολή μένουν ως έχουν.
  const skip = new Set([input.unsubscribe, input.viewUrl].filter((x): x is string => !!x));
  const html = r.html.replace(/href="([^"]*)"/g, (m, raw: string) => {
    const href = raw.replace(/&amp;/g, "&");
    if (skip.has(href) || /(^|[?&])utm_source=/.test(href)) return m;
    const t = tag(ctx, utm, href, "layout");
    return t === href ? m : `href="${esc(t)}"`;
  });
  const text = [r.text, "", plain(FOOTER_NOTE), input.viewUrl ? `Προβολή στον browser: ${input.viewUrl}` : ""].filter((x, i) => i === 1 || x).join("\n");
  return { html, text };
}
