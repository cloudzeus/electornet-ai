import test from "node:test";
import assert from "node:assert/strict";
import { applyPathAi, pathAiUser, readPathAi, type PathAiAsk, type PathAiOption } from "./path-ai-core";
import type { PathScore } from "@/lib/data-import";

const options: PathAiOption[] = [
  { id: "mon", path: "Computing › Οθόνες Υπολογιστών › Όλες οι οθόνες" },
  { id: "router", path: "Computing › Networking › Modems, Routers" },
  { id: "aircool", path: "Κλιματισμός & Θέρμανση › Ανεμιστήρες › Air Cooler" },
];
const asks: PathAiAsk[] = [
  { key: "display > monitor", path: "Display > Monitor", rows: 32, names: ["ACER MONITOR GAMING"] },
  { key: "cpu > cpu cooler", path: "CPU > CPU Cooler", rows: 25, names: ["BEQUIET CPU AIR COOLER"] },
  { key: "networking > routers", path: "Networking > Routers", rows: 5, names: ["EDIMAX ROUTER"] },
];
const pathOf = (id: string) => options.find((o) => o.id === id)?.path;

test("pathAiUser: κατηγορίες αριθμημένες, διαδρομές με k", () => {
  const u = pathAiUser(options, asks);
  assert.equal(u.categories[0], "1. Computing › Οθόνες Υπολογιστών › Όλες οι οθόνες");
  assert.deepEqual(u.paths[1], { k: 2, path: "CPU > CPU Cooler", items: 25, names: ["BEQUIET CPU AIR COOLER"] });
});

test("readPathAi: μόνο δικές μας ρίζες, μόνο ρωτημένες διαδρομές, n εκτός λίστας πετιέται, null = καμία", () => {
  const r = readPathAi({ summary: "Πληροφορική", roots: ["Computing", "Ανύπαρκτη"], paths: [{ k: 1, n: 1, why: "οθόνες" }, { k: 2, n: null }, { k: 3, n: 99 }, { k: 9, n: 2 }, { k: 1, n: 3 }] }, options, asks);
  assert.deepEqual(r.profile, { summary: "Πληροφορική", roots: ["Computing"] });
  assert.deepEqual(r.picks, [{ key: "display > monitor", categoryId: "mon", why: "οθόνες" }, { key: "cpu > cpu cooler", categoryId: null, why: "" }]);
  assert.deepEqual(readPathAi("σκουπίδια", options, asks), { profile: null, picks: [] });
});

const P = (key: string, cands: PathScore["candidates"], pick: string | null, sure = false): PathScore => ({ key, path: key, raws: [key], rows: 5, names: [], candidates: cands, pick, sure });
const C = (categoryId: string, kinds: PathScore["candidates"][number]["kinds"], share = 0.5): PathScore["candidates"][number] => ({ categoryId, score: 1, share, rows: 5, kinds, evidence: ["τεκμήριο"] });

test("applyPathAi: αδύναμη πρόταση εκτός τομέα φεύγει· του AI πρώτη, ποτέ βέβαιη· βέβαιη μένει πρώτη", () => {
  const profile = { summary: "", roots: ["Computing"] };
  const [cooler, monitor, routers, keep] = applyPathAi([
    P("cpu > cpu cooler", [C("aircool", ["keywords"])], "aircool"),
    P("display > monitor", [C("aircool", ["specs"])], "aircool"),
    P("networking > routers", [C("router", ["path", "specs"]), C("mon", ["keywords"])], "router", true),
    P("x", [C("aircool", ["path"])], "aircool"),
  ], profile, [
    { key: "cpu > cpu cooler", categoryId: null, why: "" },
    { key: "display > monitor", categoryId: "mon", why: "οθόνες υπολογιστή" },
    { key: "networking > routers", categoryId: "router", why: "router" },
  ], pathOf);
  assert.deepEqual(cooler.candidates, []); assert.equal(cooler.pick, null);
  assert.equal(monitor.pick, "mon"); assert.equal(monitor.sure, false); assert.deepEqual(monitor.candidates.map((c) => c.kinds), [["ai"]]);
  assert.equal(routers.sure, true); assert.equal(routers.candidates[0].categoryId, "router"); assert.deepEqual(routers.candidates[0].kinds, ["path", "specs", "ai"]);
  assert.equal(keep.candidates.length, 1, "τεκμήριο διαδρομής εκτός τομέα μένει");
  assert.equal(applyPathAi([P("cpu > cpu cooler", [C("aircool", ["keywords"])], "aircool")], null, [], pathOf)[0].pick, "aircool", "χωρίς ανάλυση: τίποτα δεν αλλάζει");
});
