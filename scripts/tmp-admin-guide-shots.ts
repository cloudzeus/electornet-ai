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
  { dir: "kampania-mia", run: async (page, shoot) => {
    await page.goto(`${BASE}/admin/prosfores/kampanies`, { waitUntil: "networkidle" });
    await shoot("01-lista");
    const href = await page.locator('a[href^="/admin/prosfores/kampanies/"]').evaluateAll((as) => {
      const real = as.filter((a) => !/\/(new|lista)$/.test(a.getAttribute("href") ?? ""));
      return (real.find((a) => /Black Friday/i.test(a.textContent ?? "")) ?? real[0])?.getAttribute("href");
    });
    console.log("   → καμπάνια:", href);
    await page.goto(`${BASE}${href}`, { waitUntil: "networkidle" });
    await page.waitForTimeout(2500);
    await shoot("02-katastasi");
    await into(page, '[data-help="status.route"]');
    await shoot("03-diadromi");
    await into(page, '[data-help="status.todo"]');
    await shoot("04-todo");
    await into(page, '[data-help="status.offer"]');
    await shoot("05-prosfora");
    await into(page, '[data-help="status.map"]');
    await shoot("06-xartis");
    await into(page, '[data-help="status.table"]');
    await shoot("07-banners");
    await into(page, '[data-help="status.perf"]');
    await shoot("08-apodosi");
    await into(page, '[data-help="status.dest"]');
    await shoot("09-proorismos");
    await click(page, page.locator('[data-help="status.table"] tbody a, [data-help="status.table"] tbody button').first(), "άνοιγμα ζώνης");
    await page.waitForTimeout(2200);
    await shoot("10-zoni");
    await page.keyboard.press("Escape");
    await page.waitForTimeout(900);
    await click(page, page.getByRole("link", { name: /Στοιχεία & ημερομηνίες/ }).or(page.getByRole("button", { name: /Στοιχεία & ημερομηνίες/ })).first(), "στοιχεία & ημερομηνίες");
    await page.waitForTimeout(2200);
    await shoot("11-odigos");
    await click(page, page.getByRole("button", { name: /Περιεχόμενα/ }).or(page.getByRole("link", { name: /Περιεχόμενα/ })).first(), "βήμα Περιεχόμενα");
    await page.waitForTimeout(2200);
    await shoot("12-kanones");
  } },
  { dir: "designer-selides", run: async (page, shoot) => {
    await page.goto(`${BASE}/admin/cms/pages`, { waitUntil: "networkidle" });
    await shoot("01-selides");
    // σελίδα μάρκας: ο καμβάς με όλα τα σημεία (παλέτα, περιοχές, προεπισκόπηση, ρυθμίσεις)
    await page.goto(`${BASE}/admin/cms/brand-stores`, { waitUntil: "networkidle" });
    const bh = await page.locator('a[href^="/admin/cms/brand-stores/"]').evaluateAll((as) =>
      (as.find((a) => /\blg\b/i.test(a.getAttribute("href") ?? "")) ?? as[0])?.getAttribute("href"));
    console.log("   → μάρκα:", bh);
    await page.goto(`${BASE}${bh}`, { waitUntil: "networkidle" });
    await page.waitForTimeout(2800);
    await shoot("02-kamvas");
    await click(page, page.locator('[data-help="pages.regions"] button[aria-label*="Άνοιγμα ρυθμίσεων"]').first(), "component στον χάρτη");
    await page.waitForTimeout(1500);
    await shoot("03-component");
    await click(page, page.getByRole("button", { name: /← Όλες οι ενότητες|Όλες οι ενότητες/ }).first(), "πίσω στον χάρτη");
    await page.waitForTimeout(1200);
    await click(page, page.getByRole("button", { name: /^Εμφάνιση/ }).first(), "πίνακας Εμφάνιση");
    await page.waitForTimeout(1500);
    await shoot("04-emfanisi");
    await into(page, '[data-help="look.bg"]');
    await shoot("05-fonto");
    // Wellness: ίδιος καμβάς, σταθερά κομμάτια
    await page.goto(`${BASE}/admin/wellness`, { waitUntil: "networkidle" });
    await page.waitForTimeout(2800);
    await shoot("06-wellness");
    await click(page, page.locator('[data-help="pages.regions"] button').first(), "σταθερό κομμάτι");
    await page.waitForTimeout(1500);
    await shoot("07-stathera");
    // δική σου σελίδα
    await page.goto(`${BASE}/admin/cms/pages`, { waitUntil: "networkidle" });
    const ph = await page.locator('a[href^="/admin/cms/pages/"]').evaluateAll((as) =>
      (as.find((a) => !/\/(new)$/.test(a.getAttribute("href") ?? "")))?.getAttribute("href"));
    console.log("   → σελίδα:", ph);
    await page.goto(`${BASE}${ph}`, { waitUntil: "networkidle" });
    await page.waitForTimeout(2800);
    await shoot("08-diki-sou");
  } },
  { dir: "menou", run: async (page, shoot) => {
    await page.goto(`${BASE}/admin/cms/menou`, { waitUntil: "networkidle" });
    await page.waitForTimeout(2200);
    await shoot("01-othoni");
    await into(page, '[data-help="menus.preview"]');
    await shoot("02-proepiskopisi");
    await into(page, '[data-help="menus.rows"]');
    await shoot("03-grammes");
    await click(page, page.locator('[data-help="menus.rows"] button').nth(3), "γραμμή του μενού");
    await page.waitForTimeout(1400);
    await shoot("04-grammi");
    await into(page, '[data-help="menus.settings"]');
    await shoot("05-ruthmiseis");
    await click(page, page.locator('[data-help="menus.list"] button').filter({ hasText: /Υποσέλιδο/ }).first(), "υποσέλιδο");
    await page.waitForTimeout(1800);
    await shoot("06-ypselido");
  } },
  { dir: "imerologio", run: async (page, shoot) => {
    await page.goto(`${BASE}/admin/cms/imerologio`, { waitUntil: "networkidle" });
    await page.waitForTimeout(2600);
    await shoot("01-xronogrammi");
    await into(page, '[data-help="schedule.tiles"]');
    await shoot("02-plakidia");
    await into(page, '[data-help="schedule.tools"]');
    await shoot("03-ergaleia");
    await into(page, '[data-help="schedule.gantt"]');
    await shoot("04-gantt");
    await into(page, '[data-help="schedule.next"]');
    await shoot("05-erxetai");
    await into(page, '[data-help="schedule.legend"]');
    await shoot("06-ypomnima");
    await click(page, page.locator('[data-help="schedule.gantt"] button').nth(4), "μπάρα της χρονογραμμής");
    await page.waitForTimeout(1800);
    await shoot("07-parathyro");
    await page.keyboard.press("Escape");
    await page.waitForTimeout(900);
    await click(page, page.getByRole("button", { name: /^Μήνας/ }).first(), "προβολή Μήνας");
    await page.waitForTimeout(2200);
    await shoot("08-minas");
    await into(page, '[data-help="schedule.tiles"]');
    await shoot("09-minas-plakidia");
  } },
  { dir: "banner-dimiourgia", run: async (page, shoot) => {
    await page.goto(`${BASE}/admin/prosfores/banner-design`, { waitUntil: "networkidle" });
    await page.waitForTimeout(2200);
    await shoot("01-sxedia");
    await into(page, '[data-help="bd.how"]');   await shoot("02-pos");
    await into(page, '[data-help="bd.mine"]');  await shoot("03-dika-mas");
    await into(page, '[data-help="bd.loose"]'); await shoot("04-xoris-sxedio");
    await page.goto(`${BASE}/admin/prosfores/theseis`, { waitUntil: "networkidle" });
    await page.waitForTimeout(2600);
    await shoot("05-theseis");
    const href = await page.locator('a[href^="/admin/prosfores/theseis/"]').evaluateAll((as) =>
      (as.find((a) => /\/theseis\/[a-z0-9]{8,}$/i.test(a.getAttribute("href") ?? "")) ?? null)?.getAttribute("href"));
    console.log("   → banner:", href);
    if (href) {
      await page.goto(`${BASE}${href}`, { waitUntil: "networkidle" });
      await page.waitForTimeout(3200);
      await shoot("06-editor");
      await into(page, '[data-help="banner.layers"]');  await shoot("07-stoixeia");
      await into(page, '[data-help="banner.more"]');    await shoot("08-ruthmiseis");
      await into(page, '[data-help="banner.preview"]'); await shoot("09-proepiskopisi");
      await into(page, '[data-help="banner.design"]');  await shoot("10-sxedio");
      await into(page, '[data-help="banner.devices"]'); await shoot("11-syskeui");
    }
  } },
  { dir: "banner-theseis", run: async (page, shoot) => {
    await page.goto(`${BASE}/admin/prosfores/theseis`, { waitUntil: "networkidle" });
    await page.waitForTimeout(2600);
    await shoot("01-lista");
    await into(page, '[data-help="ads.toolbar"]');   await shoot("02-metrites");
    await into(page, '[data-help="promo.slots"]');   await shoot("03-theseis");
    await into(page, '[data-help="ads.campaigns"]'); await shoot("04-kampanies");
    await page.goto(`${BASE}/admin/prosfores/theseis/topothetisi`, { waitUntil: "networkidle" });
    await page.waitForTimeout(2600);
    await shoot("05-topothetisi");
    await into(page, '[data-help="place.zones"]');    await shoot("06-pou");
    await into(page, '[data-help="place.preview"]');  await shoot("07-pos-fainetai");
    await into(page, '[data-help="place.campaign"]'); await shoot("08-kampania");
    await into(page, '[data-help="place.old"]');      await shoot("09-palia");
    await page.goto(`${BASE}/admin/prosfores/theseis/preview`, { waitUntil: "networkidle" });
    await page.waitForTimeout(4000);
    await shoot("10-live");
    await into(page, '[data-help="zones.frame"]');    await shoot("11-plaisia");
  } },
  { dir: "hero-arxiki", run: async (page, shoot) => {
    await page.goto(`${BASE}/admin/cms/slides`, { waitUntil: "networkidle" });
    await page.waitForTimeout(4000);
    await shoot("01-hero");
    await into(page, '[data-help="slides.sections"]'); await shoot("02-zones");
    await into(page, '[data-help="slides.strip"]');    await shoot("03-seira");
    await into(page, '[data-help="slides.preview"]');  await shoot("04-proepiskopisi");
    await into(page, '[data-help="slides.form"]');     await shoot("05-forma");
    await into(page, '[data-help="slides.campaign"]'); await shoot("06-kampania");
    await into(page, '[data-help="slides.check"]');    await shoot("07-elegxos");
    await into(page, '[data-help="deals.list"]');      await shoot("08-prosfora-imeras");
    await into(page, '[data-help="services.list"]');   await shoot("09-ypiresies");
    await page.goto(`${BASE}/admin/cms/home`, { waitUntil: "networkidle" });
    await page.waitForTimeout(3000);
    await shoot("10-arxiki");
    await into(page, '[data-help="home.strip-banner"]'); await shoot("11-loirida");
    await into(page, '[data-help="home.deals-look"]');   await shoot("12-prosfores-evdomadas");
  } },
  { dir: "banner-zones", run: async (page, shoot) => {
    await page.goto(`${BASE}/admin/prosfores/theseis`, { waitUntil: "networkidle" });
    await page.waitForTimeout(3000);
    await into(page, '[data-help="zones.map"]');   await shoot("01-xartis");
    await into(page, '[data-help="zones.now"]');   await shoot("02-tora");
    await into(page, '[data-help="zones.table"]'); await shoot("03-pinakas");
    await click(page, page.getByRole("button", { name: /Βάλε banner/ }).first(), "Βάλε banner");
    await page.waitForTimeout(2600);
    await shoot("04-parathyro");
    for (const [k, n] of [["picker.designs","05-sxedia"],["picker.image","06-eikona"],["picker.campaign","07-kampania"],["picker.when","08-pote"],["picker.mode","09-tropos"],["picker.per-device","10-stiles"]] as const) {
      const ok = await into(page, `[data-help="${k}"]`);
      if (ok !== false) await shoot(n);
    }
    await page.keyboard.press("Escape");
    await page.waitForTimeout(1200);
    const ed = await page.locator('a[href*="/admin/prosfores/theseis/"]').evaluateAll((as) =>
      as.map((a) => a.getAttribute("href") ?? "").find((h) => /\/theseis\/[^/]{10,}$/.test(h) && !/lista|preview|topothetisi/.test(h)));
    console.log("   → editor:", ed);
    if (ed) {
      await page.goto(`${BASE}${ed}`, { waitUntil: "networkidle" });
      await page.waitForTimeout(3600);
      await shoot("11-editor");
      for (const [k, n] of [["banner.layers","12-stoixeia"],["banner.preview","13-proepiskopisi"],["banner.more","14-ruthmiseis"],["banner.design","15-sxedio"],["banner.devices","16-syskeues"],["banner.save","17-apothikefsi"]] as const) {
        const ok = await into(page, `[data-help="${k}"]`);
        if (ok !== false) await shoot(n);
      }
    }
  } },
  { dir: "banner-picker", run: async (page, shoot) => {
    await page.goto(`${BASE}/admin/prosfores/theseis`, { waitUntil: "networkidle" });
    await page.waitForTimeout(3200);
    await click(page, page.locator('[data-help="zones.add"]').first(), "Βάλε banner");
    await page.waitForTimeout(3000);
    await shoot("01-parathyro");
    for (const [k, n] of [["picker.designs","02-sxedia"],["picker.image","03-eikona"],["picker.campaign","04-kampania"],["picker.when","05-pote"],["picker.mode","06-tropos"],["picker.per-device","07-stiles"]] as const) {
      if ((await into(page, `[data-help="${k}"]`)) !== false) await shoot(n);
    }
    await page.keyboard.press("Escape");
    await page.waitForTimeout(1400);
    await click(page, page.locator('[data-help="zones.table"]').getByRole("link", { name: /Επεξεργασία/ }).or(page.locator('[data-help="zones.table"]').getByRole("button", { name: /Επεξεργασία/ })).first(), "Επεξεργασία banner");
    await page.waitForTimeout(4000);
    await shoot("08-editor");
    for (const [k, n] of [["banner.preview","09-proepiskopisi"],["banner.layers","10-stoixeia"],["banner.more","11-ruthmiseis"],["banner.design","12-sxedio"],["banner.props","13-props"],["banner.devices","14-syskeues"],["banner.save","15-apothikefsi"]] as const) {
      if ((await into(page, `[data-help="${k}"]`)) !== false) await shoot(n);
    }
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
