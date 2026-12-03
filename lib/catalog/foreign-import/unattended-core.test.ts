import { test } from "node:test";
import assert from "node:assert/strict";
import { engineSteps, cacheByName } from "./unattended-core";
import { xmlEngineOpts } from "@/lib/catalog/xml-import/link-core";
import { DEFAULT_POLICY } from "@/lib/catalog/xml-import/policy-core";

test("XML (χωρίς άνθρωπο): χωρίς καταρράκτη κατηγοριών, χωρίς μνήμη κατηγοριών, τιμές από κρυφή μνήμη· η οθόνη όπως πριν", () => {
  const xml = xmlEngineOpts({ policy: DEFAULT_POLICY, priceMode: "retail" });
  assert.deepEqual(xml, { policy: DEFAULT_POLICY, priceMode: "retail", enrich: { icecat: false, eprel: false }, unattended: true });
  assert.equal(xmlEngineOpts({ policy: DEFAULT_POLICY, priceMode: null }).priceMode, "cost");
  assert.deepEqual(engineSteps(xml.unattended), { cascade: false, rememberCategories: false, cachedValues: true });
  assert.deepEqual(engineSteps(undefined), { cascade: true, rememberCategories: true, cachedValues: false });
});

test("cacheByName: ο φορτωτής καλείται μόνο για ονόματα που λείπουν ή έληξαν (10 λεπτά)", async () => {
  const calls: string[][] = [];
  let now = 0;
  const load = async (names: string[]) => { calls.push(names); return Object.fromEntries(names.filter((n) => n !== "Κενό").map((n) => [n.toLowerCase(), { values: [{ value: `${n}-v`, count: 1 }], distinct: 1 }])); };
  const get = cacheByName(load, (n) => n.toLowerCase(), 600_000, () => now);
  assert.deepEqual(Object.keys(await get(["Χρώμα", "Ισχύς", "Κενό"])), ["χρώμα", "ισχύς"]);
  // ξανά τα ίδια (και ένα νέο): μόνο το νέο φορτώνεται· το «Κενό» (χωρίς τιμές) δεν ξαναρωτιέται
  const r = await get(["Χρώμα", "Κενό", "Βάρος"]);
  assert.deepEqual(calls, [["Χρώμα", "Ισχύς", "Κενό"], ["Βάρος"]]);
  assert.equal(r["χρώμα"].values[0].value, "Χρώμα-v");
  now = 600_001;
  await get(["Χρώμα"]);
  assert.deepEqual(calls.at(-1), ["Χρώμα"]);
});
