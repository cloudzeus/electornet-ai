import sharp from "sharp";

/** Μεγαλώνει μια μάσκα 0/1 κατά r pixel προς κάθε πλευρά (τετράγωνο). */
function grow(src: Uint8Array, w: number, h: number, r: number): Uint8Array {
  const mid = new Uint8Array(src.length), out = new Uint8Array(src.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (src[y * w + x]) mid.fill(1, y * w + Math.max(0, x - r), y * w + Math.min(w - 1, x + r) + 1);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (mid[y * w + x]) for (let k = Math.max(0, y - r); k <= Math.min(h - 1, y + r); k++) out[k * w + x] = 1;
  return out;
}

/**
 * Λευκή συσκευή σε λευκό φόντο: το μοντέλο κρατά το περίγραμμα και σβήνει το σώμα. Ξεκινάμε από τις άκρες της φωτογραφίας και
 * περνάμε μόνο από σίγουρο φόντο (διάφανο στο μοντέλο ΚΑΙ στο χρώμα της γωνίας)· ό,τι δεν φτάνουμε είναι κλεισμένο μέσα στο
 * προϊόν και ξαναγίνεται αδιαφανές, με τα χρώματα της αρχικής φωτογραφίας. Το περίγραμμα «παχαίνει» πρώτα κατά r, ώστε μικρά
 * κενά του να μη στάζουν μέσα. Το γέμισμα μένει μέσα στο κουτί που ορίζει ό,τι είναι σίγουρα προϊόν (για το μοντέλο ή επειδή
 * έχει άλλο χρώμα από το φόντο), ώστε η «αχλή» του μοντέλου γύρω από μια άκρη που δεν φαίνεται (λευκό πάνω σε λευκό) να μη
 * γίνεται εξόγκωμα· έξω από το γέμισμα η αχλή σβήνει.
 */
export async function fillBody(orig: Buffer, cut: Buffer): Promise<Buffer> {
  const { data: m, info: { width: w, height: h } } = await sharp(cut).ensureAlpha().extractChannel(3).raw().toBuffer({ resolveWithObject: true });
  const o = await sharp(orig).flatten({ background: "#ffffff" }).resize(w, h, { fit: "fill" }).removeAlpha().raw().toBuffer();
  const n = w * h, r = Math.max(2, Math.round(Math.max(w, h) / 256));
  const wall = new Uint8Array(n);
  let x0 = w, x1 = -1, y0 = h, y1 = -1;
  for (let i = 0; i < n; i++) {
    const tinted = Math.abs(o[i * 3] - o[0]) + Math.abs(o[i * 3 + 1] - o[1]) + Math.abs(o[i * 3 + 2] - o[2]) > 24;
    if (m[i] >= 24 || tinted) wall[i] = 1;
    if (m[i] >= 128 || tinted) { const x = i % w, y = (i / w) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  if (x1 < 0) return cut;
  const thick = grow(wall, w, h, r), seen = new Uint8Array(n), q = new Int32Array(n);
  let head = 0, tail = 0;
  const push = (i: number) => { if (!seen[i] && !thick[i]) { seen[i] = 1; q[tail++] = i; } };
  for (let x = 0; x < w; x++) { push(x); push(n - w + x); }
  for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
  while (head < tail) { const i = q[head++], x = i % w; if (x) push(i - 1); if (x < w - 1) push(i + 1); if (i >= w) push(i - w); if (i < n - w) push(i + w); }
  const outside = grow(seen, w, h, r * 2), a = Buffer.alloc(n);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) a[i] = !outside[i] && x >= x0 && x <= x1 && y >= y0 && y <= y1 ? 255 : Math.max(0, Math.round((m[i] - 64) * 1.335));
  // ελαφρύ θόλωμα μόνο στη μάσκα: το όριο του γεμίσματος να μη βγαίνει σκαλοπάτι
  const alpha = await sharp(a, { raw: { width: w, height: h, channels: 1 } }).blur(0.8).extractChannel(0).raw().toBuffer();
  return sharp(o, { raw: { width: w, height: h, channels: 3 } }).joinChannel(alpha, { raw: { width: w, height: h, channels: 1 } }).png().toBuffer();
}
