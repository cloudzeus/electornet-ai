# B2B λογαριασμοί επαγγελματιών — πλάνο υλοποίησης

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Επαγγελματίες εγγράφονται με το ΑΦΜ τους, ο διαχειριστής εγκρίνει, ο λογαριασμός ενεργοποιείται με κωδικό ή Microsoft/Google, και συνδέεται με καρτέλα πελάτη στο SoftOne.

**Architecture:** Δύο πεδία στον υπάρχοντα `Customer` (`b2bStatus`, `b2bAppliedAt`) αντί για νέο πίνακα. Η αίτηση ζει σε κρυπτογραφημένο JWT μέχρι να επιβεβαιωθεί το email — ίδιο μοτίβο με τη λιανική εγγραφή. Η καθαρή λογική (κατάσταση, φραγή σύνδεσης, χαρτογράφηση μητρώου) μπαίνει σε `lib/b2b/*-core.ts` με tests· οι συναρτήσεις SoftOne που υπάρχουν ήδη επαναχρησιμοποιούνται αυτούσιες.

**Tech Stack:** Next.js 16 (App Router, server actions), Prisma + Postgres, jose (EncryptJWT), bcryptjs, Tailwind 4 με τα tokens του project, `tsx --test`.

**Spec:** `docs/superpowers/specs/2026-12-06-b2b-logariasmoi-design.md`

## Global Constraints

- Όλα τα κείμενα προς χρήστη και προσωπικό στα **ελληνικά**.
- Τυπογραφία μόνο με τα fluid tokens (`var(--fs-NN)`), ποτέ σταθερά px. Shop: σωστό από **360px**. Διαχείριση: desktop. Καμία οριζόντια κύλιση.
- Τα στοιχεία της εταιρείας **δεν** γράφονται στον `Customer` πριν την έγκριση — μένουν σε `CustomerEvent.meta`.
- Καμία εγγραφή στο SoftOne χωρίς τον διακόπτη B2B, ανεξάρτητα από το `customersAutoPush` (που είναι ανοιχτό).
- Νέα καρτέλα SoftOne: ρητό `TRDCATEGORY = "8"` (η ρύθμιση `customerTrdCategory` είναι κενή).
- Διαδρομές: `/epaggelmaties`, `/epaggelmaties/eggrafi`, `/epaggelmaties/kodikos/[token]`.
- Tests: `npm test` (`tsx --test "lib/**/*.test.ts" "components/**/*.test.ts"`). Typecheck: `npx tsc --noEmit`.
- Κάθε αλλαγή στη διαχείριση ενημερώνει `lib/help/content/index.ts` και τρέχει `npm run help:gen`.

## Review Focus

1. **Η ΑΑΔΕ δεν απαντά** (timeout / 503) ενώ το ΑΦΜ είναι αλγοριθμικά έγκυρο — η αίτηση δεν πρέπει ούτε να περνά στα τυφλά ούτε να αφήνει τη φόρμα κολλημένη. *(Task 2)*
2. **Ο σύνδεσμος επιβεβαίωσης πατιέται δεύτερη φορά** ή αφού δημιουργήθηκε ήδη ο πελάτης — δεύτερη καρτέλα δεν γίνεται, το μήνυμα είναι ήρεμο. *(Task 2)*
3. **Ο σύνδεσμος κωδικού πατιέται αφού ο πελάτης μπήκε ήδη με Microsoft/Google** και έχει ενεργοποιηθεί — δεν ξαναστέλνεται στο SoftOne. *(Task 5)*
4. **Έγκριση πελάτη που στο μεταξύ μπλοκαρίστηκε ή ανωνυμοποιήθηκε** — η έγκριση αρνείται αντί να στείλει σύνδεσμο. *(Task 4)*
5. **Δύο αιτήσεις με το ίδιο email ταυτόχρονα** — το μοναδικό email δεν πρέπει να γυρίσει σφάλμα βάσης στον χρήστη. *(Task 2)*

---

### Task 1: Πεδία B2B και καθαρή λογική κατάστασης

**Files:**
- Modify: `prisma/schema.prisma` (model `Customer`)
- Create: `lib/b2b/status-core.ts`
- Test: `lib/b2b/status-core.test.ts`

