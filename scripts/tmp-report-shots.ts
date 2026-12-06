/**
 * Screenshots για την αναφορά εργασιών 21/11/2026 (προσωρινό).
 *   npx tsx scripts/tmp-report-shots.ts [όνομα…]
 * Χρησιμοποιεί τη σύνδεση του .help-profile (help:shots) για τη διαχείριση.
 */
import { chromium, type Page } from "playwright-core";
import { join } from "node:path";
import { mkdirSync } from "node:fs";

const BASE = process.env.HELP_BASE ?? "http://localhost:3111";
const OUT = join(process.cwd(), "docs/anafora-ergasion-2026-11-21/img");
const PROFILE = join(process.cwd(), ".help-profile");
const D = { width: 1440, height: 900 };
const M = { width: 390, height: 844 };

type Shot = { name: string; path: string; vp?: typeof D; full?: boolean; clipH?: number; before?: (p: Page) => Promise<void> };

const AC = "/proion/klimatistiko-tan-tag-09ig-ikigai-inverter-toyotomi-set";
const TV = "/proion/ue55m70hauxxh-mini-led-m70h-4k-samsung-vision-ai-smart-tv-2026";
const FRIDGE = "/proion/beko-psygeio-veko-rdne350k40xbn";

async function addToCart(p: Page, path: string) {
  await p.goto(`${BASE}${path}`, { waitUntil: "networkidle", timeout: 120_000 });
  const b = p.getByRole("button", { name: "Προσθήκη στο καλάθι", exact: true }).locator("visible=true").first();
  await b.scrollIntoViewIfNeeded();
  await Promise.all([p.waitForResponse((r) => r.url().includes("/api/cart") || r.request().method() === "POST", { timeout: 20_000 }).catch(() => {}), b.click({ timeout: 20_000 })]);
  await p.waitForTimeout(3000);
}
async function zip(p: Page, z: string) {
  const f = p.locator('input[autocomplete="postal-code"], input[name*="zip" i], input[placeholder*="Τ.Κ"], input[aria-label*="Τ.Κ"], input[inputmode="numeric"]').first();
  await f.fill(z, { timeout: 20_000 });
  await f.press("Tab").catch(() => {});
  await p.waitForTimeout(3500);
}

const shots: Shot[] = [
  // ── κατάστημα
  { name: "home-d", path: "/", clipH: 2600 },
  { name: "home-m", path: "/", vp: M, clipH: 2400 },
  { name: "listing-ac-d", path: "/k/klimatismos-thermansi/air-condition", clipH: 1500 },
  { name: "listing-ac-m", path: "/k/klimatismos-thermansi/air-condition", vp: M, clipH: 1700 },
  { name: "listing-ac-amesa-d", path: "/k/klimatismos-thermansi/air-condition?avail=now", clipH: 1300 },
  { name: "pdp-ac-d", path: AC, clipH: 1700 },
  { name: "pdp-ac-m", path: AC, vp: M, clipH: 2200 },
  { name: "pdp-tv-d", path: TV, clipH: 1300 },
  { name: "pdp-fridge-d", path: FRIDGE, clipH: 1300 },
  { name: "prosfores-d", path: "/prosfores", clipH: 1800 },
  { name: "brand-greek-d", path: "/brands/%CE%B4%CE%B1%CE%BC%CE%BA%CE%B1%CE%BB%CE%B9%CE%B4%CE%B7%CF%82", clipH: 1200 },
  { name: "ypiresies-d", path: "/ypiresies", clipH: 1200 },
  { name: "epikoinonia-d", path: "/epikoinonia", clipH: 1400 },
  { name: "tropoi-pliromis-d", path: "/tropoi-pliromis", clipH: 1400 },
  { name: "tropoi-apostolis-d", path: "/tropoi-apostolis", clipH: 1600 },
  // καλάθι / ταμείο
  { name: "cart-d", path: "/kalathi", clipH: 1100, before: (p) => addToCart(p, TV) },
  { name: "minicart-d", path: TV, before: async (p) => { await addToCart(p, AC); await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(800); } },
  { name: "cart-m", path: "/kalathi", vp: M, full: true },
  { name: "checkout-empty-d", path: "/checkout", clipH: 1500 },
  { name: "checkout-store-d", path: "/checkout", full: true, before: async (p) => { await p.goto(`${BASE}/checkout`, { waitUntil: "networkidle", timeout: 120_000 }); await zip(p, "13671"); } },
  { name: "checkout-partner-d", path: "/checkout", full: true, before: async (p) => { await addToCart(p, FRIDGE); await p.goto(`${BASE}/checkout`, { waitUntil: "networkidle", timeout: 120_000 }); await zip(p, "41222"); } },
  { name: "checkout-courier-d", path: "/checkout", full: true, before: async (p) => { await p.goto(`${BASE}/checkout`, { waitUntil: "networkidle", timeout: 120_000 }); await zip(p, "22100"); } },
  { name: "checkout-island-d", path: "/checkout", full: true, before: async (p) => { await p.goto(`${BASE}/checkout`, { waitUntil: "networkidle", timeout: 120_000 }); await zip(p, "85111"); } },
  { name: "checkout-m", path: "/checkout", vp: M, full: true, before: async (p) => { await p.goto(`${BASE}/checkout`, { waitUntil: "networkidle", timeout: 120_000 }); await zip(p, "13671"); } },
  // ── διαχείριση
  { name: "adm-softone-sync", path: "/admin/softone/sync", clipH: 1150, before: async (p) => { await p.goto(`${BASE}/admin/softone/sync`, { waitUntil: "networkidle", timeout: 120_000 }); await p.evaluate(`(() => { const kill = (t, up) => { const el = [...document.querySelectorAll("main *")].find((e) => e.children.length === 0 && (e.textContent||"").trim().startsWith(t)); let n = el; for (let i = 0; i < up && n; i++) n = n.parentElement; if (n) n.remove(); }; kill("ανενεργό", 1); kill("Αντίγραφο ασφαλείας", 3); document.querySelectorAll("main p").forEach((x) => { if ((x.textContent||"").includes("scheduler είναι κλειστός")) x.textContent = x.textContent.replace(/Σε αυτό το περιβάλλον.*$/, ""); }); })()`); } },
  { name: "adm-softone-catalog", path: "/admin/softone/catalog", clipH: 1400 },
  { name: "adm-availability", path: "/admin/catalog/availability", clipH: 1500 },
  { name: "adm-sets", path: "/admin/catalog/sets", clipH: 1300 },
  { name: "adm-completeness", path: "/admin/catalog/completeness", clipH: 1300 },
  { name: "adm-categories", path: "/admin/catalog/categories", clipH: 1300 },
  { name: "adm-product-ac", path: "/admin/catalog/cmuawu6oz10j9d4r2xvgeya2w", clipH: 572 },
  { name: "adm-catalog", path: "/admin/catalog", clipH: 1100 },
  { name: "adm-brand-stores", path: "/admin/cms/brand-stores", clipH: 1200 },
  { name: "adm-brand-greek", path: "/admin/cms/brand-stores/%CE%B4%CE%B1%CE%BC%CE%BA%CE%B1%CE%BB%CE%B9%CE%B4%CE%B7%CF%82", clipH: 1100 },
  { name: "adm-copy", path: "/admin/cms/copy?g=checkout", clipH: 1300 },
  { name: "adm-pages", path: "/admin/cms/pages", clipH: 1000 },
  { name: "adm-home", path: "/admin/cms/home", clipH: 1100 },
  { name: "adm-warranty", path: "/admin/epektasi-eggyisis", clipH: 1300 },
  { name: "adm-ypiresies", path: "/admin/ypiresies", clipH: 1100 },
  { name: "adm-apostoles", path: "/admin/apostoles", clipH: 1400 },
  { name: "adm-timokatalogoi", path: "/admin/apostoles/timokatalogoi", clipH: 1200 },
  { name: "adm-set-payments", path: "/admin/settings/payments", clipH: 1400 },
  { name: "adm-set-shipping", path: "/admin/settings/shipping", clipH: 1400 },
  { name: "adm-prosfores", path: "/admin/prosfores", clipH: 1300 },
  { name: "adm-prosfores-cal", path: "/admin/prosfores/imerologio", clipH: 1200 },
  { name: "adm-prosfores-new", path: "/admin/prosfores/new", clipH: 1200 },
  { name: "adm-dashboard", path: "/admin", clipH: 1100 },
];

