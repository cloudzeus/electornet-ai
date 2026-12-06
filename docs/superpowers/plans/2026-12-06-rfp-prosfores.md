# Αίτημα προσφοράς (RFP) για επαγγελματίες — πλάνο υλοποίησης

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ο εγκεκριμένος B2B πελάτης υποβάλλει αίτημα προσφοράς σε μία οθόνη και ο χειριστής το διαχειρίζεται, φτιάχνει προσφορά με επιλογές και ζητά ειδικές τιμές από προμηθευτές.

**Architecture:** Το αίτημα είναι έγγραφο (`Rfp.spaces Json`), όσα έχουν δική τους ζωή είναι πίνακες (`RfpQuoteLine`, `RfpSupplierRequest`). Οι ερωτήσεις είναι ντετερμινιστικά δεδομένα (`lib/rfp/questions.ts` + τα υπάρχοντα `advisor-clarify` του RAG)· AI μόνο στην πρώτη πρόταση του πελάτη. Το μοτίβο κώδικα αντιγράφει το `lib/service/*` (core + store + queue + σελίδες).

**Tech Stack:** Next.js 16 App Router, server components, Prisma/Postgres, Tailwind 4, lucide-react, `lib/email/send`, `lib/ai/openrouter`.

**Spec:** `docs/superpowers/specs/2026-12-06-rfp-prosfores-design.md` · Mockup: `docs/mockups/rfp/index.html`

## Global Constraints

- Καμία κλήση στο SoftOne, καμία εγγραφή ERP.
- Κατάστημα adaptive 360 px → desktop· διαχείριση μόνο desktop· καμία οριζόντια κύλιση.
- Μεγέθη με `text-[length:var(--fs-NN)]`, χρώματα με τα `--eu-*`. Εικονίδια lucide, όχι emoji.
- Όλα τα κείμενα στα ελληνικά, χωρίς θαυμαστικά, χωρίς κεφαλαία-με-αραίωση.
- Οι δημόσιες σελίδες `/epaggelmaties/prosfora*` παίρνουν `robots: { index: false, follow: false }` και δεν μπαίνουν στο `app/sitemap.ts`.
- Τεστ με `node --test` μέσω `tsx` όπως τα υπάρχοντα `*.test.ts`.
- Η SQL μετανάστευση γράφεται σε αρχείο `prisma/sql/2026-12-06-rfp.sql` και ΔΕΝ εκτελείται από τον υλοποιητή — την τρέχει ο χρήστης.

## Review Focus

1. Ο πελάτης υποβάλλει αίτημα με κανέναν χώρο ή κανένα είδος → πρέπει να απορρίπτεται με σαφές μήνυμα, όχι να δημιουργεί κενό RFP.
2. Δύο καρτέλες του ίδιου πελάτη γράφουν ταυτόχρονα το ίδιο πρόχειρο → η τελευταία εγγραφή δεν πρέπει να σβήνει χώρο που μόλις προστέθηκε αλλού (έλεγχος `updatedAt`).
3. `space.qty` ή `item.qty` μηδέν / αρνητικό / τεράστιο → το σύνολο τεμαχίων δεν πρέπει να βγαίνει αρνητικό ή `NaN`.
4. Πελάτης με `b2bStatus = "pending"` ή `null` που χτυπά απευθείας το API → 403, όχι δημιουργία.
5. Προμηθευτής χωρίς email όταν ο χειριστής πατήσει «Ζητήστε τιμή» → μήνυμα με διέξοδο, όχι αποτυχία αποστολής.

---

### Task 1: Τύποι και διαστασιολόγηση

**Files:**
- Create: `lib/rfp/types.ts`, `lib/rfp/sizing.ts`, `lib/rfp/sizing.test.ts`