**Interfaces:**
- Consumes: τίποτα.
- Produces: `type B2bStatus = "pending" | "approved" | "rejected"`; `b2bBlocksSignIn(c: { b2bStatus: string | null; passwordHash: string | null }): boolean`; `B2B_BLOCKED_MESSAGE: string`; `b2bBadge(status: string | null): { label: string; tone: "b2b" | "pending" | "rejected" } | null`.

- [ ] **Step 1: Write the failing test** σε `lib/b2b/status-core.test.ts`

```ts
test("εκκρεμής χωρίς κωδικό δεν μπαίνει", () => {
  assert.equal(b2bBlocksSignIn({ b2bStatus: "pending", passwordHash: null }), true);
});
test("εκκρεμής με κωδικό (ήταν ήδη πελάτης) μπαίνει κανονικά", () => {
  assert.equal(b2bBlocksSignIn({ b2bStatus: "pending", passwordHash: "$2a$..." }), false);
});
test("εγκεκριμένος και απλός πελάτης μπαίνουν", () => {
  assert.equal(b2bBlocksSignIn({ b2bStatus: "approved", passwordHash: null }), false);
  assert.equal(b2bBlocksSignIn({ b2bStatus: null, passwordHash: null }), false);
});
test("badge ανά κατάσταση", () => {
  assert.deepEqual(b2bBadge("approved"), { label: "B2B", tone: "b2b" });
  assert.deepEqual(b2bBadge("pending"), { label: "B2B · εκκρεμεί", tone: "pending" });
  assert.equal(b2bBadge(null), null);
});
```

- [ ] **Step 2: Run test to verify it fails** — `npx tsx --test lib/b2b/status-core.test.ts` · Expected: FAIL, δεν υπάρχει η μονάδα.

- [ ] **Step 3: Implement `lib/b2b/status-core.ts`** με τις τέσσερις εξαγωγές του Interfaces. Καθαρές συναρτήσεις, κανένα import από `db` ή `server-only`.

- [ ] **Step 4: Προσθήκη πεδίων στο `prisma/schema.prisma`**, στο model `Customer` δίπλα στα υπόλοιπα προαιρετικά πεδία:

```prisma
/// B2B επαγγελματίας: null = όχι B2B · pending · approved · rejected
b2bStatus    String?
b2bAppliedAt DateTime?
```
και `@@index([b2bStatus])` μαζί με τα υπάρχοντα index.

- [ ] **Step 5: Run tests and typecheck** — `npx tsx --test lib/b2b/status-core.test.ts` (PASS) και `npx prisma validate`.

- [ ] **Step 6: Commit** — `git add prisma/schema.prisma lib/b2b/ && git commit -m "B2B: πεδία κατάστασης στον πελάτη και καθαρή λογική"`

---

### Task 2: Αίτηση με επιβεβαίωση email

**Files:**
- Create: `lib/b2b/apply.ts`, `lib/b2b/apply-core.ts`
- Test: `lib/b2b/apply-core.test.ts`
- Modify: `lib/email/templates.ts` (δύο πρότυπα: `b2b-verify`, `b2b-staff-new`)
- Create: `app/api/epaggelmaties/apply/route.ts`, `app/api/epaggelmaties/verify/route.ts`

**Interfaces:**
- Consumes: `lookupAfm`, `isValidAfm`, `cleanAfm` από `@/lib/aade/vat`· `B2bStatus` από Task 1.
- Produces: `interface B2bApplication { afm: string; company: string; doy: string | null; activity: string | null; street: string | null; zip: string | null; city: string | null; firstName: string; lastName: string; email: string; phone: string }`· `applyForB2b(input, origin, deps?: { lookup?: typeof lookupAfm }): Promise<{ ok: true; sentTo: string; hours: number } | { ok: false; error: string }>` — το `deps.lookup` υπάρχει **μόνο** για να δοκιμάζεται η αποτυχία του μητρώου χωρίς δίκτυο· `confirmB2bApplication(token): Promise<{ ok: true; customerId: string; already: boolean } | { ok: false; error: string }>`· και καθαρές στο `apply-core.ts`: `applicationFromAade(company: AadeCompany, contact): B2bApplication`, `isMemberAfm(afm, partnerAfms): boolean`, `aadeIsActive(c: AadeCompany): boolean`, `confirmOutcome(found: { customerId: string; b2bStatus: string | null } | null): "create" | "flag" | "already"`, `duplicateAfmBlocks(afm, others: { vatNumber: string | null; b2bStatus: string | null }[]): boolean`.

