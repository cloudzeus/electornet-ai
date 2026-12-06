import { chromium } from "playwright-core";
import { resolve } from "node:path";
import { mkdirSync } from "node:fs";

const root = "/Users/kozyris/EURONICS/euronics-redesign";
const out = resolve(root, "docs/plano-katalogos-flipbook");
mkdirSync(out, { recursive: true });

async function main() {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const page = await browser.newPage({ viewport: { width: 1480, height: 1100 }, deviceScaleFactor: 2 });
  await page.goto(`file://${root}/docs/mockups/katalogos-flipbook/index.html`, { waitUntil: "networkidle" });
  await page.waitForTimeout(400);
  for (const [id, name] of [["tefxi", "tefxi"], ["editor", "editor"], ["flipbook", "flipbook"]] as const) {
    const el = page.locator(`#${id} .frame`);
    await el.scrollIntoViewIfNeeded();
    await page.waitForTimeout(150);
    await el.screenshot({ path: `${out}/${name}.png` });
    console.log(`✓ ${name}.png`);
  }
  await browser.close();
}
main();