async function main() {
  mkdirSync(OUT, { recursive: true });
  const only = process.argv.slice(2);
  const ctx = await chromium.launchPersistentContext(PROFILE, { channel: "chrome", headless: true, viewport: D });
  await ctx.addInitScript(() => {
    const css = "[data-private]{filter:blur(7px)!important}nextjs-portal{display:none!important}*{animation:none!important;transition:none!important;caret-color:transparent!important}";
    document.addEventListener("DOMContentLoaded", () => { const s = document.createElement("style"); s.textContent = css; document.head.appendChild(s); });
    try { localStorage.setItem("cookie-consent", JSON.stringify({ necessary: true, analytics: false, marketing: false, ts: Date.now() })); } catch {}
  });
  const page = await ctx.newPage();
  for (const s of shots.filter((x) => !only.length || only.includes(x.name))) {
    try {
      await page.setViewportSize(s.vp ?? D);
      if (s.before) await s.before(page);
      if (!s.before || !page.url().endsWith(s.path)) await page.goto(`${BASE}${s.path}`, { waitUntil: "networkidle", timeout: 120_000 });
      await page.waitForTimeout(1500);
      // κλείσε το μπάνερ cookies αν φαίνεται
      await page.getByRole("button", { name: /Μόνο τα απαραίτητα|Απόρριψη/ }).first().click({ timeout: 1500 }).catch(() => {});
      const vp = s.vp ?? D;
      // φόρτωσε lazy περιεχόμενο
      await page.evaluate(async () => { for (let y = 0; y < document.documentElement.scrollHeight; y += 600) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 120)); } window.scrollTo(0, 0); });
      await page.waitForTimeout(800);
      const h = await page.evaluate(() => document.documentElement.scrollHeight);
      if (s.full) {
        const fh = await page.evaluate(() => { const f = document.querySelector("footer"); return f ? Math.round(f.getBoundingClientRect().top + window.scrollY) : document.documentElement.scrollHeight; });
        await page.setViewportSize({ width: vp.width, height: Math.min(fh, 4200) });
        await page.waitForTimeout(800);
        await page.screenshot({ path: join(OUT, `${s.name}.jpg`), type: "jpeg", quality: 78 });
        console.log("✓", s.name, page.url().replace(BASE, ""));
        continue;
      }
      const clip = s.full ? undefined : { x: 0, y: 0, width: vp.width, height: Math.min(h, s.clipH ?? vp.height) };
      await page.screenshot({ path: join(OUT, `${s.name}.jpg`), type: "jpeg", quality: 78, fullPage: true, clip });
      console.log("✓", s.name, page.url().replace(BASE, ""));
    } catch (e) {
      console.log("✗", s.name, (e as Error).message.split("\n")[0]);
    }
  }
  await ctx.close();
}
main();
