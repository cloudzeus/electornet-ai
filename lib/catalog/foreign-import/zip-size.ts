import { createInflateRaw } from "node:zlib";

/**
 * Χωρά το αποσυμπιεσμένο περιεχόμενο ενός zip (.xlsx) σε `max` bytes; Ένα αρχείο 1 MB μπορεί να ανοίγει σε πολλά GB και να
 * ρίξει τον server. Δεν πιστεύουμε τα μεγέθη που δηλώνει το ίδιο το αρχείο: μετράμε ό,τι βγαίνει πραγματικά, χωρίς να το κρατάμε.
 */
export async function zipFits(buf: Uint8Array, max: number): Promise<boolean> {
  const b = Buffer.from(buf.buffer, buf.byteOffset, buf.byteLength);
  const end = b.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
  if (end < 0 || end + 22 > b.length) return true; // δεν είναι zip: το λέει ο αναγνώστης του .xlsx
  let at = b.readUInt32LE(end + 16), left = max;
  for (let n = b.readUInt16LE(end + 10); n > 0; n--) {
    if (at + 46 > b.length || b.readUInt32LE(at) !== 0x02014b50) return false;
    const method = b.readUInt16LE(at + 10), size = b.readUInt32LE(at + 20), head = b.readUInt32LE(at + 42);
    at += 46 + b.readUInt16LE(at + 28) + b.readUInt16LE(at + 30) + b.readUInt16LE(at + 32);
    if (head + 30 > b.length) return false;
    const from = head + 30 + b.readUInt16LE(head + 26) + b.readUInt16LE(head + 28), data = b.subarray(from, from + size);
    left -= method === 8 ? await inflated(data, left) : data.length;
    if (left < 0) return false;
  }
  return true;
}

const inflated = (data: Uint8Array, max: number) => new Promise<number>((done) => {
  const z = createInflateRaw();
  let n = 0;
  z.on("data", (c: Buffer) => { n += c.length; if (n > max) { z.destroy(); done(n); } });
  z.on("end", () => done(n)); z.on("error", () => done(n)); // χαλασμένο κομμάτι: το λέει ο αναγνώστης του .xlsx
  z.end(data);
});
