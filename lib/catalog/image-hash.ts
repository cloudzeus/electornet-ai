import sharp from "sharp";

/**
 * Οπτικό αποτύπωμα εικόνας (dHash 16×16 = 256 bit): γκρι, 17×16 pixel, και για κάθε
 * pixel «είναι πιο φωτεινό από το δεξί του;». Η ίδια λήψη σε άλλο μέγεθος, άλλη
 * συμπίεση ή άλλο format δίνει σχεδόν το ίδιο αποτύπωμα· άλλη γωνία του ίδιου
 * προϊόντος δίνει άλλο.
 */
export async function dHash(input: Buffer): Promise<string> {
  const W = 17, H = 16;
  const px = await sharp(input).flatten({ background: "#fff" }).greyscale().resize(W, H, { fit: "fill", kernel: "cubic" }).raw().toBuffer();
  let hex = "", nibble = 0, bits = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W - 1; x++) {
    nibble = (nibble << 1) | (px[y * W + x] > px[y * W + x + 1] ? 1 : 0);
    if (++bits === 4) { hex += nibble.toString(16); nibble = 0; bits = 0; }
  }
  return hex;
}

export { hamming } from "./image-same";
