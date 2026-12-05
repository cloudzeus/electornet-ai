import { readFile } from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import sharp from "sharp";
import { getBunny } from "@/lib/media/cdn";
import { storeBytes } from "@/lib/media/storage";
import { allowedCdnUrl, cdnHosts } from "@/lib/security/url-allow";
import { resolveInside } from "@/lib/security/local-path";

/** Bytes εικόνας από το site: αρχείο του public/ (/…) ή το CDN μας. Οτιδήποτε άλλο → null (όχι ξένοι servers). */
export async function loadImageSource(src: string): Promise<Buffer | null> {
  if (src.startsWith("/") && !src.startsWith("//")) {
    const file = resolveInside(path.join(process.cwd(), "public"), src.split(/[?#]/)[0]);
    return file ? readFile(file) : null;
  }
  // ακριβές host του CDN μετά από ανάλυση (όχι startsWith: «…b-cdn.net@άλλο-host», «…b-cdn.net.evil.com»)
  const u = allowedCdnUrl(src, cdnHosts((await getBunny()).cdnUrl));
  if (!u) return null;
  const r = await fetch(u, { redirect: "error", signal: AbortSignal.timeout(15000) });
  return r.ok ? Buffer.from(await r.arrayBuffer()) : null;
}

export const EMAIL_MAX_W = 1200;
const NAME: Record<string, string> = { jpeg: "JPG", png: "PNG", gif: "GIF", webp: "WebP", avif: "AVIF", heif: "HEIC", svg: "SVG", tiff: "TIFF" };
export type EmailImage = { url: string; from: string; to: string; w: number; h: number; kb: number; converted: boolean };

/**
 * Εικόνα για newsletter: Gmail / Outlook δείχνουν μόνο JPG, PNG και GIF. Ό,τι άλλο (WebP, AVIF, SVG, TIFF) γίνεται αντίγραφο
 * JPG σε λευκό — ή PNG όταν έχει διαφάνεια — έως 1200px πλάτος (καθαρό και σε οθόνες retina στα 600px του email). Το ίδιο
 * και για JPG/PNG πάνω από 1200px, για να μη βαραίνει το μήνυμα (το Gmail κόβει τα βαριά). Τα GIF μένουν ως έχουν (κίνηση).
 * Το αντίγραφο γράφεται μία φορά (ίδια πηγή → ίδιο όνομα «….email.jpg»), το πρωτότυπο της βιβλιοθήκης δεν αλλάζει.
 */
export async function prepareEmailImage(src: string): Promise<{ ok: true; image: EmailImage } | { ok: false; error: string }> {
  let bytes: Buffer | null;
  try { bytes = await loadImageSource(src); } catch { bytes = null; }
  if (!bytes) return { ok: false, error: "Η εικόνα δεν βρέθηκε. Διάλεξέ τη από τη βιβλιοθήκη ή ανέβασέ τη ξανά." };
  let m: Awaited<ReturnType<ReturnType<typeof sharp>["metadata"]>>;
  try { m = await sharp(bytes).metadata(); } catch { m = {} as typeof m; }
  const fmt = m.format ?? "";
  if (!fmt || !m.width || !m.height) return { ok: false, error: /\.hei[cf](\?|$)/i.test(src) ? "Οι φωτογραφίες HEIC του iPhone δεν διαβάζονται εδώ. Άνοιξέ τη και αποθήκευσέ τη ως JPG, μετά ανέβασέ τη ξανά." : "Το αρχείο δεν είναι εικόνα που διαβάζεται. Χρησιμοποίησε JPG ή PNG." };
  const from = NAME[fmt] ?? fmt.toUpperCase();
  const kb = (n: number) => Math.round(n / 1024);
  const ready = fmt === "jpeg" || fmt === "png";
  if (fmt === "gif" || (ready && m.width <= EMAIL_MAX_W)) return { ok: true, image: { url: src, from, to: from, w: m.width, h: m.height, kb: kb(bytes.length), converted: false } };
  // διαφάνεια που φαίνεται: PNG· αλλιώς JPG (πολύ μικρότερο)
  const alpha = !!m.hasAlpha && (fmt === "svg" || (await sharp(bytes).extractChannel("alpha").stats().then((s) => s.channels[0].min < 250).catch(() => true)));
  const base = sharp(bytes, { density: fmt === "svg" ? 300 : undefined, animated: false }).rotate().resize({ width: EMAIL_MAX_W, withoutEnlargement: fmt !== "svg" });
  const out = alpha ? await base.png({ compressionLevel: 9, palette: true }).toBuffer({ resolveWithObject: true }) : await base.flatten({ background: "#ffffff" }).jpeg({ quality: 82, mozjpeg: true }).toBuffer({ resolveWithObject: true });
  const ext = alpha ? "png" : "jpg";
  const rel = `email/${createHash("sha1").update(src).digest("hex").slice(0, 20)}.email.${ext}`;
  const { url } = await storeBytes(rel, out.data, alpha ? "image/png" : "image/jpeg");
  return { ok: true, image: { url, from, to: alpha ? "PNG" : "JPG", w: out.info.width, h: out.info.height, kb: kb(out.data.length), converted: true } };
}
