import { test } from "node:test";
import assert from "node:assert/strict";
import { frameZoom } from "./bg-frame";

const img = (w: number, h: number, m: number) => { const a = new Uint8Array(w * h * 4).fill(255); for (let y = m; y < h - m; y++) for (let x = m; x < w - m; x++) a.set([20, 30, 90, 255], (y * w + x) * 4); return a; };

test("frameZoom: λευκό περιθώριο 30px σε 1920×447 (κλίμακα 400×93) θέλει 120 %", () => assert.equal(frameZoom(img(400, 93, 6), 400, 93), 120));
test("frameZoom: χωρίς περιθώριο ή μονόχρωμη εικόνα → null", () => { assert.equal(frameZoom(img(100, 50, 0), 100, 50), null); assert.equal(frameZoom(new Uint8Array(100 * 50 * 4).fill(255), 100, 50), null); });