**Interfaces:**
- Consumes: τίποτα.
- Produces: `interface RfpItemDoc { id: string; categoryId: string | null; title: string; qty: number; answers: Record<string,string>; derived: string | null }`, `interface RfpSpaceDoc { id: string; name: string; qty: number; facts: Record<string,string>; items: RfpItemDoc[] }`, `parseSpaces(v: unknown): RfpSpaceDoc[]`, `totalUnits(spaces: RfpSpaceDoc[]): number`, `btuFor(sqm: number, opts?: { hot?: boolean }): number`, `sizingNote(sqm: number, opts?: { hot?: boolean }): string`.

- [ ] **Step 1: Γράψε τα τεστ διαστασιολόγησης** σε `lib/rfp/sizing.test.ts`

```ts
test("btuFor: πίνακας του Ερμή", () => {
  assert.equal(btuFor(12), 9000);
  assert.equal(btuFor(18), 12000);
  assert.equal(btuFor(30), 18000);
  assert.equal(btuFor(45), 24000);
  assert.equal(btuFor(18, { hot: true }), 18000); // +25% → επόμενο σκαλί
  assert.equal(btuFor(0), 9000);
  assert.equal(btuFor(-5), 9000);
});
test("sizingNote λέει την αιτία", () => {
  assert.match(sizingNote(18), /18 τ\.μ\..*12\.000 BTU/);
});
test("totalUnits: χώροι × είδη", () => {
  assert.equal(totalUnits([{ id:"a", name:"Δωμάτιο", qty:25, facts:{}, items:[{ id:"i", categoryId:null, title:"Κλιματιστικό", qty:1, answers:{}, derived:null }] }]), 25);
  assert.equal(totalUnits([{ id:"a", name:"x", qty:-3, facts:{}, items:[{ id:"i", categoryId:null, title:"y", qty:2, answers:{}, derived:null }] }]), 0);
});
test("parseSpaces πετά ό,τι δεν είναι σωστό", () => {
  assert.deepEqual(parseSpaces(null), []);
  assert.equal(parseSpaces([{ id:"a", name:"x", qty:"πολλά", items:[] }])[0].qty, 1);
});
```

- [ ] **Step 2: Τρέξε τα τεστ για να δεις ότι αποτυγχάνουν**

Run: `npx tsx --test lib/rfp/sizing.test.ts`
Expected: FAIL — δεν υπάρχει το module.

- [ ] **Step 3: Γράψε `lib/rfp/types.ts` και `lib/rfp/sizing.ts`**

Ο πίνακας BTU είναι αυτός που ήδη περιγράφει το prompt στο `lib/advisor/engine.ts:67` (≤15 → 9.000 · 15–25 → 12.000 · 25–35 → 18.000 · 35–50 → 24.000 · πάνω από 50 → 24.000 και σημείωση «θέλει δεύτερη μονάδα»). Το `hot` ανεβάζει τα τ.μ. κατά 25 % πριν τον πίνακα. `parseSpaces` είναι αμυντικός αναλυτής χωρίς εξαρτήσεις (το JSON έρχεται από τη βάση και από το δίκτυο): ό,τι λείπει παίρνει προεπιλογή, `qty` στρογγυλοποιείται σε ακέραιο 1–9999.

- [ ] **Step 4: Τρέξε τα τεστ**

Run: `npx tsx --test lib/rfp/sizing.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add lib/rfp && git commit -m "Προσφορές: τύποι αιτήματος και διαστασιολόγηση"
```

---

### Task 2: Μοντέλα, αριθμοδότηση, δικαιώματα

**Files:**
- Modify: `prisma/schema.prisma`, `lib/rbac/permissions.ts`
- Create: `prisma/sql/2026-12-06-rfp.sql`, `lib/rfp/core.ts`, `lib/rfp/core.test.ts`

**Interfaces:**
- Consumes: `RfpSpaceDoc` από Task 1.
- Produces: `RFP_STATUS` (πίνακας καταστάσεων), `STATUS_LABEL: Record<string,string>`, `STATUS_TONE`, `nextRfpNumber(existing: string[], year?: number): string`, `canMoveRfp(from: string, to: string): boolean`.