- [ ] **Step 1: Write the failing tests** σε `lib/b2b/apply-core.test.ts` — τρία:

```ts
test("χαρτογράφηση μητρώου σε αίτηση", () => { /* επωνυμία, Δ.Ο.Υ., έδρα, ΑΦΜ χωρίς κενά */ });
test("ανενεργή επιχείρηση απορρίπτεται", () => { /* aadeStatus που δεν είναι ενεργό → aadeIsActive false */ });
test("ΑΦΜ μέλους σημαίνεται", () => { assert.equal(isMemberAfm("094127893", new Set(["094127893"])), true); });
test("δεύτερη αίτηση για ΑΦΜ που κρατά ήδη άλλος B2B μπλοκάρεται", () => {
  assert.equal(duplicateAfmBlocks("094127893", [{ vatNumber: "094127893", b2bStatus: "approved" }]), true);
  assert.equal(duplicateAfmBlocks("094127893", [{ vatNumber: "094127893", b2bStatus: null }]), false); // μόνο λιανικής → περνά
});
test("το κλικ δεύτερη φορά δεν φτιάχνει δεύτερο πελάτη", () => {
  assert.equal(confirmOutcome(null), "create");
  assert.equal(confirmOutcome({ customerId: "c1", b2bStatus: null }), "flag");
  assert.equal(confirmOutcome({ customerId: "c1", b2bStatus: "pending" }), "already");
});
test("όταν το μητρώο δεν απαντά, η αίτηση δεν περνά", async () => {
  const r = await applyForB2b(input, "https://x", { lookup: async () => ({ ok: false, code: "timeout", message: "" }) });
  assert.equal(r.ok, false);
});
```

- [ ] **Step 2: Run test to verify it fails** — `npx tsx --test lib/b2b/apply-core.test.ts`

- [ ] **Step 3: Implement `lib/b2b/apply-core.ts`** — τις πέντε καθαρές συναρτήσεις του Interfaces, χωρίς I/O.
  `duplicateAfmBlocks` επιστρέφει `true` μόνο όταν **άλλος** πελάτης με το ίδιο ΑΦΜ έχει ήδη `b2bStatus` (ο πελάτης λιανικής με το ίδιο ΑΦΜ δεν εμποδίζει).

- [ ] **Step 4: Implement `lib/b2b/apply.ts`**
  - `applyForB2b`: έλεγχος `isValidAfm` → `lookup` (προεπιλογή `lookupAfm`) → αν η ΑΑΔΕ αποτύχει, σφάλμα «δεν μπορέσαμε να ελέγξουμε το ΑΦΜ, δοκίμασε ξανά σε λίγο» (Review Focus 1) → `aadeIsActive` → `isMemberAfm` με τα ΑΦΜ του `db.partner` → `duplicateAfmBlocks` με τους πελάτες που έχουν το ίδιο `vatNumber` → όριο όπως της λιανικής, `rateLimiter(5, 3600000)` σε email και IP → `EncryptJWT` με audience `"b2b-apply"` και λήξη 24 ώρες, κλειδί όπως το `sealKey()` του `lib/account/session.ts` → email `b2b-verify` με σύνδεσμο `/api/epaggelmaties/verify?token=`.
    Σε μέλος ή διπλό ΑΦΜ η απάντηση προς τον χρήστη είναι **η ίδια** με την επιτυχία (καμία αποκάλυψη)· αλλάζει μόνο ότι στέλνεται ειδοποίηση στο προσωπικό αντί για σύνδεσμο.
  - `confirmB2bApplication`: `jwtDecrypt` → `confirmOutcome` με τον πελάτη του email: `"already"` επιστρέφει ήρεμο μήνυμα χωρίς δεύτερη ειδοποίηση (Review Focus 2)· `"flag"` γράφει μόνο `b2bStatus/b2bAppliedAt` (καμία άλλη αλλαγή)· `"create"` κάνει `db.customer.create` με `type: "business"`, `emailVerifiedAt`, `source: "b2b"`, **χωρίς** `vatNumber`/`company`/`doy` → `CustomerEvent` `kind: "b2b-applied"` με ολόκληρη την αίτηση στο `meta` → email `b2b-staff-new`. Σε σύγκρουση μοναδικού email (P2002) επιστρέφει `already: true` αντί για σφάλμα (Review Focus 5). Δεύτερο πάτημα του ίδιου συνδέσμου: `already: true` (Review Focus 2).

