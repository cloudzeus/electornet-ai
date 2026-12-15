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

/**
 * Το PDF δεν ξέρει WebP: ό,τι φτάνει σε WebP ο Chromium το ξαναγράφει ΑΣΥΜΠΙΕΣΤΟ μέσα στο αρχείο
 * (ένα φόντο 1920px γίνεται 3–5 MB), ενώ το JPEG περνά αυτούσιο. Εδώ, μόνο για την εκτύπωση,
 * κόβουμε κάθε εικόνα στο πλάτος της σελίδας και τη δίνουμε JPEG — όσες έχουν διαφάνεια μένουν PNG,
 * απλώς μικρότερες. Το SVG δεν το αγγίζουμε (διανυσματικό και ελαφρύ).
 */
async function slimImages(page: import("playwright-core").Page, pageWidth: number) {
  const sharp = (await import("sharp")).default;
  await page.route(/\.(webp|png|jpe?g|avif)(\?|$)/i, async (route) => {
    try {
      const res = await route.fetch();
      const src = await res.body();
      const pipe = sharp(src).resize({ width: pageWidth, withoutEnlargement: true });
      const alpha = (await sharp(src).metadata()).hasAlpha;
      const body = alpha ? await pipe.png({ compressionLevel: 9 }).toBuffer() : await pipe.jpeg({ quality: 82, mozjpeg: true }).toBuffer();
      await route.fulfill({ body, contentType: alpha ? "image/png" : "image/jpeg" });
    } catch {
      await route.continue(); // χαλασμένη ή άγνωστη εικόνα: ας την κατεβάσει ο browser όπως-όπως
    }
  });
}

export async function generateIssuePdf(origin: string, key: string, size: CatalogSize): Promise<{ url: string }> {
  const S = CATALOG_SIZES[size];
  const { chromium } = await import("playwright-core");
  const { existsSync } = await import("node:fs");
  const exe = process.env.CHROME_PATH
    ?? ["/usr/bin/chromium", "/usr/bin/chromium-browser", "/usr/bin/google-chrome-stable"].find((p) => existsSync(p));
  const browser = await chromium.launch(
    // Σε container τρέχουμε ως root με μικρό /dev/shm — τυπώνουμε μόνο δική μας σελίδα, οπότε το no-sandbox είναι αποδεκτό.
    exe ? { executablePath: exe, headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] } : { channel: "chrome", headless: true },
  );
  try {
    const page = await browser.newPage({ viewport: { width: S.w, height: S.h }, deviceScaleFactor: 2 });
    await slimImages(page, S.w);
    await page.goto(`${origin}/katalogos-print/${encodeURIComponent(key)}?draft=1&token=${printToken(key)}`, { waitUntil: "networkidle", timeout: 90_000 });
    await page.waitForTimeout(300);
    const pdf = await page.pdf({ width: `${S.w}px`, height: `${S.h}px`, printBackground: true, margin: { top: 0, right: 0, bottom: 0, left: 0 } });
    const { url } = await storeBytes(`katalogoi/${key}-${Date.now().toString(36)}.pdf`, Buffer.from(pdf), "application/pdf");
    return { url };
  } finally {
    await browser.close();
  }
}