Μοντέλα:
- `Rfp`: `id`, `number @unique` (ΠΡ-2026-001), `customerId` → Customer (Cascade), `projectKind` (hotel|food|office|retail|other), `title`, `place`, `wantedBy DateTime?`, `budget Decimal?`, `installation String?`, `note String? @db.Text`, `spaces Json`, `status @default("draft")` (draft|submitted|needs-info|pricing|waiting-suppliers|quoted|won|lost|cancelled), `files Json?`, `ownerId String?` (χειριστής), `submittedAt`, `quotedAt`, `seenAt`, `timeline Json?`, `createdAt`, `updatedAt`, `@@index([customerId, createdAt])`, `@@index([status])`.
- `RfpQuoteLine`: `id`, `rfpId` → Rfp (Cascade), `label`, `qty Int`, `options Json` (έως 3: `{ tier, variantId, title, listPrice, offerPrice, note }` — **κανένα πεδίο κόστους**, ο κατάλογος δεν το κρατά), `chosen Int?`, `sort Int`, `@@index([rfpId])`.
- `RfpSupplierRequest`: `id`, `rfpId` → Rfp (Cascade), `supplierId` → Supplier (SetNull), `lines Json`, `status @default("sent")` (sent|replied|declined|expired), `sentAt`, `repliedAt`, `reply String? @db.Text`, `@@index([rfpId])`.
- `Supplier`: προσθήκη `email String?`, `contactName String?`.
- `Customer`: προσθήκη `rfps Rfp[]`.

- [ ] **Step 1: Γράψε τα τεστ** σε `lib/rfp/core.test.ts`

```ts
test("nextRfpNumber ανά έτος", () => {
  assert.equal(nextRfpNumber([], 2026), "ΠΡ-2026-001");
  assert.equal(nextRfpNumber(["ΠΡ-2026-009"], 2026), "ΠΡ-2026-010");
  assert.equal(nextRfpNumber(["ΠΡ-2025-120"], 2026), "ΠΡ-2026-001");
  assert.equal(nextRfpNumber(["ΠΡ-2026-002","ΠΡ-2026-014","σκουπίδι"], 2026), "ΠΡ-2026-015");
});
test("canMoveRfp: δεν γυρνά πίσω από κλειστό", () => {
  assert.equal(canMoveRfp("submitted", "pricing"), true);
  assert.equal(canMoveRfp("won", "pricing"), false);
  assert.equal(canMoveRfp("draft", "quoted"), false);
  assert.equal(canMoveRfp("needs-info", "pricing"), true);
});
```

- [ ] **Step 2: Τρέξε τα τεστ** — Run: `npx tsx --test lib/rfp/core.test.ts` · Expected: FAIL

