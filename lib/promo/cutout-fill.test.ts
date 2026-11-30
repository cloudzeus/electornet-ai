import { test } from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { fillBody } from "./cutout-fill";

const N = 96;
/** Λευκό «πλυντήριο» 20..75 με γκρι περίγραμμα 2 px πάνω σε λευκό φόντο· `gap` = κενό 3 px στο περίγραμμα, όπως το αφήνει το μοντέλο. */
async function scene(gap: boolean) {
  const rgb = Buffer.alloc(N * N * 3, 255), alpha = Buffer.alloc(N * N, 0);
  for (let y = 20; y <= 75; y++) for (let x = 20; x <= 75; x++) {
    const rim = x < 22 || x > 73 || y < 22 || y > 73;
    if (!rim) continue;
    rgb.fill(150, (y * N + x) * 3, (y * N + x) * 3 + 3);
    if (!(gap && y < 22 && x >= 40 && x <= 42)) alpha[y * N + x] = 255; // το μοντέλο κράτησε μόνο το περίγραμμα
  }
  if (gap) for (let x = 40; x <= 42; x++) for (let y = 20; y < 22; y++) rgb.fill(255, (y * N + x) * 3, (y * N + x) * 3 + 3);
  const orig = await sharp(rgb, { raw: { width: N, height: N, channels: 3 } }).png().toBuffer();
  const cut = await sharp(rgb, { raw: { width: N, height: N, channels: 3 } }).joinChannel(alpha, { raw: { width: N, height: N, channels: 1 } }).png().toBuffer();
  const out = await sharp(await fillBody(orig, cut)).ensureAlpha().extractChannel(3).raw().toBuffer();
  return (x: number, y: number) => out[y * N + x];
}

test("λευκό σώμα μέσα σε περίγραμμα ξαναγίνεται αδιαφανές, το φόντο μένει διάφανο", async () => {
  const a = await scene(false);
  assert.equal(a(48, 48), 255);
  assert.equal(a(30, 60), 255);
  assert.equal(a(5, 5), 0);
  assert.equal(a(90, 48), 0);
});

test("μικρό κενό στο περίγραμμα δεν αδειάζει το σώμα", async () => {
  const a = await scene(true);
  assert.equal(a(48, 48), 255);
  assert.equal(a(41, 30), 255);
  assert.equal(a(41, 5), 0);
});
