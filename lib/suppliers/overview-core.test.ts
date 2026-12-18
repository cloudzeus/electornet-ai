import { test } from "node:test";
import assert from "node:assert/strict";
import { decide, feedCounts, feedFlow, feedReason, group, requestFlow, type Facts, type Req } from "./overview-core";

const day = (d: Date) => d.toISOString().slice(5, 10);
const req = (x: Partial<Req>): Req => ({ id: "r1", number: "ΑΠ-2026-001", status: "sent", why: null, turn: "supplier", sentAt: new Date("2026-12-01"), openedAt: null, submittedAt: null, closedAt: null, askedAt: null, dueAt: new Date("2026-12-20"), files: 0, open: 0, hubStep: null, lateDays: 0, ...x });
const facts = (x: Partial<Facts>): Facts => ({ id: "s1", mail: true, gaps: 4, feed: null, feedName: "XML", mapped: true, noPrice: 0, feedAt: null, req: null, ...x });
const kinds = (r: Req | null, mail = true) => requestFlow(r, mail, day).map((s) => s.kind).join(",");

test("feedCounts: είδος με λόγο που το μπλοκάρει δεν μετρά στο «για πέρασμα»", () => {
  const c = feedCounts({ review: 2701, error: 3, done: 10, waiting: 2, queued: 1, skipped: 5 }, 260);
  assert.deepEqual(c, { total: 2722, review: 2441, problems: 263, queued: 3, done: 10, skipped: 5 });
  const { flow, split } = feedFlow(c, "XML");
  assert.deepEqual(flow.map((s) => s.kind), ["done", "todo", "now", "stuck", "now", "done"]);
  assert.deepEqual([flow[1].label, flow[1].value, flow[3].value], ["Τα αφήσαμε εκτός", "5", "263"]);
  // τα στάδια μετά το σύνολο αθροίζουν στο σύνολο
  assert.equal(c.skipped + c.review + c.problems + c.queued + c.done, c.total);
  assert.deepEqual(split, [[10, "done"], [2444, "now"], [263, "stuck"], [5, "todo"]]);
  assert.deepEqual(feedFlow(feedCounts({ done: 47 }, 0), "PIM").flow.map((s) => s.kind), ["done", "todo", "todo", "todo", "todo", "done"]);
});

test("requestFlow: σταματά στο πρώτο βήμα που δεν έγινε", () => {
  assert.equal(kinds(null), "now,todo,todo,todo,todo,todo");
  assert.equal(kinds(null, false), "stuck,todo,todo,todo,todo,todo");
  assert.equal(kinds(req({ status: "draft" })), "stuck,todo,todo,todo,todo,todo");
  assert.equal(kinds(req({})), "done,now,todo,todo,todo,todo");
  assert.equal(kinds(req({ status: "opened", openedAt: new Date("2026-12-02"), lateDays: 2 })), "done,done,stuck,todo,todo,todo");
  assert.equal(requestFlow(req({ status: "opened", lateDays: 2 }), true, day)[2].value, "άργησε 2 μέρες");
  assert.equal(kinds(req({ status: "submitted", files: 2, open: 7 })), "done,done,done,stuck,todo,todo");
  assert.equal(kinds(req({ status: "submitted", files: 1, hubStep: 3 })), "done,done,done,done,now,todo");
  assert.equal(requestFlow(req({ status: "submitted", files: 1, hubStep: 3 }), true, day)[4].value, "βήμα 3 από 5");
  assert.equal(kinds(req({ status: "done", files: 3, closedAt: new Date("2026-12-13") })), "done,done,done,done,done,done");
});