- [ ] **Step 5: Πρότυπα email** `b2b-verify` και `b2b-staff-new` στο `lib/email/templates.ts`, ομάδα `account`, με τα υπάρχοντα blocks (`h1`, `p`, `button`, `kv`) και `sample()`.

- [ ] **Step 6: Routes** — `POST /api/epaggelmaties/apply` (σώμα: afm, firstName, lastName, email, phone, acceptTerms) και `GET /api/epaggelmaties/verify?token=` που ανακατευθύνει στο `/epaggelmaties/eggrafi?v=ok|expired`.

- [ ] **Step 7: Run tests** — `npm test` · Expected: PASS.

- [ ] **Step 8: Commit** — `git commit -m "B2B: αίτηση με επιβεβαίωση email, χωρίς εγγραφή πριν το κλικ"`

---

### Task 3: Φραγή σύνδεσης σε όλα τα σημεία εισόδου

**Files:**
- Modify: `lib/account/session.ts` (στο `loginCustomer`, δίπλα στον έλεγχο `status !== "active"`)
- Modify: `lib/account/password-reset.ts` (στο `requestPasswordReset`, μετά το `findUnique`)
- Modify: `lib/account/social.ts` (στο `signInWithProfile`, και στα δύο σημεία όπου βρίσκεται υπάρχων πελάτης)
- Test: `lib/b2b/status-core.test.ts` (επέκταση)

**Interfaces:**
- Consumes: `b2bBlocksSignIn`, `B2B_BLOCKED_MESSAGE` από Task 1.
- Produces: νέο `SocialError` `"b2b-pending"`.

- [ ] **Step 1: Write the failing test** — ότι και τα τρία σημεία καλούν το ίδιο κατηγόρημα· test πίνακα περιπτώσεων πάνω στο `b2bBlocksSignIn` για: εκκρεμής χωρίς κωδικό, εκκρεμής με κωδικό, απορριφθείς, εγκεκριμένος.

- [ ] **Step 2: Run test to verify it fails** — `npx tsx --test lib/b2b/status-core.test.ts`

- [ ] **Step 3: Προσθήκη του ελέγχου στα τρία σημεία.** Σε κάθε ένα, αν `b2bBlocksSignIn(c)`: `loginCustomer` επιστρέφει `{ ok: false, error: B2B_BLOCKED_MESSAGE }` και γράφει `recordLogin` με `reason: "b2b-pending"`· `requestPasswordReset` επιστρέφει `{ ok: true, throttled: false }` **χωρίς** να στείλει κωδικό (καμία αποκάλυψη)· `signInWithProfile` επιστρέφει `{ ok: false, error: "b2b-pending" }` και το μήνυμα μπαίνει στον χειριστή του callback.

- [ ] **Step 4: Run tests and typecheck** — `npm test` και `npx tsc --noEmit`.

- [ ] **Step 5: Commit** — `git commit -m "B2B: καμία είσοδος πριν την έγκριση — κωδικός, OTP και κοινωνική σύνδεση"`

---

### Task 4: Έγκριση και απόρριψη από τη διαχείριση

**Files:**
- Create: `lib/b2b/decide.ts`
- Modify: `app/admin/(shell)/customers/actions.ts`
- Modify: `lib/email/templates.ts` (`b2b-approved`, `b2b-rejected`)
- Test: `lib/b2b/decide-core.test.ts` + `lib/b2b/decide-core.ts`

