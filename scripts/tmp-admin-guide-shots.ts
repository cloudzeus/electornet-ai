/**
 * Screenshots για τα video «Οδηγός διαχείρισης» (motion-studio, Euronics-Admin-*): 1440×900 @2x, με το προφίλ του
 * help:shots (.help-profile — την πρώτη φορά συνδέεσαι ΕΣΥ σε παράθυρο). Γράφει PNG στο
 * motion-studio/public/brands/euronics/admin-guide/<dir>/ και τα [data-help] πλαίσια κάθε λήψης στο
 * motion-studio/src/projects/euronics/AdminGuide/boxes/<dir>.json.
 * ΜΟΝΟ ασφαλή κλικ: τίποτα που αποθηκεύει/δημοσιεύει/στέλνει· στον editor καταλόγου (αυτοαποθηκεύει) μόνο προβολή.
 *
 *   npx tsx scripts/tmp-admin-guide-shots.ts                   όλα
 *   npx tsx scripts/tmp-admin-guide-shots.ts wellness-selida   μόνο αυτό
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium, type BrowserContext, type Page } from "playwright-core";

const BASE = process.env.HELP_BASE ?? "http://localhost:3111";
const PROFILE = join(process.cwd(), ".help-profile");
const STUDIO = "/Volumes/EXTERNALSSD/PROJECTS/motion-studio";
const IMG = (dir: string) => join(STUDIO, "public", "brands", "euronics", "admin-guide", dir);
const BOXES = (dir: string) => join(STUDIO, "src", "projects", "euronics", "AdminGuide", "boxes", `${dir}.json`);

type Shoot = (file: string) => Promise<void>;
type Capture = { dir: string; run: (page: Page, shoot: Shoot) => Promise<void> };

const open = (headless: boolean) =>
  chromium.launchPersistentContext(PROFILE, { channel: "chrome", headless, viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });

async function ensureLogin(): Promise<void> {
  let ctx: BrowserContext = await open(true);
  let page = await ctx.newPage();
  await page.goto(`${BASE}/admin`, { waitUntil: "domcontentloaded", timeout: 120_000 });
  if (!page.url().includes("/admin/login")) { await ctx.close(); return; }
  await ctx.close();
  console.log("→ Συνδέσου στο παράθυρο του Chrome που άνοιξε (μία φορά· κρατιέται στο .help-profile).");
  ctx = await open(false);
  page = await ctx.newPage();
  await page.goto(`${BASE}/admin/login`);
  await page.waitForURL((u) => !u.pathname.startsWith("/admin/login"), { timeout: 10 * 60_000 });
  await ctx.close();
}

const click = async (page: Page, what: string | ReturnType<Page["locator"]>, name: string) => {
  const loc = typeof what === "string" ? page.getByText(what).first() : what.first();
  try { await loc.scrollIntoViewIfNeeded({ timeout: 4000 }); await loc.click({ timeout: 4000 }); await page.waitForTimeout(900); }
  catch { console.log(`   · δεν βρέθηκε: ${name}`); }
};
const into = async (page: Page, sel: string) => {
  await page.locator(sel).first().evaluate((el) => el.scrollIntoView({ block: "center" }), undefined, { timeout: 4000 }).catch(() => console.log(`   · δεν βρέθηκε: ${sel}`));
  await page.waitForTimeout(800);
};

const CAPTURES: Capture[] = [
  { dir: "wellness-selida", run: async (page, shoot) => {
    await page.goto(`${BASE}/admin/wellness`, { waitUntil: "networkidle" });
    await shoot("01-selida");
    await click(page, "Θεματικές — «Τέσσερις δρόμοι»", "θεματικές");
    await shoot("02-thematikes");
    await click(page, page.locator('button[aria-label="Πιο πάνω: Βιτρίνα — «Προϊόντα και ιδέες, μαζί»"]'), "πιο πάνω βιτρίνα");
    await shoot("03-seira");
    await page.mouse.wheel(0, 650); await page.waitForTimeout(800);
    await shoot("04-zones");
    await page.mouse.wheel(0, -650); await page.waitForTimeout(600);
    await click(page, "Hero — πάντα πρώτο", "hero");
    await into(page, '[data-help="seo"]');
    await shoot("05-hero-seo");
  } },
  { dir: "wellness-vitrina", run: async (page, shoot) => {
    await page.goto(`${BASE}/admin/wellness`, { waitUntil: "networkidle" });
    await click(page, "Βιτρίνα — «Προϊόντα και ιδέες, μαζί»", "βιτρίνα");
    await shoot("01-vitrina");
    await click(page, page.locator('button[title="Διάλεξε ποιο άρθρο θα μπει εδώ"]'), "κάρτα άρθρου");
    await shoot("02-epilogeas");
    await click(page, page.locator('[role="dialog"] ul button'), "άρθρο στον επιλογέα");
    await shoot("03-dialekses");
  } },
  { dir: "katalogoi-lista", run: async (page, shoot) => {
    await page.goto(`${BASE}/admin/katalogoi`, { waitUntil: "networkidle" });
    await shoot("01-lista");
  } },
  { dir: "katalogos-editor", run: async (page, shoot) => {
    await page.goto(`${BASE}/admin/katalogoi`, { waitUntil: "networkidle" });
    const href = await page.locator('a[href^="/admin/katalogoi/"]').first().getAttribute("href");
    await page.goto(`${BASE}${href}`, { waitUntil: "networkidle" });
    await page.waitForTimeout(2000);
    await shoot("01-editor");
    await into(page, '[data-help="katalogos-selides"]');
    await shoot("02-selides");
    await click(page, page.getByRole("button", { name: /Προεπισκόπηση/ }), "προεπισκόπηση");
    await page.waitForTimeout(1800);
    await shoot("03-proepiskopisi");
    await page.keyboard.press("Escape");
  } },
  { dir: "blog-arthra", run: async (page, shoot) => {
    await page.goto(`${BASE}/admin/blog`, { waitUntil: "networkidle" });
    await shoot("01-lista");
    await page.mouse.wheel(0, 450); await page.waitForTimeout(800);
    await shoot("02-arthra");
  } },
  { dir: "blog-arthro", run: async (page, shoot) => {
    await page.goto(`${BASE}/admin/blog`, { waitUntil: "networkidle" });
    const href = await page.getByRole("link", { name: "Άνοιγμα" }).first().getAttribute("href");
    await page.goto(`${BASE}${href}`, { waitUntil: "networkidle" });
    await page.waitForTimeout(1200);
    await shoot("01-arthro");
    await into(page, '[data-help="blog.post.sections"]');
    await shoot("02-enotites");
    await into(page, '[data-help="blog.post.check"]');
    await shoot("03-elegxos");
    await into(page, 'text=Τίτλος στη Google');
    await shoot("04-google");
  } },
  { dir: "newsletter-lista", run: async (page, shoot) => {
    await page.goto(`${BASE}/admin/prosfores/newsletter`, { waitUntil: "networkidle" });
    await shoot("01-lista");
  } },
  { dir: "newsletter-editor", run: async (page, shoot) => {
    await page.goto(`${BASE}/admin/prosfores/newsletter`, { waitUntil: "networkidle" });
    const links = page.locator('a[href*="/admin/prosfores/newsletter/"]');
    const href = await links.evaluateAll((as) => (as.find((a) => /Πρόχειρο/.test(a.closest("li,tr")?.textContent ?? "")) ?? as[0])?.getAttribute("href"));
    await page.goto(`${BASE}${href}`, { waitUntil: "networkidle" });
    await page.waitForTimeout(1500);
    await shoot("01-designer");
    await click(page, page.getByRole("tab", { name: "Έλεγχος" }), "καρτέλα Έλεγχος");
    await shoot("02-elegxos");
    await click(page, page.getByRole("tab", { name: "Ρυθμίσεις" }), "καρτέλα Ρυθμίσεις");
    await shoot("03-ruthmiseis");
    await click(page, page.getByRole("tab", { name: "Ζώνες" }), "καρτέλα Ζώνες");
    await shoot("04-zones");
  } },
];

async function main() {
  const only = process.argv.slice(2);
  await ensureLogin();
  const ctx = await open(true);
  const page = await ctx.newPage();
  await page.addInitScript(() => {
    const css = "[data-private]{filter:blur(7px)!important}nextjs-portal{display:none!important}*{animation:none!important;transition:none!important;caret-color:transparent!important}";
    document.addEventListener("DOMContentLoaded", () => { const s = document.createElement("style"); s.textContent = css; document.head.appendChild(s); });
  });
  for (const c of CAPTURES.filter((x) => !only.length || only.includes(x.dir))) {
    mkdirSync(IMG(c.dir), { recursive: true });
    const all: Record<string, { boxes: Record<string, { x: number; y: number; w: number; h: number }> }> = {};
    const shoot: Shoot = async (file) => {
      await page.waitForTimeout(400);
      const boxes = await page.evaluate(() =>
        Object.fromEntries(
          [...document.querySelectorAll("[data-help]")]
            .map((el) => { const r = el.getBoundingClientRect(); return [el.getAttribute("data-help"), { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }] as const; })
            .filter(([, b]) => b.w > 8 && b.h > 8),
        ),
      );
      all[file] = { boxes };
      await page.screenshot({ path: join(IMG(c.dir), `${file}.png`) });
      console.log(`   ✓ ${c.dir}/${file}.png (${Object.keys(boxes).length} boxes)`);
    };
    try { console.log(`● ${c.dir}`); await c.run(page, shoot); writeFileSync(BOXES(c.dir), JSON.stringify(all, null, 1)); }
    catch (e) { console.log(`✗ ${c.dir}: ${e instanceof Error ? e.message.split("\n")[0] : e}`); }
  }
  await ctx.close();
}
main().then(() => process.exit(0));
