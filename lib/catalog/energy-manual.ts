import { db } from "@/lib/db";
import { storeBytes, mediaPath } from "@/lib/media/storage";

/** Οι δύο κλίμακες που χρησιμοποιεί σήμερα το EPREL, με τις κλάσεις τους (νεότερη πρώτη). */
export const ENERGY_SCALES: Record<string, string[]> = {
  "A-G": ["A", "B", "C", "D", "E", "F", "G"],
  "A+++-D": ["A+++", "A++", "A+", "A", "B", "C", "D"],
};

/** Χειροκίνητη καταχώριση ενεργειακής ετικέτας: κλάση + κλίμακα + φωτογραφία πινακίδας CE ως απόδειξη. */
export async function saveManualEnergyLabel(
  productId: string,
  opts: { cls: string; scale: string; photo?: { bytes: Buffer; filename: string; mime: string } },
): Promise<{ ok: true; ceImageUrl: string | null } | { ok: false; error: string }> {
  const classes = ENERGY_SCALES[opts.scale];
  if (!classes) return { ok: false, error: "Άγνωστη κλίμακα." };
  if (!classes.includes(opts.cls)) return { ok: false, error: `Η κλάση «${opts.cls}» δεν ανήκει στην κλίμακα ${opts.scale}.` };

  const existing = await db.energyLabel.findUnique({ where: { productId }, select: { ceImageUrl: true } });
  let ceImageUrl = existing?.ceImageUrl ?? null;
  if (opts.photo) {
    const ext = opts.photo.mime === "image/png" ? "png" : opts.photo.mime === "image/webp" ? "webp" : "jpg";
    const { url } = await storeBytes(mediaPath(productId, opts.photo.filename, ext), opts.photo.bytes, opts.photo.mime);
    ceImageUrl = url;
  }
  if (!ceImageUrl) return { ok: false, error: "Χρειάζεται φωτογραφία της πινακίδας CE ως απόδειξη." };

  await db.energyLabel.upsert({
    where: { productId },
    update: { class: opts.cls, scale: opts.scale, source: "manual", ceImageUrl, eprelId: null, eprelRegistrationNumber: null, labelUrl: null, ficheUrl: null },
    create: { productId, class: opts.cls, scale: opts.scale, source: "manual", ceImageUrl },
  });
  return { ok: true, ceImageUrl };
}
