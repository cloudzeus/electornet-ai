import "server-only";
import { createHmac } from "node:crypto";
import { storeBytes } from "@/lib/media/storage";
import { CATALOG_SIZES, type CatalogSize } from "./model";

/**
 * PDF τεύχους: τυπώνεται το /katalogos-print/<key> (ο ίδιος renderer με editor & flipbook) με Chromium,
 * ΜΙΑ φορά στη δημοσίευση, και αποθηκεύεται στην υποδομή media (Bunny/local). Όχι παραγωγή ανά λήψη.
 * Στον server χρειάζεται Chrome/Chromium: CHROME_PATH στο περιβάλλον, αλλιώς το κανάλι "chrome" του μηχανήματος.
 */

const SECRET = () => process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET ?? "dev-katalogos";

/** Υπογραφή για να δει η εκτύπωση το ΠΡΟΧΕΙΡΟ (η δημόσια /katalogos-print δείχνει μόνο δημοσιευμένα). */
export const printToken = (key: string) => createHmac("sha256", SECRET()).update(`katalogos:${key}`).digest("hex").slice(0, 32);
export const printTokenOk = (key: string, token: string | null | undefined) => !!token && token === printToken(key);

export async function generateIssuePdf(origin: string, key: string, size: CatalogSize): Promise<{ url: string }> {
  const S = CATALOG_SIZES[size];
  const { chromium } = await import("playwright-core");
  const browser = await chromium.launch(
    process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH, headless: true } : { channel: "chrome", headless: true },
  );
  try {
    const page = await browser.newPage({ viewport: { width: S.w, height: S.h }, deviceScaleFactor: 2 });
    await page.goto(`${origin}/katalogos-print/${encodeURIComponent(key)}?draft=1&token=${printToken(key)}`, { waitUntil: "networkidle", timeout: 90_000 });
    await page.waitForTimeout(300);
    const pdf = await page.pdf({ width: `${S.w}px`, height: `${S.h}px`, printBackground: true, margin: { top: 0, right: 0, bottom: 0, left: 0 } });
    const { url } = await storeBytes(`katalogoi/${key}-${Date.now().toString(36)}.pdf`, Buffer.from(pdf), "application/pdf");
    return { url };
  } finally {
    await browser.close();
  }
}
