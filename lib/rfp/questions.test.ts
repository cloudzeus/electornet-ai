import { test } from "node:test";
import assert from "node:assert/strict";
import { nextQuestion, progress, SPACE_TEMPLATES, spaceFromTemplate } from "./questions";
import type { RfpSpaceDoc } from "./types";

const clarify = async (id: string) =>
  id === "ac" ? { noun: "κλιματιστικό", qs: [{ q: "Θέλετε και θέρμανση;", options: [{ label: "Ψύξη και θέρμανση", say: "ψύξη και θέρμανση" }, { label: "Μόνο ψύξη", say: "μόνο ψύξη" }] }] } : null;

const space = (facts: Record<string, string>, items: { categoryId: string | null; answers?: Record<string, string> }[] = []): RfpSpaceDoc => ({
  id: "s1", name: "Δωμάτιο", qty: 25, facts,
  items: items.map((i, n) => ({ id: `i${n}`, categoryId: i.categoryId, title: "Κλιματιστικό", qty: 1, answers: i.answers ?? {}, derived: null })),
});
const rfp = (spaces: RfpSpaceDoc[], extra: Partial<{ wantedBy: unknown; installation: unknown; budget: unknown }> = {}) =>
  ({ projectKind: "hotel", spaces, wantedBy: null, installation: null, budget: null, ...extra });

const FULL = { "τετραγωνικά": "18", "άτομα": "2", "προσανατολισμός": "νότιος", "όροφος": "2ος" };
const DONE = { wantedBy: new Date(), installation: "yes", budget: 1 };

test("πρώτα τα τετραγωνικά του πρώτου χώρου", async () => {
  const q = await nextQuestion(rfp([space({}, [{ categoryId: "ac" }])]), clarify);
  assert.equal(q?.scope, "space");
  assert.equal(q?.key, "τετραγωνικά");
  assert.equal(q?.spaceId, "s1");
  assert.ok(q!.why.length > 10);
});

test("όταν ο χώρος απαντήθηκε, πάει στο είδος", async () => {
  const q = await nextQuestion(rfp([space(FULL, [{ categoryId: "ac" }])]), clarify);
  assert.equal(q?.scope, "item");
  assert.equal(q?.itemId, "i0");
  assert.deepEqual(q?.options, ["Ψύξη και θέρμανση", "Μόνο ψύξη"]);
});

test("είδος χωρίς κατηγορία δεν γεννά ερώτηση", async () => {
  const q = await nextQuestion(rfp([space(FULL, [{ categoryId: null }])], DONE), clarify);
  assert.equal(q, null);
});

test("κατηγορία χωρίς ερωτήσεις στο RAG δεν γεννά ερώτηση", async () => {
  const q = await nextQuestion(rfp([space(FULL, [{ categoryId: "άγνωστη" }])], DONE), clarify);
  assert.equal(q, null);
});

test("στο τέλος οι ερωτήσεις έργου, μετά τίποτα", async () => {
  const answered = [space(FULL, [{ categoryId: "ac", answers: { "Θέλετε και θέρμανση;": "Μόνο ψύξη" } }])];
  const q = await nextQuestion(rfp(answered), clarify);
  assert.equal(q?.scope, "project");
  assert.equal(q?.key, "wantedBy");
  assert.equal(await nextQuestion(rfp(answered, DONE), clarify), null);
});

test("κενό αίτημα: καμία ερώτηση πριν μπει χώρος", async () => {
  assert.equal((await nextQuestion(rfp([]), clarify))?.scope, "project");
});

test("progress μετρά απαντημένες προς σύνολο", async () => {
  const p = await progress(rfp([space({ "τετραγωνικά": "18" }, [{ categoryId: "ac" }])]), clarify);
  assert.equal(p.answered, 1);
  assert.ok(p.total >= 6);
  assert.ok(p.answered < p.total);
});

test("τα πρότυπα χώρων καλύπτουν κάθε τύπο έργου", () => {
  for (const kind of ["hotel", "food", "office", "retail", "other"]) assert.ok(SPACE_TEMPLATES[kind]?.length);
  const s = spaceFromTemplate("hotel", "Δωμάτιο standard");
  assert.equal(s?.name, "Δωμάτιο standard");
  assert.ok(s!.items.length >= 2);
  assert.equal(s!.qty, 1);
  assert.equal(spaceFromTemplate("hotel", "Ανύπαρκτος"), null);
});

test("«Προτιμώ να μην πω» μετράει ως απάντηση και δεν ξαναρωτιέται", async () => {
  const base = rfp([space(FULL, [])], { wantedBy: new Date(), installation: "Ναι" });
  assert.equal((await nextQuestion(base, clarify))?.key, "budget");
  const refused = { ...base, answers: { budget: "Προτιμώ να μην πω" } };
  assert.equal(await nextQuestion(refused, clarify), null);
  const p = await progress(refused, clarify);
  assert.equal(p.answered, p.total);
});