- [ ] **Step 3: Γράψε `lib/rfp/core.ts`** (καθαρό, χωρίς `server-only`, χωρίς Prisma — γι' αυτό δοκιμάζεται)

- [ ] **Step 4: Τρέξε τα τεστ** — Expected: PASS

- [ ] **Step 5: Πρόσθεσε τα μοντέλα στο `prisma/schema.prisma`** και τρέξε `npx prisma generate`
Expected: τυπώνει «Generated Prisma Client» χωρίς σφάλμα.

- [ ] **Step 6: Γράψε το `prisma/sql/2026-12-06-rfp.sql`** με τα `CREATE TABLE` / `ALTER TABLE` που αντιστοιχούν, στο ύφος των υπαρχόντων αρχείων του φακέλου. Μην το τρέξεις.

- [ ] **Step 7: Πρόσθεσε τα δικαιώματα** `rfp.read` («Αιτήματα προσφοράς επαγγελματιών») και `rfp.write` («Προσφορές: επιλογές, τιμές προμηθευτών, αποστολή») στην ομάδα `service` του `lib/rbac/permissions.ts`.

- [ ] **Step 8: Commit**

```bash
git add prisma lib/rfp lib/rbac && git commit -m "Προσφορές: μοντέλα, αριθμοδότηση, δικαιώματα"
```

---

### Task 3: Οι ερωτήσεις και η επόμενη ερώτηση

**Files:**
- Create: `lib/rfp/questions.ts`, `lib/rfp/questions.test.ts`

**Interfaces:**
- Consumes: `RfpSpaceDoc`, `clarifyFor(categoryId)` από `lib/advisor/clarify.ts`.
- Produces: `interface RfpQuestion { scope: "space"|"item"|"project"; spaceId?: string; itemId?: string; key: string; q: string; why: string; options: string[]; free: boolean }`, `SPACE_QUESTIONS: Record<string, { key: string; q: string; why: string; options: string[] }[]>` (ανά projectKind), `SPACE_TEMPLATES: Record<string, { name: string; items: string[] }[]>`, `nextQuestion(rfp: { projectKind: string; spaces: RfpSpaceDoc[]; budget: unknown; wantedBy: unknown }, clarify: (id: string) => Promise<CategoryClarify|null>): Promise<RfpQuestion | null>`, `progress(rfp): { answered: number; total: number }`.

Η σειρά: πρώτα οι αναπάντητες ερωτήσεις χώρου (με σειρά χώρων), μετά οι ερωτήσεις των ειδών τους από το `clarifyFor`, στο τέλος οι ερωτήσεις έργου (ημερομηνία, τοποθέτηση, προϋπολογισμός). `null` όταν δεν μένει τίποτα.

- [ ] **Step 1: Γράψε τα τεστ** σε `lib/rfp/questions.test.ts`, με ψεύτικο `clarify` που επιστρέφει μία ερώτηση για την κατηγορία `"ac"`:

```ts
test("πρώτα τα τετραγωνικά του πρώτου χώρου", async () => {
  const q = await nextQuestion(rfpWith([space("Δωμάτιο", {}, ["ac"])]), fakeClarify);
  assert.equal(q?.key, "sqm");
  assert.equal(q?.scope, "space");
});
test("όταν ο χώρος απαντήθηκε, πάει στο είδος", async () => {
  const q = await nextQuestion(rfpWith([space("Δωμάτιο", { sqm:"18", people:"2" }, ["ac"])]), fakeClarify);
  assert.equal(q?.scope, "item");
});
test("στο τέλος οι ερωτήσεις έργου, μετά null", async () => { /* … */ });
test("progress μετρά απαντημένες προς σύνολο", () => {
  assert.deepEqual(progress(rfpWith([space("Δωμάτιο", { sqm:"18" }, [])])).answered, 1);
});
```

- [ ] **Step 2: Τρέξε τα τεστ** — Expected: FAIL
- [ ] **Step 3: Γράψε το `lib/rfp/questions.ts`.** Το περιεχόμενο (χώροι και ερωτήσεις ανά τύπο έργου) είναι ο πίνακας της παραγράφου 3 του spec, «Αποφάσεις μετά τον έλεγχο υλοποιητή». Κάθε ερώτηση έχει `why` σε μία πρόταση — φαίνεται στον πελάτη. Κατηγορία χωρίς `advisor-clarify` δεν γεννά ερωτήσεις είδους.
- [ ] **Step 4: Τρέξε τα τεστ** — Expected: PASS
- [ ] **Step 5: Commit** — `git add lib/rfp && git commit -m "Προσφορές: οι ερωτήσεις ανά χώρο και είδος"`

---

### Task 4: Αποθήκευση και API του πελάτη

**Files:**
- Create: `lib/rfp/store.ts`, `app/api/rfp/route.ts`, `app/api/rfp/question/route.ts`, `app/api/rfp/start/route.ts`
- Modify: `lib/email/templates.ts` (νέο πρότυπο «λάβαμε το αίτημα»)

**Interfaces:**
- Consumes: `getCustomerSession` από `lib/account/session`, `parseSpaces`/`totalUnits` (Task 1), `nextRfpNumber`/`canMoveRfp` (Task 2), `nextQuestion` (Task 3), `sendMail`/`renderTemplate`, `chat`/`parseJson` από `lib/ai/openrouter`.
- Produces: `openDraft(customerId): Promise<Rfp>`, `saveDraft(id, customerId, patch, clientUpdatedAt): Promise<{ ok: true; updatedAt: Date } | { ok: false; error: string }>`, `submitRfp(id, customerId): Promise<{ number: string }>`, `suggestSpaces(sentence: string): Promise<{ projectKind: string; title: string; spaces: RfpSpaceDoc[] } | null>`.

Κανόνες που πρέπει να τηρηθούν:
- Κάθε endpoint απαιτεί συνεδρία πελάτη **και** `b2bStatus === "approved"`, αλλιώς 403 με «Η προσφορά για επαγγελματίες είναι για εγκεκριμένους λογαριασμούς».
- `saveDraft` δέχεται το `updatedAt` που κρατά ο browser· αν η εγγραφή στη βάση είναι νεότερη, γυρίζει `{ ok:false, error:"Το αίτημα άλλαξε σε άλλη καρτέλα. Ανανεώστε τη σελίδα." }` χωρίς να γράψει.
- `submitRfp` απορρίπτει αίτημα με `totalUnits === 0` («Προσθέστε τουλάχιστον ένα είδος πριν το στείλετε.»).
- `suggestSpaces` είναι προαιρετικό: σε αποτυχία AI ή `overBudget` γυρίζει `null` και η οθόνη συνεχίζει κανονικά.

- [ ] **Step 1: Γράψε το τεστ** `lib/rfp/store.test.ts` για τις καθαρές αποφάσεις, με ψεύτικο db (μόνο `guardSubmit(spaces, status)` και `isStale(dbUpdatedAt, clientUpdatedAt)` εξάγονται για να δοκιμαστούν):

```ts
test("δεν υποβάλλεται άδειο αίτημα", () => { assert.match(guardSubmit([], "draft")!, /τουλάχιστον ένα είδος/); });
test("δεν υποβάλλεται δεύτερη φορά", () => { assert.match(guardSubmit(someSpaces, "submitted")!, /έχει ήδη σταλεί/); });
test("isStale πιάνει τη δεύτερη καρτέλα", () => {
  assert.equal(isStale(new Date(2000), new Date(1000)), true);
  assert.equal(isStale(new Date(1000), new Date(1000)), false);
});
```

- [ ] **Step 2: Τρέξε το τεστ** — Expected: FAIL
- [ ] **Step 3: Γράψε `lib/rfp/store.ts`** με `server-only`, στο ύφος του `lib/service/tickets.ts` (ίδιο μοτίβο `createWithNumber` για τον αριθμό, `timeline` με εγγραφές `{ at, status, note, by }`, `customerEvent` με `kind: "rfp"`).
- [ ] **Step 4: Τρέξε το τεστ** — Expected: PASS
- [ ] **Step 5: Γράψε τα route handlers.** `GET /api/rfp` → το ανοιχτό πρόχειρο ή κενό· `PATCH /api/rfp` → αυτόματη αποθήκευση· `POST /api/rfp` → υποβολή· `POST /api/rfp/start` → `suggestSpaces` από την πρώτη πρόταση· `POST /api/rfp/question` → η επόμενη ερώτηση. `export const maxDuration = 45` μόνο στο `start`.
- [ ] **Step 5β: Ειδοποίηση προσωπικού** στην υποβολή: email στη διεύθυνση που ήδη δέχεται τις ειδοποιήσεις B2B, με αριθμό, πελάτη και πλήθος τεμαχίων.
- [ ] **Step 6: Έλεγχος τύπων** — Run: `npx tsc --noEmit 2>&1 | grep -E "lib/rfp|app/api/rfp"` · Expected: καμία γραμμή.
- [ ] **Step 7: Commit** — `git add lib/rfp lib/email app/api/rfp && git commit -m "Προσφορές: αποθήκευση, υποβολή και API"`

---

### Task 5: Η οθόνη του πελάτη

**Files:**
- Create: `app/(shop)/epaggelmaties/prosfora/page.tsx`, `components/rfp/RfpBuilder.tsx`, `components/rfp/NextQuestion.tsx`
- Modify: κανένα άλλο (η σελίδα δεν μπαίνει σε μενού ή sitemap)

**Interfaces:**
- Consumes: τα endpoints του Task 4.
- Produces: τίποτα για άλλα tasks.

Η οθόνη είναι ακριβώς το εγκεκριμένο mockup (ενότητες 1–3 του `docs/mockups/rfp/index.html`):
μία κύρια ενέργεια («Στείλτε το αίτημα»), λίστα χώρων με είδη μέσα, στήλη «Ο Ερμής ρωτά» δεξιά στο
desktop και κάτω από τη λίστα στα ≤767 px, μετρητής τεμαχίων, αυτόματη αποθήκευση.

- [ ] **Step 1: Γράψε τη server σελίδα** με `metadata` που περιέχει `robots: { index: false, follow: false }`, έλεγχο συνεδρίας και `b2bStatus`, και φόρτωση του ανοιχτού προχείρου.
- [ ] **Step 2: Γράψε το `RfpBuilder`** (`"use client"`): κατάσταση = `RfpSpaceDoc[]`, debounce 800 ms → `PATCH /api/rfp`, προσθήκη/αφαίρεση χώρου και είδους, ποσότητες, εμφάνιση `derived` με την αιτία του.
- [ ] **Step 3: Ανέβασμα αρχείων** στη λίστα, με το υπάρχον `lib/service/uploads.ts` → `Rfp.files`.
- [ ] **Step 4: Γράψε το `NextQuestion`**: μία ερώτηση, το `why` από κάτω, κουμπιά επιλογών + ελεύθερο πεδίο + «Δεν ξέρω», μπάρα προόδου.
- [ ] **Step 5: Δες τη σελίδα** με `preview_start` και τράβα screenshot σε 1440 και σε 390 px.
Expected: καμία οριζόντια κύλιση, η ερώτηση κάτω από τη λίστα στα 390.
- [ ] **Step 6: Commit** — `git add app components && git commit -m "Προσφορές: η οθόνη αιτήματος του πελάτη"`

Με `?q=<κλειδί>` στη διεύθυνση (ο σύνδεσμος του email «λείπουν στοιχεία») η οθόνη ανοίγει στη συγκεκριμένη ερώτηση.

---

### Task 6: Τα αιτήματα και οι προσφορές του πελάτη

**Files:**
- Create: `app/(shop)/epaggelmaties/prosfores/page.tsx`, `app/(shop)/epaggelmaties/prosfores/[number]/page.tsx`

- [ ] **Step 1:** Λίστα των δικών του αιτημάτων με κατάσταση σε απλά ελληνικά και σύνδεσμο στην προσφορά.
- [ ] **Step 2:** Σελίδα προσφοράς: οι γραμμές με τις επιλογές τους, τιμές **χωρίς ΦΠΑ** με σύνολο ΦΠΑ στο τέλος, ισχύς από τη ρύθμιση `rfp.validDays` (30), όροι από ρύθμιση κειμένου, «τι περιμένουμε από εσάς», εκτυπώσιμη (`print` στυλ, χωρίς μενού). Μόνο για `status` `quoted|won|lost`, αλλιώς 404.
- [ ] **Step 2β:** «Διαλέγω αυτή» ανά γραμμή και «Θέλω αλλαγές» με πεδίο· και τα δύο ειδοποιούν τον χειριστή με email. Το `won`/`lost` το ορίζει πάντα ο χειριστής.
- [ ] **Step 3:** `robots: noindex` και στις δύο. Έλεγχος τύπων και commit.

---

### Task 7: Η ουρά της διαχείρισης

**Files:**
- Create: `lib/rfp/queue.ts`, `app/admin/(shell)/rfp/page.tsx`

**Interfaces:**
- Consumes: `requirePermission("rfp.read")`, `STATUS_LABEL` (Task 2).
- Produces: `loadRfpQueue(f): Promise<{ rows: RfpRow[]; total: number }>`, `PER_PAGE`, `VIEWS`.

- [ ] **Step 1:** `lib/rfp/queue.ts` κατά το πρότυπο του `lib/service/queue.ts` (προβολές open/new/waiting/closed, αναζήτηση, σελιδοποίηση).
- [ ] **Step 2:** Η σελίδα όπως η ενότητα 4 του mockup: ένας πίνακας, καμία πλακέτα μετρητών, η εκτίμηση αξίας από τιμές λιανικής, `data-help` στα σημεία.
- [ ] **Step 3:** Commit.

---

### Task 8: Η καρτέλα της διαχείρισης

**Files:**
- Create: `app/admin/(shell)/rfp/[id]/page.tsx`, `components/admin/rfp/QuotePanel.tsx`, `components/admin/rfp/SupplierAsk.tsx`, `lib/rfp/quote.ts`
- Modify: `lib/email/templates.ts` (πρότυπα «αίτημα τιμής σε προμηθευτή» και «η προσφορά σας είναι έτοιμη»)

**Interfaces:**
- Consumes: `requirePermission("rfp.write")`, `smartAdvisor` για τις προτάσεις προϊόντων, `sendMail`.
- Produces: server actions `setQuoteLine`, `chooseOption`, `askSupplier`, `recordSupplierReply`, `sendQuote`.

- [ ] **Step 1:** Η καρτέλα όπως η ενότητα 5 του mockup: αριστερά η ανάγκη (χώροι, είδη, απαντήσεις, αρχεία, σημείωση), δεξιά μία στήλη δουλειάς.
- [ ] **Step 2:** `QuotePanel`: μία γραμμή ανά είδος, έως τρεις επιλογές, μία επιλεγμένη, σύνολο και **έκπτωση % από τη λιανική** (όχι περιθώριο — δεν υπάρχει κόστος στη βάση). Οι υποψήφιες προτάσεις έρχονται από τον Ερμή και ο χειριστής τις αλλάζει.
- [ ] **Step 3:** `SupplierAsk`: πίνακας αιτημάτων τιμής· επιλογή προμηθευτή με αναζήτηση, με πρώτο όποιον ρωτήθηκε τελευταία φορά για την ίδια μάρκα. Προμηθευτής χωρίς `email` δείχνει «λείπει το email επικοινωνίας» και πεδίο συμπλήρωσης που το αποθηκεύει στον `Supplier` — δεν στέλνει σιωπηλά.
- [ ] **Step 4:** `sendQuote`: αλλάζει κατάσταση σε `quoted`, γράφει `timeline`, στέλνει email στον πελάτη με σύνδεσμο.
- [ ] **Step 5:** Έλεγχος τύπων, screenshot στα 1440, commit.

---

### Task 9: Βοήθεια και wiki

**Files:**
- Modify: `lib/help/content/index.ts`, `scripts/help-shots.ts`, `lib/help/generated.json`

- [ ] **Step 1:** Οδηγοί για `/admin/rfp` και `/admin/rfp/[id]` με σύνοψη, «Πώς κάνω…», σημεία (`parts[].key` = τα `data-help` που μπήκαν στα Tasks 7–8) και συμβουλές.
- [ ] **Step 2:** Πρόσθεσε το `/admin/rfp` στη λίστα `PII` του `scripts/help-shots.ts` (περιέχει στοιχεία πελατών — δεν φωτογραφίζεται).
- [ ] **Step 3:** Run: `npm run help:gen` · Expected: καμία σελίδα «χωρίς περιγραφή» από τις δύο νέες.
- [ ] **Step 4:** Commit.