**Interfaces:**
- Consumes: `B2bApplication` από Task 2· `resetPassword` / πίνακα `PasswordReset`.
- Produces: `approveB2b(customerId, staffId): Promise<{ ok: true; invited: boolean } | { ok: false; error: string }>`· `rejectB2b(customerId, staffId, reason?)`· `issueB2bInvite(customerId): Promise<{ url: string; days: number }>`· server actions `b2bApprove(customerId)` και `b2bReject(customerId, reason)`.

- [ ] **Step 1: Write the failing test** σε `lib/b2b/decide-core.test.ts`

```ts
test("πελάτης με κωδικό δεν παίρνει σύνδεσμο", () => { assert.equal(needsInvite({ passwordHash: "$2a$" }), false); });
test("πελάτης χωρίς κωδικό παίρνει σύνδεσμο", () => { assert.equal(needsInvite({ passwordHash: null }), true); });
test("μπλοκαρισμένος ή ανωνυμοποιημένος δεν εγκρίνεται", () => {
  assert.equal(canApprove({ status: "blocked", b2bStatus: "pending" }), false);
  assert.equal(canApprove({ status: "anonymised", b2bStatus: "pending" }), false);
  assert.equal(canApprove({ status: "active", b2bStatus: "pending" }), true);
});
```
(τρίτο test = Review Focus 4)

- [ ] **Step 2: Run test to verify it fails** — `npx tsx --test lib/b2b/decide-core.test.ts`

- [ ] **Step 3: Implement `lib/b2b/decide-core.ts`** — `needsInvite`, `canApprove`.

- [ ] **Step 4: Implement `lib/b2b/decide.ts`**
  - `approveB2b`: `canApprove` → γράφει `b2bStatus: "approved"` **και τώρα** τα στοιχεία της εταιρείας από το `CustomerEvent` `b2b-applied` (`vatNumber`, `company`, `doy`, `profession`) → δημιουργεί `Address` με `kind: "billing"`, `isBilling: true`, `isDefault: false` από την έδρα → `CustomerEvent` `b2b-approved` → αν `needsInvite`, `issueB2bInvite` και email `b2b-approved` με σύνδεσμο, αλλιώς το ίδιο πρότυπο χωρίς σύνδεσμο.
  - `issueB2bInvite`: `db.passwordReset.create` με `token` τυχαίο (`randomBytes(32).toString("base64url")`), `verifiedAt: new Date()`, `codeHash: ""`, λήξη **7 ημέρες** — ώστε η υπάρχουσα `resetPassword(token, password)` να δουλεύει αυτούσια. Πρώτα λήγει τυχόν ανοιχτές γραμμές του πελάτη.
  - `rejectB2b`: `b2bStatus: "rejected"`, `CustomerEvent`, email `b2b-rejected`.

- [ ] **Step 5: Server actions** `b2bApprove` / `b2bReject` στο `actions.ts`, με `requirePermission("customers.write")`, `audit(...)` και `paths(customerId)` όπως τα υπάρχοντα `erpPush` / `erpPull`.

- [ ] **Step 6: Πρότυπα** `b2b-approved` (με και χωρίς σύνδεσμο) και `b2b-rejected` (ουδέτερο κείμενο) στο `lib/email/templates.ts`.

- [ ] **Step 7: Run tests and typecheck** — `npm test`, `npx tsc --noEmit`.

- [ ] **Step 8: Commit** — `git commit -m "B2B: έγκριση και απόρριψη με σύνδεσμο κωδικού 7 ημερών"`

---

### Task 5: Ενεργοποίηση και σύνδεση με SoftOne

**Files:**
- Create: `lib/b2b/activate.ts`
- Create: `app/api/epaggelmaties/kodikos/route.ts`
- Modify: `lib/account/social.ts` (κλήση ενεργοποίησης μετά από επιτυχή είσοδο εγκεκριμένου B2B)
- Modify: `lib/settings/schema.ts` (διακόπτης `b2bErpWrite`)
- Test: `lib/b2b/activate-core.test.ts` + `lib/b2b/activate-core.ts`

**Interfaces:**
- Consumes: `findErpCustomerByAfm`, `linkCustomerToErp`, `pushCustomerToErp` από `@/lib/softone/customers`· `resetPassword` από `@/lib/account/password-reset`.
- Produces: `activateB2b(customerId: string): Promise<{ ok: true; erp: "linked" | "created" | "queued" | "conflict" | "member" } | { ok: false; error: string }>`.