test("decide: πρώτα ό,τι περιμένει εμάς", () => {
  const feed = feedCounts({ review: 2701 }, 260);
  assert.deepEqual(decide(facts({ feed }), day), { state: "us", now: "2.441 είδη περιμένουν να τα περάσεις", act: { label: "Πέρασε τα είδη", href: "/admin/catalog/templates/xml" } });
  assert.equal(decide(facts({ feed, mapped: false }), day).act?.label, "Ρύθμισε το XML");
  assert.equal(decide(facts({ feed: feedCounts({ review: 5, done: 90 }, 5) }), day).act?.href, null);
  assert.equal(decide(facts({ feed: feedCounts({ done: 91 }, 0), feedName: "PIM", noPrice: 12 }), day).act?.label, "Ζήτα τιμές");
  assert.equal(decide(facts({ feed: feedCounts({ done: 91 }, 0), noPrice: 12, mail: false }), day).tone, "bad");
  const sub = decide(facts({ req: req({ status: "submitted", turn: "us", files: 2 }) }), day);
  assert.deepEqual([sub.state, sub.act?.label, sub.act?.href], ["us", "Έλεγξε τα αρχεία", "/admin/promithies/r1"]);
  assert.equal(decide(facts({ req: req({ status: "submitted", turn: "us", hubStep: 3 }) }), day).act?.label, "Συνέχισε την εισαγωγή");
  const late = decide(facts({ req: req({ status: "opened", lateDays: 2 }) }), day);
  assert.deepEqual([late.state, late.tone, late.now], ["them", "late", "ΑΠ-2026-001 · άργησε 2 μέρες"]);
  assert.equal(decide(facts({}), day).act?.label, "Στείλε αίτημα");
  assert.deepEqual(decide(facts({ mail: false }), day), { state: "us", tone: "bad", now: "Δεν έχουμε email του", act: { label: "Βάλε email", href: null } });
  assert.equal(decide(facts({ gaps: 0 }), day).state, "ok");
  // κλειστό αίτημα δεν κρατά τον προμηθευτή στο «περιμένουμε»: αν έχει κενά, ξαναζητάμε
  const closed = decide(facts({ req: req({ status: "done", closedAt: new Date("2026-12-13") }) }), day);
  assert.deepEqual([closed.act?.label, closed.now], ["Στείλε αίτημα", "Το ΑΠ-2026-001 έκλεισε, μένουν ακόμη κενά"]);
  assert.equal(decide(facts({}), day).now, "Δεν του έχουμε ζητήσει τίποτα");
  assert.equal(decide(facts({ gaps: 0, req: req({ status: "done", closedAt: new Date("2026-12-13") }) }), day).now, "Έστειλε όσα ζητήσαμε, 12-13");
});

test("ομάδες προβλημάτων ανά αιτία, με έως τρία δείγματα", () => {
  const items = [
    { sku: "#4", problem: "Το προϊόν στη θέση 4 δεν έχει SKU — χωρίς αυτό δεν μπορεί να εισαχθεί.", error: null, status: "review" },
    { sku: "A1", problem: "Το SKU «A1» υπάρχει και στη θέση 2 του feed — κρατήθηκε το πρώτο.", error: null, status: "review" },
    { sku: "A2", problem: "Το SKU «A2» υπάρχει και στη θέση 7 του feed — κρατήθηκε το πρώτο.", error: null, status: "review" },
    { sku: "B1", problem: null, error: "Δεν βρέθηκε κατηγορία · άλλο", status: "error" },
  ];
  const g = group(items, feedReason, (x) => [x.sku, "", x.problem ?? x.error ?? ""]);
  assert.deepEqual(g.map((p) => [p.text, p.n]), [["με διπλό κωδικό (SKU)", 2], ["χωρίς κωδικό (SKU)", 1], ["δεν πέρασαν: Δεν βρέθηκε κατηγορία", 1]]);
  assert.equal(feedReason({ problem: "Η κατηγορία δεν αντιστοιχεί.", error: null, status: "review" }), "· Η κατηγορία δεν αντιστοιχεί.");
  assert.equal(group([1, 2, 3, 4, 5], () => "x", (x) => [String(x), "", ""], (x) => x)[0].rows.length, 3);
  assert.equal(group([1, 2, 3, 4, 5], () => "x", (x) => [String(x), "", ""], (x) => x)[0].n, 15);
});