- [ ] **Step 1: Write the failing test** σε `lib/b2b/activate-core.test.ts`

```ts
test("ήδη ενεργοποιημένος δεν ξαναστέλνεται", () => { assert.equal(needsActivation({ b2bStatus: "approved", erpTrdr: "1842" }), false); });
test("εγκεκριμένος χωρίς ERP θέλει ενεργοποίηση", () => { assert.equal(needsActivation({ b2bStatus: "approved", erpTrdr: null }), true); });
test("TRDR που το κρατά άλλος πελάτης δίνει conflict", () => { assert.equal(erpOutcome({ found: "1842", takenByOther: true }), "conflict"); });
test("καρτέλα μέλους δεν δένεται", () => { assert.equal(erpOutcome({ found: "900", isMember: true }), "member"); });
```
(πρώτο test = Review Focus 3)

- [ ] **Step 2: Run test to verify it fails** — `npx tsx --test lib/b2b/activate-core.test.ts`

- [ ] **Step 3: Implement `lib/b2b/activate-core.ts`** — `needsActivation`, `erpOutcome`.

- [ ] **Step 4: Implement `lib/b2b/activate.ts`** — `findErpCustomerByAfm` → αν η καρτέλα ανήκει σε μέλος (τιμολογιακή 100/110/200/210 ή εμπορική 1–4) ή την κρατά άλλος πελάτης, γράφει `erpSyncStatus` αναλόγως και σταματά· αν βρεθεί καθαρή, `linkCustomerToErp` **χωρίς** το `pullCustomerFromErp`· αλλιώς, αν ο διακόπτης `b2bErpWrite` είναι ανοιχτός, `pushCustomerToErp` με ρητό `TRDCATEGORY: "8"`, αλλιώς `erpSyncStatus: "queued"`. Σε κάθε περίπτωση `CustomerEvent` `b2b-activated`.

- [ ] **Step 5: Διακόπτης** `b2bErpWrite` στο `lib/settings/schema.ts`, ομάδα `customers`, προεπιλογή κλειστός, με κείμενο βοήθειας που λέει ότι χωρίς αυτόν η καρτέλα μπαίνει σε ουρά.

- [ ] **Step 6: Σημεία κλήσης** — `POST /api/epaggelmaties/kodikos` (καλεί `resetPassword` και μετά `activateB2b`) και το `signInWithProfile` για εγκεκριμένο B2B. Και τα δύο περνούν από το `needsActivation`, ώστε η δεύτερη φορά να μην κάνει τίποτα.

- [ ] **Step 7: Run tests and typecheck** — `npm test`, `npx tsc --noEmit`.

- [ ] **Step 8: Commit** — `git commit -m "B2B: ενεργοποίηση λογαριασμού και σύνδεση με SoftOne πίσω από διακόπτη"`

---

### Task 6: Οι τρεις σελίδες του site

**Files:**
- Create: `app/(shop)/epaggelmaties/page.tsx`, `app/(shop)/epaggelmaties/eggrafi/page.tsx`, `app/(shop)/epaggelmaties/kodikos/[token]/page.tsx`
- Create: `components/epaggelmaties/B2bApplyForm.tsx`, `components/epaggelmaties/RegistryCard.tsx`, `components/epaggelmaties/B2bSetPassword.tsx`

**Interfaces:**
- Consumes: `POST /api/epaggelmaties/apply`, `POST /api/epaggelmaties/kodikos` από Tasks 2 και 5· `GET /api/aade/vat` για τον έλεγχο ΑΦΜ στη φόρμα.
- Produces: τίποτα για άλλα tasks.

- [ ] **Step 1: Οι τρεις σελίδες και τα τρία components**, σύμφωνα με το mockup `docs/mockups/b2b/index.html` (οθόνες 01–04 και 07). Υπάρχοντα μοτίβα: `eu-container` / `eu-canvas` / `eu-gutter` όπως στο `app/(shop)/eggrafi/page.tsx`, και η δομή του `app/synergaton/(public)/kodikos/[token]/page.tsx` για τη σελίδα του συνδέσμου (έγκυρος / ληγμένος / χρησιμοποιημένος).
  - `RegistryCard`: η μία «ζωντανή» στιγμή — επωνυμία, δραστηριότητα, έδρα, Δ.Ο.Υ., σήμα «ενεργή επιχείρηση». Το ΑΦΜ πάντα σε tabular μονόχωρα ψηφία.
  - `B2bApplyForm`: τέσσερα πεδία, έλεγχος ΑΦΜ με κουμπί, αποδοχή όρων. Μετά την υποβολή, η κατάσταση «έλεγξε το email σου» με τα τρία βήματα.
  - Μήνυμα όταν η ΑΑΔΕ δεν απαντά: «δεν μπορέσαμε να ελέγξουμε το ΑΦΜ τώρα — δοκίμασε ξανά σε λίγο», με το κουμπί υποβολής ανενεργό (Review Focus 1).

- [ ] **Step 2: Οπτικός έλεγχος** — `preview_start` στο `euronics-dev-safe`, άνοιγμα των τριών διαδρομών σε 1440 και σε 360 πλάτος. Καμία οριζόντια κύλιση, κανένα κείμενο κάτω από 11px στο κινητό.

- [ ] **Step 3: Typecheck και lint** — `npx tsc --noEmit`, `npm run lint`.

- [ ] **Step 4: Commit** — `git commit -m "B2B: υποδοχή, αίτηση εγγραφής και ορισμός κωδικού στο site"`

---

### Task 7: Badge, φίλτρα και ενότητα στην καρτέλα πελάτη

**Files:**
- Modify: `app/admin/(shell)/customers/page.tsx` (φίλτρα, πλήθη, `CustomerRow`)
- Modify: `components/admin/customers/CustomerList.tsx` (badge, κουμπιά γραμμής)
- Create: `components/admin/customers/B2bPanel.tsx`
- Modify: `app/admin/(shell)/customers/[id]/page.tsx`
- Modify: `lib/help/content/index.ts`

**Interfaces:**
- Consumes: `b2bBadge` από Task 1· `b2bApprove` / `b2bReject` από Task 4.
- Produces: τίποτα για άλλα tasks.

- [ ] **Step 1: Φίλτρα** — δύο εγγραφές στον πίνακα `FILTERS` του `page.tsx`: `{ k: "b2b", t: "B2B", n: b2b, I: Building2 }` και `{ k: "b2b-pending", t: "Αιτήματα B2B", n: b2bPending, I: CircleAlert }`, με τους αντίστοιχους όρους στο `where` (`b2bStatus: "approved"` / `"pending"`) και δύο `db.customer.count` στο `overviewCache`. Τα εκκρεμή **εξαιρούνται** από το γενικό πλήθος πελατών.

- [ ] **Step 2: Badge** — πεδίο `b2b: string | null` στο `CustomerRow`, και στο `CustomerList.tsx` το badge με τα τρία χρώματα του mockup (γεμάτο μπλε, προειδοποιητικό, ουδέτερο).

- [ ] **Step 3: Κουμπιά γραμμής** — έγκριση και απόρριψη μόνο σε γραμμή με `b2b === "pending"`, που καλούν τα server actions του Task 4.

- [ ] **Step 4: `B2bPanel`** στην καρτέλα πελάτη: κατάσταση, ημερομηνία αίτησης, στοιχεία μητρώου από το `CustomerEvent`, κατάσταση SoftOne, κουμπιά έγκρισης/απόρριψης και επαναποστολής συνδέσμου — όπως η οθόνη 06 του mockup.

- [ ] **Step 5: Βοήθεια** — ενότητα B2B στον οδηγό της σελίδας πελατών στο `lib/help/content/index.ts`, με `data-help` κλειδιά στα νέα σημεία (`b2b-badge`, `b2b-filters`, `b2b-panel`), και `npm run help:gen`. **Χωρίς** screenshots: η σελίδα πελατών είναι στη λίστα `PII`.

- [ ] **Step 6: Οπτικός έλεγχος** στο `/admin/customers` με τα δύο νέα φίλτρα, και `npx tsc --noEmit`.

- [ ] **Step 7: Commit** — `git commit -m "B2B: ένδειξη και φίλτρα στη λίστα πελατών, ενότητα στην καρτέλα"`
