# Κέντρο εισαγωγής προϊόντων — σχέδιο υλοποίησης

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ένα «Κέντρο εισαγωγής» για δημιουργία, συμπλήρωση/τροποποίηση και απενεργοποίηση προϊόντων από xlsx/csv, με upsert
σε είδη εκτός eshop, χαρακτηριστικά-σε-ένα-κελί με μνήμη, προεπισκόπηση πριν/μετά, αναφορές και αναίρεση. Πάνω σε καθαρό
πυρήνα που πακετάρεται ως skill για όλα τα projects.

**Architecture:**
- **`lib/data-import/`:** καθαρές συναρτήσεις, χωρίς βάση, δίκτυο ή Next. Πακετάρεται ως skill `~/.claude/skills/data-import/`.
- **`lib/catalog/import-hub/`:** οι προσαρμογείς Euronics (ζωντανή αναζήτηση SoftOne, εγγραφές, μνήμη στη βάση).
- **Υπάρχουσα λογική:** τα `supplier-import.ts` (template), `foreign-import/*` (ξένο Excel) και `deactivate.ts` μένουν. Αλλάζουν
  μόνο ώστε να χρησιμοποιούν τον κοινό εντοπισμό ειδών και τον κοινό πυρήνα.
- **UI:** ένα σημείο εισόδου με αυτόματη αναγνώριση, που οδηγεί στις υπάρχουσες ροές, ανανεωμένες μετά από έγκριση mockup.

**Tech Stack:** Next.js 16 (server actions, route handlers), Prisma/Postgres, exceljs, `node:test` μέσω `tsx --test`, lucide,
Tailwind με tokens `--fs-*`, SoftOne WS μέσω `lib/softone/*`.

**Spec:** `docs/superpowers/specs/2026-12-02-kentro-eisagogis-design.md`

**Skills ανά φάση** (ο εκτελεστής τα φορτώνει πριν από τη φάση):
- όλες: `superpowers:test-driven-development`, `superpowers:verification-before-completion`·
- Φ1–Φ3: `softone`·
- Φ4: `ui-ux-pro-max`, `unslop`, `dataviz`, `frontend-design`·
- Φ5: `xlsx`·
- Φ6: `skill-creator`·
- τέλος: `superpowers:requesting-code-review`.

## Global Constraints

- **Γλώσσα:** όλο το κείμενο UI και τα μηνύματα σφάλματος στα ελληνικά. Τα ονόματα κώδικα στα αγγλικά.
- **Γραμματοσειρές:** μόνο tokens `var(--fs-N)`, όχι σταθερά px. Inputs στο κινητό `max(1rem,1em)`.
- **Διάταξη:** καμία οριζόντια κύλιση, ποτέ δύο κάθετα scrollbars. Στόχοι αφής ≥ 44px. Έλεγχος από 360px ως desktop.
- **SoftOne — μόνο με τα υπάρχοντα:** εγγραφές μόνο μέσω `writeItem` / `createItem` / `writeWebExcluded` /
  `writeSpecTable` (lib/softone/item-write.ts). Αναγνώσεις μόνο μέσω `getTable` / `selectorRows` / `s1()`. Καμία νέα κλήση
  χωρίς `s1()` (καταγράφεται στο S1Log).
- **SoftOne — ποτέ `$CCCITEMWEBSPECSLNS`:** σβήνει όλο τον πίνακα.
- **SoftOne — διακόπτες και δικαιώματα:** εγγραφή μόνο όταν `itemWriteEnabled()` και ο χρήστης έχει `catalog.sync.run`.
  Αλλιώς οι γραμμές μένουν «σε αναμονή» (υπάρχουσα συμπεριφορά `waiting`).
- **SoftOne — δοκιμές:** καμία δοκιμαστική εγγραφή στην παραγωγή χωρίς ρητή έγκριση του χρήστη στο chat. Τα tests είναι
  καθαρά, χωρίς δίκτυο.
- **Βοήθεια:** κάθε αλλαγή σε `app/admin/**` ή `components/admin/**` ενημερώνει `lib/help/content/index.ts`, προσθέτει
  `data-help` και τρέχει `npm run help:gen` (CLAUDE.md του έργου).
- **Commit / push:** μόνο με έγκριση του χρήστη, ένα commit ανά φάση. Το push στο `master` είναι παραγωγή.
  Τα `scripts/tmp-*` δεν γίνονται ποτέ commit.
- **Έλεγχοι:** `npm test` και `npx tsc --noEmit` πρέπει να περνούν στο τέλος κάθε φάσης.
- **Βάση:** η Postgres είναι κοινή με την παραγωγή. Νέα μοντέλα Prisma προστίθενται με SQL που τρέχει πριν από το deploy
  (`prisma/sql/2026-12-02-import-hub.sql`), ποτέ `migrate reset`.

## Review Focus

1. **Timeout στη δημιουργία και μετά επανάληψη** (το 225567 στις 2/12). Αναμένεται: η επανάληψη βρίσκει ζωντανά αν δημιουργήθηκε
   (κωδικός/EAN) και κάνει ενημέρωση, όχι δεύτερο είδος. Test στην Εργασία 5.
2. **EAN από Excel σε επιστημονική μορφή ή χωρίς αρχικά μηδενικά** (`5.20123E+12`, `0123…` → `123…`). Αναμένεται: ταιριάζει με
   το είδος, γιατί η αναζήτηση γίνεται με όλες τις παραλλαγές του `eanVariants`. Test στην Εργασία 2.
3. **Ετικέτα με άνω-κάτω τελεία μέσα στην τιμή** («Ανάλυση: 3840x2160 (16:9)», «Ώρα: 10:30»). Αναμένεται: σπάει μόνο στην
   πρώτη `:`. Test στην Εργασία 6.
4. **Ο ίδιος κωδικός δύο φορές στο ίδιο αρχείο, ή σε φύλλο «νέα» ενώ υπάρχει ήδη.** Αναμένεται: η δεύτερη γραμμή σημειώνεται
   «διπλή», και η «νέα» γίνεται συμπλήρωση του υπάρχοντος, όχι σφάλμα. Test στην Εργασία 3.
5. **Ανενεργό είδος στο SoftOne (ISACTIVE=0)**, που το GetTable δεν βλέπει. Αναμένεται: δεν αντιμετωπίζεται ως νέο. Βρίσκεται
   με `selectorRows` και η γραμμή λέει «ανενεργό στο SoftOne — ενεργοποίησέ το πρώτα ή διάλεξε “Ενεργοποίηση”». Test στην
   Εργασία 3.

---

## Φάση 1 — Κοινός εντοπισμός ειδών και upsert στο template

### Task 1: Πυρήνας `lib/data-import/` (μεταφορά γενικών βοηθών)

**Files:**
- Create: `lib/data-import/values.ts` — μεταφέρονται από το `foreign-import/core.ts`: `gs1Valid`, `normEan`, `gtin14`,
  `eanVariants`, `barcodeKey`, `sameEan`, `numCell`, `labelKey`, `detectDelimiter`, `parseCsv`, `detectHeaderRow`,
  `headerSignature`.
- Modify: `lib/catalog/foreign-import/core.ts`: σβήνονται τα σώματα και μένει `export { … } from "@/lib/data-import/values"`,
  ώστε οι υπάρχοντες καλούντες να μην αλλάξουν.
- Test: `lib/data-import/values.test.ts`.

**Interfaces:**
- Produces: οι ίδιες υπογραφές με σήμερα (καμία αλλαγή συμπεριφοράς).
- Produces: `lib/data-import/index.ts`, που επανεξάγει όλο τον πυρήνα (και των επόμενων εργασιών).

- [ ] **Step 1:** Γράψε το `values.test.ts` με τις περιπτώσεις του Review Focus #2:
  ```ts
  assert.deepEqual(eanVariants("5.20123E+12"), eanVariants("5201230000000"));
  assert.ok(eanVariants("0123456789012").includes("123456789012"));
  assert.equal(numCell("1.234,50"), "1234.5");
  assert.equal(numCell("1,5"), "1.5");
  ```
  Αν το `eanVariants` δεν χειρίζεται σήμερα την επιστημονική μορφή, το test αποτυγχάνει. Η διόρθωση γίνεται στο `normEan`.
- [ ] **Step 2:** `npx tsx --test lib/data-import/values.test.ts`. Αναμένεται FAIL (το module δεν υπάρχει).
- [ ] **Step 3:** Μετακίνηση και re-export. Διόρθωση του `normEan` για `/^\d(\.\d+)?E\+\d+$/i`: μετατροπή σε ακέραιο
  κείμενο χωρίς απώλεια (`BigInt` από mantissa/εκθέτη).
- [ ] **Step 4:** `npm test`. Αναμένεται PASS σε όλα, και στο `foreign-import/core.test.ts` χωρίς αλλαγές.

### Task 2: Κοινός ζωντανός εντοπισμός ειδών

**Files:**
- Modify: `lib/softone/catalog.ts:215`: το `findOffWebItems(keys: { codes: string[]; barcodes: string[]; mtrls?: number[] })`
  προσθέτει φίλτρο `MTRL IN (…)` σε κομμάτια των 80.
- Create: `lib/catalog/import-hub/resolve-core.ts` (καθαρό) και `lib/catalog/import-hub/resolve.ts` (server-only).
- Test: `lib/catalog/import-hub/resolve-core.test.ts`.

**Interfaces:**
- Produces (core):
  ```ts
  export interface FoundItem { mtrl: number; code: string; name: string; barcode: string | null; factoryCode: string | null;
    brandId: string | null; active: boolean; onWeb: boolean; webExcluded: boolean; specGroupS1Id: number | null;
    webCat1: number | null; webCat2: number | null; source: "mirror" | "live" | "inactive" }
  export function mergeFound(mirror: FoundItem[], live: FoundItem[], inactive: FoundItem[]): FoundItem[] // ανά mtrl· προτεραιότητα mirror > live > inactive
  export function missingKeys(keys: ResolveKeys, found: FoundItem[]): ResolveKeys // ό,τι δεν βρέθηκε ακόμη (EAN συγκρίνεται με eanVariants)
  export interface ResolveKeys { mtrls: number[]; codes: string[]; barcodes: string[] }
  ```
- Produces (server):
  - `resolveItems(keys: ResolveKeys): Promise<FoundItem[]>`, με σειρά:
    1. καθρέφτης S1Item (`missing:false`)·
    2. `findOffWebItems` για όσα λείπουν·
    3. `selectorRows` για τα ανενεργά (μνήμη softone-gettable-inactive).
  - Επιστρέφει επίσης ένα πλήρες `ExtraItem` (`mapItem`) για τα `live`, ώστε να συνεχίσουν να το παίρνουν τα
    `planImport` / `applyImport`.

- [ ] **Step 1:** Test `mergeFound`: το ίδιο mtrl σε mirror και live κρατά το mirror. Ένα inactive που υπάρχει και ως live
  κρατά το live.
- [ ] **Step 2:** Test `missingKeys`: `barcodes:["5201230000000"]` με found barcode `"05201230000000"` → κενό.
- [ ] **Step 3:** FAIL → υλοποίηση → PASS (`npx tsx --test lib/catalog/import-hub/resolve-core.test.ts`).
- [ ] **Step 4:** Υλοποίηση του `resolveItems`. Τα `foreign-import/server.ts` (`compute()`) και `deactivate.ts`
  (`planDeactivation`) καλούν το `resolveItems` αντί για το δικό τους μπλοκ καθρέφτη + `findOffWebItems`. Η συμπεριφορά
  μένει ίδια: τα υπάρχοντα tests περνούν.

### Task 3: Upsert στο template (ταξινόμηση γραμμής)

**Files:**
- Create: `lib/catalog/supplier-import-core.ts` (καθαρό) και `lib/catalog/supplier-import-core.test.ts`.
- Modify: `lib/catalog/supplier-import.ts:57-160` (`decide`): χρησιμοποιεί `resolveItems` και `classifyRow`.
- Modify: `lib/catalog/supplier-import.ts:35-41`: `PlanRow.action` γίνεται
  `"create" | "update" | "fill" | "unchanged" | "error"`. Προστίθενται `matchedBy?: "mtrl" | "code" | "ean"` και
  `entersEshop?: boolean`.

**Interfaces:**
- Produces:
  ```ts
  export type RowKind = "existing" | "new";            // από το SheetMeta.kind
  export type WritePolicy = "changed" | "blanks";
  export interface RowDecision { action: "create" | "update" | "fill" | "error"; mtrl?: number; policy: WritePolicy;
    entersEshop: boolean; note?: string; error?: string }
  export function classifyRow(kind: RowKind, mtrlCell: string | undefined, match: FoundItem | null, dupOf: number | null): RowDecision
  ```
- **Κανόνες `classifyRow`:**
  - `dupOf != null` → `error`, «Το ίδιο είδος υπάρχει και στη γραμμή N».
  - `match?.source === "inactive"` → `error`, «Ανενεργό στο SoftOne (MTRL x): ενεργοποίησέ το πρώτα».
  - `kind="existing"` με match → `update`, policy `changed`.
  - `kind="existing"` χωρίς match → `error`, «Δεν βρέθηκε στο SoftOne ούτε με κωδικό/EAN».
  - `kind="new"` με match → `fill`, policy `blanks`, note «Υπάρχει ήδη στο SoftOne (MTRL x): συμπληρώνονται μόνο τα κενά».
  - `kind="new"` χωρίς match → `create`.
  - Σε κάθε περίπτωση: `entersEshop = match != null && !match.onWeb`.

- [ ] **Step 1:** Test με 7 περιπτώσεις: τις παραπάνω, και τα #4 και #5 του Review Focus.
- [ ] **Step 2:** FAIL → υλοποίηση → PASS.
- [ ] **Step 3:** Αλλαγή του `decide`:
  - συλλέγει MTRL/κωδικούς/EAN όλων των γραμμών → ένα `resolveItems`·
  - το `match` βγαίνει με την υπάρχουσα `resolveMatches` / `buildMatchIndex`·
  - το `fill` χρησιμοποιεί τα υπάρχοντα `blankOnly` / `newSpecs` / `fillBlankMemo`·
  - το `opts.extraItems` μένει προαιρετικό, για συμβατότητα με το foreign.
- [ ] **Step 4:** `npm test && npx tsc --noEmit`. Αναμένεται PASS.

### Task 4: Συμπλήρωση των πεδίων eshop στο SoftOne

**Files:**
- Create: `lib/catalog/import-hub/eshop-gaps-core.ts` και `.test.ts`.
- Modify: `lib/catalog/supplier-import.ts` (`updateInSoftone`) και `lib/catalog/foreign-import/server.ts` (εφαρμογή σε
  υπάρχον): οι αλλαγές συμπληρώνονται με το `eshopGaps`.

**Interfaces:**
- Produces:
  ```ts
  export interface GapInput { current: Partial<Record<ItemField, string | number | null>>; name: string;
    sheetGroupS1Id: number | null; webCat1: number | null; webCat2: number | null;
    dims: { weightKg?: number; lengthCm?: number; widthCm?: number; heightCm?: number } }
  export function eshopGaps(i: GapInput): ItemChanges
  ```
- **Κανόνες `eshopGaps`** (μόνο όπου το τρέχον είναι κενό ή 0):
  - `webGroup ← sheetGroupS1Id`, `webCat1/webCat2 ←` κατηγορία·
  - `webName ← name.slice(0, 64)`, με κόψιμο σε όριο λέξης·
  - `mass/dim1/dim2/dim3 ←` τα CCC ή τα dims (σύμβαση 17/11: dim1=μήκος, dim2=πλάτος, dim3=ύψος).
  - Ποτέ δεν αλλάζει μη κενή τιμή.

- [ ] **Step 1:** Tests:
  - κενό webGroup γεμίζει·
  - υπάρχον webGroup δεν αλλάζει·
  - `webName` 70 χαρακτήρων κόβεται ≤ 64 σε κενό·
  - `dim1=0` και `lengthCm=45` → `dim1: {from:0,to:45}`.
- [ ] **Step 2:** FAIL → υλοποίηση → PASS.
- [ ] **Step 3:** Σύνδεση στα δύο σημεία. Μετά το `writeItem` γίνεται `syncItem(mtrl)` + `projectItem(mtrl)`, όπως ήδη, ώστε
  το είδος να μπει αμέσως στο eshop. Ο πίνακας χαρακτηριστικών γράφεται από τη `writeItem`, όταν αλλάζει `webGroup` ή
  `longDesc` (item-write.ts:169).

#### 4β — Upsert και στους ειδικούς πίνακες eshop του SoftOne (αίτημα χρήστη 2/12)

Υπάρχουν είδη που είναι στον MTRL αλλά λείπουν από τους πίνακες του eshop. «Υπάρχει στον MTRL» **δεν** σημαίνει «είναι
πλήρες για το eshop». Για κάθε υπάρχον είδος (`update` / `fill`) η προεπισκόπηση ελέγχει **τρία επίπεδα**. Συμπληρώνει
μόνο ό,τι λείπει:

| Επίπεδο | Πίνακας | Τι θεωρείται «λείπει» | Πώς γράφεται (υπάρχουσες συναρτήσεις) |
|---|---|---|---|
| 1 | `MTRL` πεδία CCC (`CCCWEBGRSPECS`, `CCCWEBCATEGORY1/2`, web όνομα, `CCCWEIGHT/LENGTH/WIDTH/HEIGHT`, `CCCWARRANTY`) | κενό ή 0 | `eshopGaps` → `writeItem` (παραπάνω) |
| 2 | `MTREXTRA` (μέσω `ITEEXTRA`): `NUM04` τιμή web | καμία γραμμή, ή `NUM04` κενό/0 | `writeWebPrice(mtrl, τιμή αρχείου, { onlyIfBlank: true })` |
| 3 | `CCCITEMWEBSPECSLNS` (γραμμές χαρακτηριστικών) | έχει ομάδα `CCCWEBGRSPECS`, αλλά 0 γραμμές | `writeSpecTable(mtrl, memo)` με τα χαρακτηριστικά του αρχείου (Φάση 2) ή την περιγραφή |

- **Interfaces:**
  ```ts
  export interface EshopPresence { extraRow: boolean; webPrice: number | null; specLines: number; webGroup: number | null }
  export type EshopFill = { field: "webPrice" | "specTable"; reason: string }
  export function eshopTableGaps(p: EshopPresence, file: { price: number | null; hasSpecs: boolean }): EshopFill[]
  ```
  - Η `eshopTableGaps` είναι καθαρή συνάρτηση στο `eshop-gaps-core.ts`.
  - Το `EshopPresence` το διαβάζει μια νέα `readEshopPresence(mtrl)` στο `lib/catalog/import-hub/eshop-presence.ts`.
    Ο `MTREXTRA` διαβάζεται με την `readExtra`, που πρέπει να γίνει export. Οι γραμμές χαρακτηριστικών διαβάζονται με την
    υπάρχουσα ανάγνωση ανά είδος, ITEM FORM «Προβολή iSite» (δες `lib/softone/catalog.ts` / `spec-*`).
  - **Ποτέ** `$CCCITEMWEBSPECSLNS` (σβήνει όλο τον πίνακα).
- **Κανόνες:**
  - Η τιμή web γράφεται μόνο όταν το αρχείο έχει τιμή **και** το SoftOne δεν έχει. Δεν αλλάζει ποτέ υπάρχουσα.
  - Οι γραμμές χαρακτηριστικών γράφονται μόνο όταν το είδος έχει ομάδα και 0 γραμμές.
  - Η «Εξαίρεση Web» (`BOOL04`) **δεν** αλλάζει αυτόματα. Είναι απόφαση πολιτικής και τη δείχνουμε ως σημείωση γραμμής:
    «Το είδος έχει Εξαίρεση Web — δεν θα φανεί στο eshop».
- **Διακόπτες:** ισχύουν οι υπάρχοντες, `S1_WEB_PRICE_WRITE=1` και «Αλλαγές προϊόντων προς SoftOne». Όταν είναι κλειστοί,
  η προεπισκόπηση το λέει ανά γραμμή: «Θα συμπληρωνόταν η τιμή web — η εγγραφή τιμής είναι κλειστή».
- **Ανοιχτό ρίσκο:** η εγγραφή `ITEEXTRA` σε είδος **χωρίς** γραμμή `MTREXTRA` δεν έχει δοκιμαστεί (item-write.ts:173).
  - Η πρώτη πραγματική εγγραφή γίνεται σε **ένα** είδος, με ρητή έγκριση του χρήστη.
  - Ακολουθεί έλεγχος ότι δημιουργήθηκε μία γραμμή της εταιρείας της συνεδρίας.
  - Ως τότε, αυτό το επίπεδο εμφανίζεται ως «αναμένει δοκιμή» και δεν γράφει.
- **Tests (καθαρά):**
  - Χωρίς γραμμή MTREXTRA και με τιμή αρχείου → συμπληρώνεται η τιμή web.
  - Με `NUM04=499` → καμία αλλαγή.
  - Με ομάδα 1020 και 0 γραμμές, όταν το αρχείο έχει χαρακτηριστικά → συμπληρώνεται ο πίνακας χαρακτηριστικών.
  - Χωρίς ομάδα → καμία αλλαγή, με λόγο «λείπει η ομάδα χαρακτηριστικών».
- **UI (Φάση 4):** η στήλη «Τι θα γίνει» δείχνει ετικέτες ανά επίπεδο: «Πεδία eshop», «Τιμή web», «Χαρακτηριστικά».
  Η κάρτα σύνοψης μετρά «Μπαίνουν στο eshop» = είδη με τουλάχιστον μία συμπλήρωση σε επίπεδο 1–3.

### Task 5: Ασφαλής επανάληψη δημιουργίας

**Files:**
- Modify: `lib/catalog/supplier-import.ts` (`createInSoftone`) και `lib/catalog/foreign-import/pending.ts`
  (`approvePending`, γρ. 108).
- Test: προσθήκη στο `supplier-import-core.test.ts`.

**Interfaces:**
- Produces: `export function retryDecision(found: FoundItem | null): "create" | { fill: number }`.
- **Αλγόριθμος:** ακριβώς πριν από κάθε `createItem` καλείται `resolveItems({codes:[code], barcodes:[ean], mtrls:[]})`.
  Αν βρεθεί είδος, η γραμμή γίνεται `fill` αυτού του MTRL με σημείωση «Είχε δημιουργηθεί σε προηγούμενη προσπάθεια».

- **Όριο χρόνου (περιστατικό 2/12 13:08, `setData ITEM` CODE 225567, 20006 ms, «aborted due to timeout»):**
  - Το `s1Fetch` στο `lib/softone.ts:51` έχει σταθερό `AbortSignal.timeout(20000)` για όλες τις κλήσεις.
  - Πρόσθεσε προαιρετικό `timeoutMs` στα `s1Fetch` / `s1()`. Το default μένει 20000.
  - Το `createItem` (lib/softone/item-write.ts:298) καλεί `setData ITEM` με `timeoutMs: 90_000`.
  - Αν παρ' όλα αυτά λήξει, πριν δηλώσει αποτυχία κάνει `selectorRows("MTRL", "CODE", code, …)`, που βλέπει και τα
    ανενεργά (μνήμη softone-gettable-inactive).
  - Αν το είδος βρεθεί, επιστρέφει `{ ok: true, mtrl, warnings: ["Το SoftOne άργησε να απαντήσει· το είδος δημιουργήθηκε (επαληθεύτηκε)"] }`.
  - Test: καθαρή `afterTimeout(found: { MTRL: string }[] ): { ok: true; mtrl: number } | { ok: false }` στο
    `supplier-import-core.ts`.

- [ ] **Step 1:** Test: `retryDecision(null) === "create"` και `retryDecision({mtrl:9,…}) ` → `{fill:9}`.
- [ ] **Step 2:** FAIL → υλοποίηση → PASS, και σύνδεση στα δύο σημεία.
- [ ] **Step 3:** **Commit Φάσης 1 (με έγκριση):** `lib/data-import/ lib/catalog/import-hub/ lib/catalog/supplier-import*
  lib/catalog/foreign-import/ lib/catalog/deactivate.ts lib/softone/catalog.ts`.

---

## Φάση 2 — Χαρακτηριστικά σε ένα κελί

### Task 6: Ανάλυση κελιού

**Files:** Create `lib/data-import/spec-cell.ts` και `lib/data-import/spec-cell.test.ts`.

**Interfaces:**
- Produces:
  ```ts
  export interface SpecPair { label: string; value: string }
  export function parseSpecCell(text: string): { pairs: SpecPair[]; skipped: number }
  ```
- **Αλγόριθμος:**
  1. Αν υπάρχει HTML, κάθε `<tr>` με δύο `<td>/<th>` → ζεύγος. Τα `<li>`, `<br>`, `<p>` → γραμμές. Μετά αφαιρούνται τα tags
     (επανάχρηση του `toPlainText` από `lib/softone/describe.ts`).
  2. Σπάσιμο σε γραμμές με `\n`, `;`, `|`, `•`, `·`. Το `;` σπάει **μόνο** όταν ακολουθεί κάτι που μοιάζει με ετικέτα
     (λέξεις και μετά `:`), ώστε μια τιμή «A; B» χωρίς ετικέτα να μένει ενωμένη.
  3. Ετικέτα–τιμή στην **πρώτη** εμφάνιση των `:`, `=` ή `\t`. Η ετικέτα έχει ≤ 7 λέξεις, δεν είναι μόνο αριθμός και δεν
     τελειώνει σε `http`, όπως οι κανόνες του `parseDescription`.
  4. Η ίδια ετικέτα δεύτερη φορά κρατά την πρώτη.

- [ ] **Step 1:** Tests:
  ```ts
  parseSpecCell("Χρώμα: Λευκό; Ενεργειακή κλάση: A; Χωρητικότητα: 9 kg")
    // → 3 ζεύγη, values "Λευκό","A","9 kg"
  parseSpecCell("Ανάλυση: 3840x2160 (16:9)").pairs[0]
    // → {label:"Ανάλυση", value:"3840x2160 (16:9)"}
  parseSpecCell("<ul><li>Βάρος: 2 kg</li><li>Χρώμα: Μαύρο</li></ul>").pairs.length === 2
  parseSpecCell("<table><tr><td>Ισχύς</td><td>2000 W</td></tr></table>").pairs[0]
    // → {label:"Ισχύς", value:"2000 W"}
  parseSpecCell("Ισχύς=2000W|Τάση=230V")             // → 2 ζεύγη
  parseSpecCell("Πολύ καλό προϊόν για το σπίτι.")    // → { pairs: [], skipped: 1 }
  parseSpecCell("Χρώμα: Λευκό\nΧρώμα: Μαύρο").pairs   // → 1 ζεύγος, "Λευκό"
  ```
- [ ] **Step 2:** FAIL → υλοποίηση → PASS.

### Task 7: Αντιστοίχιση ετικετών με μνήμη

**Files:** Create `lib/data-import/label-match.ts` και `.test.ts`.

**Interfaces:**
- Produces:
  ```ts
  export interface LabelStat { label: string; count: number; samples: string[] }   // ≤ 3 δείγματα
  export interface TargetDef { key: string; name: string; aliases?: string[] }
  export type MatchHow = "memory" | "exact" | "alias" | "similar" | "none";
  export interface LabelMatch { label: string; key: string | null; how: MatchHow; score: number }
  export function collectLabels(cells: string[]): LabelStat[]   // από parseSpecCell, ταξινόμηση κατά count desc
  export function matchLabels(labels: LabelStat[], defs: TargetDef[], memory: Record<string, string | "ignore">): LabelMatch[]
  export const labelNorm: (s: string) => string
  ```
- **Κανόνες:**
  - `labelNorm` = `labelKey` + αφαίρεση μονάδας σε παρένθεση στο τέλος (« (kg)», « (εκ.)»).
  - Σειρά ελέγχου: memory → exact → alias → similar.
  - **similar:** ομοιότητα λέξεων (Jaccard των `fold`-λέξεων ≥ 0.6) ή `prefixDistance` ≤ 2 από το
    `lib/catalog/search-fold.ts`. Ποτέ δεν διαλέγει όταν δύο defs έχουν το ίδιο σκορ (γίνεται `none`).
  - Το `memory` με τιμή `"ignore"` επιστρέφει `key:null, how:"memory"`.

- [ ] **Step 1:** Tests:
  - «Ενεργειακή Κλάση (EU)» ↔ def «Ενεργειακή κλάση» → `exact`·
  - «Βάρος (kg)» ↔ «Βάρος» → `exact`·
  - memory νικά το exact·
  - ισοπαλία δύο defs → `none`·
  - «Χωρητικοτητα» (χωρίς τόνο) → `exact`.
- [ ] **Step 2:** FAIL → υλοποίηση → PASS.

### Task 8: Στόχος `specCell` στον οδηγό στηλών + μνήμη στη βάση

**Files:**
- Modify: `lib/catalog/foreign-import/core.ts:8-20`: προσθήκη `| { kind: "specCell" }` στο `Target`. Το `MappingConfig` και το
  `SavedConfig` παίρνουν `specCellMap?: Record<string /*groupS1Id*/, Record<string /*labelNorm*/, string /*spec name*/ | "ignore" | "desc">>`.
  Η τιμή `"desc"` προσθέτει τη γραμμή «Ετικέτα: τιμή» στο `fields.descText`.
- Modify: `lib/catalog/foreign-import/core.ts:321` (`toRows`): για κάθε στήλη `specCell`, `parseSpecCell` → για την ομάδα της
  γραμμής (από `categoryId` → groupS1Id, που δίνεται ως παράμετρος `groupOf`) → `row.specs[name] = value`, μόνο αν δεν
  υπάρχει ήδη τιμή από δική της στήλη.
- Modify: `suggest()`: επικεφαλίδες «Χαρακτηριστικά», «Specifications», «Τεχνικά χαρακτηριστικά», «Features», «Περιγραφή
  τεχνική» → `specCell`, όταν τα δείγματα δίνουν ≥ 2 ζεύγη στο `parseSpecCell`.
- Modify: `prisma/schema.prisma`: νέο μοντέλο, και `prisma/sql/2026-12-02-import-hub.sql` με το αντίστοιχο `CREATE TABLE`.
  ```prisma
  /// Μνήμη αντιστοίχισης ετικέτας αρχείου → χαρακτηριστικό ομάδας, κοινή για όλους τους προμηθευτές
  model SpecLabelAlias {
    id        String   @id @default(cuid())
    label     String   // labelNorm
    groupS1Id Int
    specName  String?  // null = αγνόηση
    uses      Int      @default(1)
    updatedAt DateTime @updatedAt
    @@unique([label, groupS1Id])
  }
  ```
- Create: `lib/catalog/import-hub/spec-memory.ts`:
  - `loadLabelMemory(groupS1Ids: number[]): Promise<Record<number, Record<string, string | "ignore">>>`·
  - `rememberLabels(groupS1Id: number, map: Record<string, string | "ignore">): Promise<void>` (upsert + uses++).
- Modify: `app/admin/(shell)/catalog/templates/import/actions.ts`: προσθήκη
  - `specCellLabels(jobInput) → { groups: { groupS1Id, group, labels: LabelMatch & LabelStat[] , defs: TargetDef[] }[] }`·
  - `saveSpecCellMap(...)`.
- Test: `core.test.ts`: `toRows` με στήλη `specCell` και `specCellMap` γεμίζει `specs`. Μια ετικέτα με «ignore» δεν μπαίνει.
  Η τιμή από ξεχωριστή στήλη `spec` υπερισχύει του κελιού.

- [ ] **Step 1:** Γράψε τα 3 tests του `toRows` → FAIL.
- [ ] **Step 2:** Υλοποίηση στο `core.ts` → PASS.
- [ ] **Step 3:** Μοντέλο, SQL και `spec-memory.ts`. `npx prisma generate && npx tsc --noEmit`. Το SQL **δεν** τρέχει στη βάση
  πριν από την έγκριση του χρήστη (κοινή με παραγωγή).
- [ ] **Step 4:** Server actions, με τον ίδιο έλεγχο δικαιώματος όπως οι γειτονικές (`catalog.products.write`).
- [ ] **Step 5:** **Commit Φάσης 2 (με έγκριση).**

---

## Φάση 2β — Αντιστοίχιση κατηγοριών και τιμών χαρακτηριστικών με κάθε μέθοδο

Σειρά εκτέλεσης: μετά την Task 8, πριν από τη Φάση 3. Κάθε πρόταση φέρει **πηγή** και **βεβαιότητα**, που φαίνονται στο UI.

### Task 18: Καταρράκτης κατηγορίας με μνήμη

**Files:**
- Create: `lib/data-import/category-match.ts` και `.test.ts`.
- Create: `lib/catalog/import-hub/category-memory.ts`.
- Modify: `prisma/schema.prisma` + `prisma/sql/2026-12-02-import-hub.sql`:
  ```prisma
  /// Τιμή κατηγορίας αρχείου (ή διαδρομή) → δική μας κατηγορία, κοινή για όλους τους προμηθευτές
  model CategoryAlias {
    id         String   @id @default(cuid())
    value      String   @unique // labelNorm της τιμής/διαδρομής
    categoryId String?  // null = ο χρήστης την άφησε ρητά χωρίς κατηγορία
    uses       Int      @default(1)
    updatedAt  DateTime @updatedAt
  }
  ```
- Modify: `lib/catalog/foreign-import/server.ts`:
  - Το `toRows` / `compute()` εφαρμόζει τον καταρράκτη σε κάθε γραμμή χωρίς κατηγορία, πριν από το AI.
  - Το `guessFileCategories` (γρ. 625) στέλνει στο AI μόνο όσες μένουν.
  - Το `setRowCategories` και ο χάρτης `categoryMap` γράφουν και στη μνήμη (`rememberCategories`).

**Interfaces:**
- Produces:
  ```ts
  export interface CatNode { id: string; path: string[] /* ρίζα → φύλλο */; groupS1Id: number | null }
  export interface Sibling { brand: string; model: string; categoryId: string }  // υπάρχοντα είδη μας
  export type CatHow = "memory" | "path" | "sibling" | "keywords";
  export interface CatPick { categoryId: string; how: CatHow; sure: boolean; why: string } // why: ελληνικά, για το UI
  export function splitCategoryPath(v: string): string[]   // «A > B > C», «A/B/C», «A | B», «A » B», «A\B»
  export function matchCategory(
    input: { value?: string; name: string; brand?: string; model?: string },
    ctx: { nodes: CatNode[]; memory: Record<string, string | null>; siblings: Sibling[] },
  ): CatPick | null
  ```
- **Σειρά καταρράκτη:**
  1. **memory:** η τιμή ή η πλήρης διαδρομή ως έχει. `sure`.
  2. **path:** το φύλλο της διαδρομής ταιριάζει με όνομα κόμβου (`labelNorm`, ενικός/πληθυντικός με κοινό πρόθεμα ≥ 5
     γραμμάτων). Αν ταιριάζουν πολλοί κόμβοι, νικά όποιος έχει τους περισσότερους κοινούς προγόνους με τη διαδρομή.
     `sure` μόνο σε μοναδικό ταίριασμα.
  3. **sibling:** ίδια μάρκα και κοινό πρόθεμα μοντέλου ≥ 4 χαρακτήρες με υπάρχον είδος μας (το μακρύτερο πρόθεμα νικά,
     ισοπαλία με διαφορετικές κατηγορίες → παράλειψη). `sure` αν πρόθεμα ≥ 6.
  4. **keywords:** όνομα κόμβου-φύλλου που εμφανίζεται ολόκληρο στο όνομα του προϊόντος (`fold`). Νικά το μακρύτερο
     όνομα. Πάντα `sure:false`.
  - Ό,τι μένει πάει στο υπάρχον AI (`suggestProductCategories`).
- Produces (server):
  - `loadCategoryContext(brandIds: string[]): Promise<{ nodes: CatNode[]; memory: Record<string, string | null>; siblings: Sibling[] }>`.
    Τα siblings προέρχονται από Product, με τη μάρκα, τον κωδικό κατασκευαστή ή το SKU, και την κατηγορία web.
  - `rememberCategories(map: Record<string, string | null>): Promise<void>`.

- [ ] **Step 1:** Tests:
  - το `splitCategoryPath` σε 5 μορφές διαχωριστικών·
  - memory νικά path·
  - η διαδρομή «Οικιακές > Πλυντήρια Ρούχων» ταιριάζει στον κόμβο «Πλυντήρια ρούχων»·
  - δύο κόμβοι «Αξεσουάρ» κάτω από διαφορετικούς γονείς: νικά ο σωστός γονιός·
  - το sibling «WW90T554DAW» ταιριάζει με «WW80T554DAW» (ίδια μάρκα)·
  - ισοπαλία sibling σε 2 κατηγορίες → null·
  - το όνομα «Πλυντήριο Ρούχων Bosch 9kg» → keywords, `sure:false`·
  - χωρίς τίποτα → null.
- [ ] **Step 2:** FAIL → υλοποίηση → PASS.
- [ ] **Step 3:** Μοντέλο, SQL (δεν τρέχει) και `category-memory.ts`. Σύνδεση στο `server.ts`. Το `ForeignPlanRow` αποκτά
  `categoryHow?: CatHow | "ai" | "column" | "sheet"`, για να φαίνεται στο UI. Τρέχουν `npm test` και `npx tsc --noEmit`.

### Task 19: Χαρακτηριστικά από την περιγραφή και ευθυγράμμιση τιμών

**Files:**
- Create: `lib/data-import/value-match.ts` και `.test.ts`.
- Modify: `lib/catalog/foreign-import/core.ts` (`toRows`):
  - Αν το `config.specsFromDesc === true`, οι γραμμές «Ετικέτα: τιμή» του `fields.descText` περνούν από το
    `parseSpecCell`.
  - Μετά ακολουθούν την ίδια αντιστοίχιση ετικετών (`specCellMap`) με την Task 8.
  - Μια τιμή από δική της στήλη ή από κελί χαρακτηριστικών υπερισχύει.
- Modify: `prisma/schema.prisma` + SQL:
  ```prisma
  /// Τιμή χαρακτηριστικού αρχείου → επιλογή μας (S1SpecOption), ανά χαρακτηριστικό
  model SpecValueAlias {
    id        String   @id @default(cuid())
    groupS1Id Int
    specCode  Int
    value     String   // valueNorm
    option    String   // η τιμή όπως είναι στις επιλογές μας
    uses      Int      @default(1)
    updatedAt DateTime @updatedAt
    @@unique([groupS1Id, specCode, value])
  }
  ```
- Create: `lib/catalog/import-hub/value-memory.ts` με `loadValueMemory(groupS1Ids)` και `rememberValues(...)`.
- Modify: `lib/catalog/foreign-import/server.ts`:
  - Για κάθε χαρακτηριστικό με επιλογές (S1SpecOption), η τιμή περνά από το `matchValue`.
  - Οι τιμές χωρίς ταίριασμα σε χαρακτηριστικό φίλτρου (`isFilter`) γίνονται προειδοποίηση γραμμής: «Η τιμή “Bianco” δεν
    είναι στις επιλογές του φίλτρου “Χρώμα”».
  - Δεν μπλοκάρουν την εγγραφή.

**Interfaces:**
- Produces:
  ```ts
  export const valueNorm: (s: string) => string
  // fold + ελληνικά/λατινικά ομόγλυφα (Α→A, Β→B, Ε→E, Κ→K, Μ→M, Ν→N, Ο→O, Ρ→P, Τ→T, Χ→X)
  // + «9kg»→«9 kg», «9,0»→«9» + κενά
  export type ValueHow = "exact" | "memory" | "normalized" | "none";
  export function matchValue(value: string, options: string[], memory: Record<string, string>):
    { option: string | null; how: ValueHow }
  ```
- Ελεύθερα χαρακτηριστικά, χωρίς επιλογές, περνούν όπως είναι, μόνο με trim.

- [ ] **Step 1:** Tests:
  - «Α+++» (ελληνικό Α) → επιλογή «A+++»·
  - «9kg» → «9 kg»·
  - memory «Bianco» → «Λευκό»·
  - «Πράσινο» χωρίς επιλογή → `none`·
  - περιγραφή με «Χρώμα: Λευκό» και `specsFromDesc` γεμίζει τα specs·
  - στήλη «Χρώμα» = «Μαύρο» νικά την περιγραφή.
- [ ] **Step 2:** FAIL → υλοποίηση → PASS. Μοντέλο, SQL (δεν τρέχει), σύνδεση. `npm test` και `npx tsc --noEmit`.

### Task 20: Επιλογή «Συμπλήρωση από Icecat και EPREL» στην εισαγωγή

Αίτημα χρήστη (2/12): checkbox κατά την εισαγωγή, ώστε η εισαγωγή να βγαίνει ολοκληρωμένη.

**Files:**
- Create: `lib/data-import/merge-sources.ts` και `.test.ts`.
- Create: `lib/catalog/import-hub/enrich-sources.ts` (server).
- Modify:
  - `ImportOptions` (supplier-import.ts) και `EngineOpts` (foreign server): `enrich?: { icecat: boolean; eprel: boolean }`.
    Προεπιλογή και τα δύο `true`.
  - `planImport` / `previewForeign`: η αναζήτηση γίνεται **στην προεπισκόπηση**.
  - `applyImport` / `applyForeign`: γράφουν ό,τι δείχνει η προεπισκόπηση.

**Interfaces:**
- Consumes:
  - `enrichFromIcecat({ ean, sku, modelCode, brand })` (lib/catalog/enrich.ts:55), που επιστρέφει `EnrichResult` με
    `specs` και `images`·
  - `findInEprel({ sku, title }, null, brand)` (lib/catalog/eprel-match.ts:142) και `eprelGroupsFor`·
  - `matchLabels` / `labelNorm` (Task 7) και η μνήμη ετικετών `loadLabelMemory` (Task 8).
- Produces (core):
  ```ts
  export type Source = "file" | "icecat" | "eprel";
  export interface SourcedSpecs { source: Source; specs: Record<string, string> }  // ήδη αντιστοιχισμένα σε δικά μας ονόματα
  export function mergeSources(current: Record<string, string>, layers: SourcedSpecs[]):
    { specs: Record<string, string>; from: Record<string, Source>; conflicts: { spec: string; file: string; eprel: string }[] }
  ```
- **Κανόνες `mergeSources`:**
  - Προτεραιότητα: τρέχουσα μη κενή τιμή του είδους > αρχείο > EPREL > Icecat.
  - **Εξαίρεση για την ενεργειακή κλάση και την κλίμακα:** το EPREL νικά το Icecat. Αν διαφέρει από το αρχείο, προκύπτει
    `conflicts`, κρατιέται η τιμή του αρχείου και η γραμμή παίρνει προειδοποίηση.
  - Όνομα χαρακτηριστικού ενεργειακής κλάσης: όπως το βρίσκει το `energyFromSpecs` (lib/softone/describe.ts).
- Produces (server):
  ```ts
  enrichRows(rows: { key: string; ean: string | null; code: string; model: string | null; brand: string; title: string; groupS1Id: number | null }[],
    opts: { icecat: boolean; eprel: boolean }):
    Promise<Map<string, { layers: SourcedSpecs[]; images: string[]; notes: string[] }>>
  ```
- **Συμπεριφορά `enrichRows`:**
  - **Icecat:**
    - Οι ετικέτες του Icecat περνούν από `matchLabels` στα χαρακτηριστικά της ομάδας, με μνήμη. Όσες δεν αντιστοιχίζονται
      αγνοούνται και μετριούνται στη σημείωση.
    - Οι φωτογραφίες προστίθενται **μόνο** αν το είδος δεν έχει καμία, με τη ροή media που υπάρχει ήδη.
  - **EPREL:** μόνο για ομάδες με ενεργειακή σήμανση (`eprelGroupsFor`).
  - **Ταχύτητα:**
    - ταυτόχρονες κλήσεις 4·
    - επανάχρηση αποτελέσματος από τον πίνακα Enrichment, αν βρέθηκε τις τελευταίες 30 ημέρες·
    - όριο 300 γραμμές ανά προεπισκόπηση. Οι υπόλοιπες γραμμές σημειώνονται «Icecat/EPREL μετά την εκτέλεση» και τρέχουν
      στο apply.
  - **Σφάλματα:** ένα σφάλμα πηγής δεν αποτυγχάνει τη γραμμή, γίνεται σημείωση.
- **Προεπισκόπηση:**
  - Κάθε `FieldDiff` (Task 10) αποκτά `source?: Source`. Το UI γράφει «από Icecat» / «από EPREL».
  - Σημειώσεις γραμμής: «Icecat: 14 χαρακτηριστικά, 6 φωτογραφίες», «EPREL: βρέθηκε (μοντέλο X)», «EPREL: διφορούμενο —
    έλεγξέ το», «EPREL: δεν βρέθηκε».
- **Μετά τη δημιουργία:** αν βρέθηκε μοντέλο στο EPREL, καλείται `matchProductEprel(productId)`, ώστε να αποθηκευτούν η
  ετικέτα και το δελτίο (fiche) όπως σε κάθε προϊόν.
- **UI (Φάση 4):** checkbox «Συμπλήρωση κενών από Icecat και EPREL», με εξήγηση «Βρίσκει χαρακτηριστικά, φωτογραφίες και
  ενεργειακή κλάση από τις επίσημες βάσεις. Συμπληρώνει μόνο ό,τι λείπει· το αρχείο σου έχει προτεραιότητα».
  Δύο υπο-επιλογές, Icecat και EPREL. `data-help`: `hub.enrich`.

- [ ] **Step 1:** Tests `mergeSources`:
  - τρέχουσα τιμή νικά τα πάντα·
  - αρχείο > Icecat·
  - EPREL > Icecat στην ενεργειακή κλάση·
  - αρχείο «A» και EPREL «B» → `conflicts` και κρατά «A»·
  - Icecat μόνο → `from` = "icecat".
- [ ] **Step 2:** FAIL → υλοποίηση → PASS.
- [ ] **Step 3:** `enrich-sources.ts` και σύνδεση σε προεπισκόπηση και εκτέλεση. Καμία κλήση Icecat/EPREL στα tests.
  `npm test` και `npx tsc --noEmit`. **Commit Φάσης 2β (με έγκριση).**

---

### Task 21: Μάθηση από τα πραγματικά αρχεία του πελάτη

Βάση: `docs/superpowers/specs/2026-12-02-deigmata-pelati.md` (Globalsat CSV, Braintrust xlsx). Τρέχει μετά την Task 19.
Οι Tasks 6/7/18 παίρνουν επιπλέον test cases από εδώ.

**Files:**
- Create: `lib/data-import/columns.ts` και `.test.ts`.
- Create: `lib/data-import/health.ts` και `.test.ts`.
- Create: `lib/data-import/numbers.ts` και `.test.ts`.
- Modify: `lib/catalog/foreign-import/core.ts`:
  - Το `suggest` / `suggestTarget` συμβουλεύεται το `guessFromValues`, όταν η επικεφαλίδα δεν αναγνωρίζεται ή όταν το
    περιεχόμενο τη διαψεύδει.
  - Η μετατροπή κόστους/λιανικής χρησιμοποιεί το `parseNumber` με τη μορφή της στήλης.
  - Στόχος `{ kind: "supplierStatus" }` με χάρτη `statusMap: Record<string, "active" | "obsolete" | null>`.
- Modify: Task 7 (`label-match.ts`):
  - Τα `TargetDef` μπορεί να είναι και **πεδία**: `guaranteeMonths`, `weightKg`, `dims`, `brand` → ignore.
  - Βασικό λεξικό δίγλωσσων συνωνύμων (`LABEL_ALIASES`): Χρώμα/Color, Εγγύηση/Warranty/Διάρκεια Εγγύησης,
    Βάρος/Weight/Βάρος (gr), Διαστάσεις/Dimensions, Ισχύς/Power, Χωρητικότητα/Capacity, Τύπος/Type.
- Modify: Task 6 (`spec-cell.ts`):
  - Οι τιμές «N/A», «n/a», «-», «—», «NA» αγνοούνται (μετρώνται στο `skipped`).
  - Ένα `<LI>` χωρίς ετικέτα επιστρέφεται ως `text` (νέο πεδίο `text: string[]`), για την περιγραφή.
- Modify: Task 18 (`category-match.ts`):
  - Είσοδος `path` από πολλές στήλες (`pathColumns: number[]` στο config).
  - Οι αριθμοί στο τέλος τμήματος αφαιρούνται («Wearables1» → «Wearables»).
  - Ταίριασμα με πρόθεμα για κομμένα ονόματα («Τηλεόραση & Περιφερι»).

**Interfaces:**
- Produces:
  ```ts
  // columns.ts
  export type ValueGuess = "barcode" | "url-image" | "spec-cell" | "dims" | "number" | "price" | "flag01" | "status" | "text";
  export function guessFromValues(samples: string[]): { guess: ValueGuess; share: number } // share = ποσοστό δειγμάτων που ταιριάζουν
  // κανόνες: ≥ 80% GS1-έγκυρα → barcode· ≥ 80% http(s) εικόνας → url-image· ≥ 60% με ≥ 2 ζεύγη parseSpecCell → spec-cell·
  // ≥ 80% «a x b x c» → dims· ≥ 80% {0,1} → flag01· ≥ 80% {active,obsolete,discontinued,eol,ενεργό,καταργημένο} → status
  // health.ts
  export interface FileWarning { column: string; kind: "ean-scientific" | "mixed-decimal" | "mostly-empty"; rows: number; total: number; message: string }
  export function fileHealth(headers: string[], rows: string[][], targets: Record<number, string>): FileWarning[]
  // ean-scientific μήνυμα: «Το barcode χάλασε από το Excel σε 2.827 από 2.876 γραμμές (επιστημονική μορφή). Το ταίριασμα θα
  // γίνει με κωδικό κατασκευαστή και μάρκα. Για πλήρη αποτελέσματα ζήτα το αρχείο ξανά ή άνοιξέ το με τη στήλη ως Κείμενο.»
  // numbers.ts
  export type NumFormat = "el" | "en";            // el: 1.234,50 · en: 1,234.50
  export function detectNumFormat(samples: string[]): NumFormat
  export function parseNumber(s: string, f: NumFormat): number | null
  ```
- **Κατάσταση προμηθευτή:**
  - γραμμή `obsolete` που θα ήταν `create` → `unchanged` με σημείωση «Καταργημένο από τον προμηθευτή — δεν δημιουργείται»·
  - υπάρχον είδος `obsolete` → περνά στη λίστα «προτείνεται απενεργοποίηση» του τελικού βήματος (υπάρχον `missingFromJob`
    / `deactivateMissing`).
- **Μάρκα:** το `brandMap` αποκτά αυτόματη πρόταση με `fold` χωρίς κενά και σύμβολα («BEQUIET» ↔ «be quiet!») και πρόθεμα
  λέξης («CORSAIR MEMORY» → «Corsair»), πάντα ως πρόταση με σήμανση, ποτέ σιωπηλά.

- [ ] **Step 1:** Tests, με συνθετικά δείγματα στη μορφή των δύο αρχείων και χωρίς πραγματικές τιμές:
  - η στήλη «PartNumber» με EAN → barcode·
  - «Attributes» → spec-cell·
  - «10.6 x 9.4 x 15.8» → dims·
  - «Obsolete/Active» → status·
  - `fileHealth` στα «5,21302E+12» → ean-scientific με σωστούς μετρητές·
  - `parseNumber("111,22","el") === 111.22`, `parseNumber("3.10","en") === 3.1`, `detectNumFormat(["111,22","80"]) === "el"`·
  - `parseSpecCell(" Χρώμα : Λευκό| Ραδιόφωνο : N/A | Βάρος : 670 gr")` → 2 ζεύγη·
  - `<LI>` χωρίς STRONG → `text`·
  - `matchLabels` «Warranty» → πεδίο `guaranteeMonths`·
  - «Βάρος (gr)» → `weightKg` (με μετατροπή g→kg μέσω `applyTransform` του xml-import)·
  - διαδρομή «Κινητή Τηλεφωνία > Wearables1 > Smartwatch2» καθαρίζεται.
- [ ] **Step 2:** FAIL → υλοποίηση → PASS. `npm test` και `npx tsc --noEmit`.
- [ ] **Step 3 (τοπικός έλεγχος, χωρίς εγγραφές):**
  - `scripts/tmp-sample-dryrun.ts` διαβάζει τα δύο αρχεία από `~/Downloads`·
  - τρέχει `toRows`, `fileHealth`, `guessFromValues`, `parseSpecCell` / `collectLabels` και τυπώνει σύνοψη (στήλες →
    στόχοι, προειδοποιήσεις, ετικέτες top-20, κατηγορίες)·
  - **δεν** γίνεται commit (κανόνας tmp scripts).

---

## Φάση 3 — Αναγνώριση αρχείου και ένα σημείο εισόδου (λογική)

### Task 9: Αναγνώριση αρχείου

**Files:** Create `lib/data-import/detect.ts` και `.test.ts`. Create `lib/catalog/import-hub/detect.ts` (server, ανάγνωση
workbook με exceljs + `_meta` + `lookupMapping`).

**Interfaces:**
- Produces (core):
  ```ts
  export type FileKind =
    | { kind: "template"; sub: "existing" | "new" | "media"; brand: string; groups: string[]; rows: number; generatedAt: string }
    | { kind: "keys"; rows: number; keyColumn: string }          // μόνο κωδικοί/EAN/MTRL (≤ 3 στήλες, ≥ 1 κλειδί)
    | { kind: "foreign"; rows: number; headerRow: number; sheets: string[] };
  export function detectKind(input: { sheetNames: string[]; meta: unknown | null; firstSheet: string[][] }): FileKind
  export function suggestIntent(k: FileKind): "upsert" | "fill" | "deactivate"
  ```
- Produces (server): `inspectUpload(file: File): Promise<{ kind: FileKind; savedMapping: SavedMappingRef | null }>`.

- [ ] **Step 1:** Tests:
  - `meta.kind="new"` → template/new με τα ονόματα ομάδων·
  - 1 στήλη «Κωδικός» + 40 γραμμές → keys, intent deactivate·
  - τιμοκατάλογος 12 στηλών → foreign, intent upsert·
  - χαλασμένο meta (`"{"`) → foreign, όχι σφάλμα.
- [ ] **Step 2:** FAIL → υλοποίηση → PASS.
- [ ] **Step 3:** Route `app/api/admin/catalog/import-hub/inspect/route.ts` (POST multipart, ≤ 20 MB, ίδιο auth με το
  `import/route.ts`). Επιστρέφει `inspectUpload`. Καμία εγγραφή.

### Task 10: Γραμμές προεπισκόπησης «πριν → μετά»

**Files:** Create `lib/data-import/diff.ts` και `.test.ts`.

**Interfaces:**
- Produces:
  ```ts
  // ΓΕΝΙΚΟΙ τύποι (επαναχρησιμοποιήσιμοι σε κάθε project): καμία λέξη SoftOne/MTRL/eshop στον τύπο — τα ονόματα
  // συστημάτων είναι δεδομένα (labels), όχι τύποι.
  export interface FieldDiff { field: string; label: string; before: string; after: string;
    targets: string[];                       // π.χ. ["SoftOne", "eshop"] — ετικέτες «Πού γράφεται»
    reason: "blank" | "changed" | "new"; source?: string; note?: string }   // source: «αρχείο», «Icecat», «EPREL», «μνήμη»
  export interface DiffGroup { key: string; title: string; hint?: string; state?: "fill" | "skip" | "pending" | "info";
    stateNote?: string; diffs: FieldDiff[] }   // Euronics: «Πεδία eshop», «Τιμή web», «Χαρακτηριστικά», «Μόνο στο eshop»
  export type RowStatus = "create" | "fill" | "update" | "unchanged" | "problem";
  export interface PreviewRow { key: string; rowNo: number; title: string; subtitle?: string; status: RowStatus;
    ref?: { label: string; href?: string };  // Euronics: { label: "MTRL 152384", href: "/admin/catalog/products/…" }
    matchedBy?: string; category?: { label: string; source?: string };
    highlight?: string;                      // Euronics: «Μπαίνει τώρα στο eshop»
    groups: DiffGroup[]; notes: string[]; warnings: string[]; errors: string[] }
  export function summarize(rows: PreviewRow[]): Record<RowStatus, number> & { highlighted: number }
  ```
- Modify: οι προσαρμογείς γυρίζουν `PreviewRow[]`:
  - το `planImport` (supplier-import.ts:163) χαρτογραφεί τα `PlanRow.changes`·
  - το `previewForeign` (server.ts:336) χαρτογραφεί τα `ForeignPlanRow`.
  - Οι υπάρχοντες τύποι μένουν. Προστίθεται `toPreview()` σε κάθε module.

- [ ] **Step 1:** Test `summarize`: μετράει σωστά, και το `highlighted` μετράει μόνο `fill`/`update` με `highlight`.
- [ ] **Step 2:** FAIL → υλοποίηση → PASS, και `toPreview` στους δύο προσαρμογείς με ένα test ο καθένας, με fixture
  `PlanRow` / `ForeignPlanRow`.
- [ ] **Step 3:** **Commit Φάσης 3 (με έγκριση).**

---

## Φάση 4 — UI (μόνο μετά από έγκριση mockup)

> **Το mockup εγκρίθηκε 2/12/2026.** Ο χρήστης ζήτησε το UI να είναι **επαναχρησιμοποιήσιμο component για όλα τα
> projects**.

### Κανόνας Φάσης 4: γενικά components + λεπτός προσαρμογέας

- **`components/data-import/`** είναι το γενικό UI, σε αντιστοιχία με το `lib/data-import/`.
  - Επιτρέπονται μόνο React, `components/ui/*` (shadcn: button, checkbox, sheet, dialog, badge, input, separator),
    `lucide-react` και τύποι από `lib/data-import`.
  - **Απαγορεύονται** imports από `@/lib/softone`, `@/lib/catalog`, `@/lib/db`, `@prisma/*`, `next/navigation` και server
    actions.
  - Τα δεδομένα μπαίνουν με props. Οι ενέργειες είναι callbacks (`onUpload`, `onInspect`, `onRun`, `onRetry`, `onUndo`).
  - Οι αποφάσεις του project (επίπεδα, ετικέτες πηγής, σύνδεσμοι) είναι δεδομένα στο `PreviewRow` (Task 10).
- **Components**, ένα αρχείο το καθένα, όλα `"use client"` (εκτός από το `labels.el.ts`):
  - `ImportStatusStrip`: η λωρίδα-υπογραφή, «Τίποτα δεν έχει γραφτεί ακόμη» / «Γράφει τώρα · παρτίδα 4 από 7» /
    «Γράφτηκαν N…».
  - `FileDrop`: το πλαίσιο ανεβάσματος.
  - `DetectedFileCard`: η κάρτα αναγνώρισης, με `kind`, τίτλο, κουκκίδες και ενέργειες.
  - `IntentPicker<T>`: οι επιλογές με αριθμούς και «Προτείνεται».
  - `EnrichSources`: τα κουτάκια πηγών συμπλήρωσης, π.χ. Icecat / EPREL, με `sources: {key,label,hint}[]`.
  - `CellMapper`: ετικέτες κελιού → στόχοι, με σήμανση πηγής και μετρητή.
  - `PreviewSummary`: η stacked μπάρα ανά `RowStatus`, με λεζάντες και κουμπιά-φίλτρα (skill `dataviz`).
  - `PreviewTable`: γραμμές, φίλτρα και αναζήτηση.
    - Χωρίς νέο dependency virtualizer: σελιδοποίηση 100 ανά σελίδα.
    - `// shortcut:` σχόλιο, να γίνει virtualizer όταν οι γραμμές ξεπεράσουν τις ~2.000 ανά αρχείο.
  - `RowDiffDrawer`: τα `groups` με πριν → μετά, πηγή και «Πού γράφεται».
  - `WritePolicy`: «Μόνο τα κενά» / «Ό,τι άλλαξε στο αρχείο».
  - `RunProgress`: παρτίδες, μετρητές και «Ξανατρέξε τις αποτυχημένες (K)».
  - `RunHistory`: λίστα εκτελέσεων και διάλογος «Επαναφορά».
  - `ImportWizard`: το κέλυφος βημάτων, που συνθέτει τα παραπάνω με `steps` από props.
  - `labels.el.ts`: όλα τα κείμενα, ελληνικά default. Το `labels` prop επιτρέπει αλλαγή ή άλλη γλώσσα.
- **Styling:**
  - Μόνο σημασιολογικές μεταβλητές μέσω Tailwind (`bg-background`, `text-muted-foreground`, `border`, `text-primary`)
    και ένα μικρό σύνολο `--di-*` με fallback στις shadcn, π.χ. `--di-new: var(--primary)`.
  - Στο Euronics αντιστοιχίζονται στα `eu-*` σε ένα σημείο (`globals.css`).
  - Τυπογραφία μόνο με τα fluid tokens `--fs-*`.
- **Φρουρός επαναχρησιμοποίησης:** `components/data-import/boundary.test.ts`. Σαρώνει τα αρχεία του φακέλου και
  αποτυγχάνει σε απαγορευμένο import.
- **Παράδειγμα και οπτικός έλεγχος:** `components/data-import/demo-data.ts`, ψεύτικα δεδομένα που αναπαράγουν το
  εγκεκριμένο mockup.
  - Τα χρησιμοποιεί η προσωρινή σελίδα ελέγχου, που σβήνεται πριν από το commit, και αντιγράφονται στο skill (Task 17).
- **Euronics:** το `components/admin/catalog/import-hub/*` είναι **λεπτοί προσαρμογείς**.
  - Συνδέουν server actions και routes με τα callbacks.
  - Χαρτογραφούν `PlanRow` / `ForeignPlanRow` → `PreviewRow` μέσω του `toPreview` του Task 10.
  - Κάθε απόφαση SoftOne μένει εδώ ή στο `lib/catalog/import-hub/`.

### Task 11: Mockup για έγκριση

**Files:** Create `docs/mockups/kentro-eisagogis/index.html`: στατικό, ψεύτικα δεδομένα, χωρίς PII.

Οθόνες:
1. ανέβασμα με αναγνώριση (3 παραλλαγές κάρτας)·
2. «Τι θέλεις να κάνεις;»·
3. αντιστοίχιση χαρακτηριστικών κελιού (πίνακας ετικετών με δείγματα, πρόταση, επιλογή ανά ομάδα)·
4. προεπισκόπηση με γράφημα-σύνοψη (οριζόντια stacked μπάρα, ένα χρώμα ανά κατάσταση, με λεζάντες κειμένου) και συρτάρι
   «πριν → μετά»·
5. εκτέλεση με πρόοδο·
6. ιστορικό με «Επαναφορά».

Και στις έξι: desktop 1440 και κινητό 375.

- [ ] **Step 1:** Φόρτωσε `ui-ux-pro-max` + `unslop` + `dataviz`. Γράψε τις 5 γραμμές κατεύθυνσης του unslop. Η κατεύθυνση
  ακολουθεί τα υπάρχοντα tokens `eu-*`.
- [ ] **Step 2:** Γράψε το mockup. Screenshot desktop και κινητό μέσα από το browser pane.
- [ ] **Step 3:** **Στάση: έγκριση του χρήστη.** Καμία εργασία της Φάσης 4 δεν ξεκινά πριν από αυτήν.

### Task 12: Σημείο εισόδου «Κέντρο εισαγωγής»

**Files:**
- Create (γενικά): `components/data-import/{ImportStatusStrip,FileDrop,DetectedFileCard,IntentPicker,EnrichSources,
  ImportWizard}.tsx`, `labels.el.ts`, `demo-data.ts`, `boundary.test.ts`.
- Create (Euronics): `app/admin/(shell)/catalog/templates/kentro/page.tsx` και ο λεπτός
  `components/admin/catalog/import-hub/ImportHub.tsx`. Ροή: ανέβασμα → `inspect` → κάρτα αναγνώρισης → επιλογή σκοπού →
  ανακατεύθυνση.
- Modify: `app/admin/(shell)/catalog/templates/page.tsx`: η πρώτη κάρτα γίνεται «Κέντρο εισαγωγής». Οι παλιές κάρτες
  «Εισαγωγή από άλλο Excel» και «Απενεργοποίηση» μένουν ως «προχωρημένα», με κείμενο που εξηγεί πότε τις χρειάζεσαι.
- **Ροή:**
  - foreign → `/import?job=…`, με το αρχείο ήδη ανεβασμένο, χωρίς δεύτερο ανέβασμα (το αρχείο κρατιέται στο `ImportJob`).
  - template → νέα προβολή προεπισκόπησης (Εργασία 13).
  - keys → `/apenergopoiisi` με το αρχείο.
  - Σκοπός «Μόνο συμπλήρωση»: περνά `noCreate: true` στο `ImportOptions` / `EngineOpts`. Οι γραμμές `create` γίνονται
    `unchanged` με σημείωση «Δεν υπάρχει στο SoftOne — δεν δημιουργείται (διάλεξες μόνο συμπλήρωση)». Test στο
    `supplier-import-core.test.ts`.
- `data-help`: `hub.upload`, `hub.detected`, `hub.intent`.

- [ ] **Step 1:** Υλοποίηση σύμφωνα με το εγκεκριμένο mockup.
- [ ] **Step 2:** Οπτικός έλεγχος με την προσωρινή σελίδα εκτός `/admin` με ψεύτικα δεδομένα (μνήμη admin-visual-check), στα
  360 / 768 / 1440. Η σελίδα σβήνεται πριν από το commit.

### Task 13: Κοινή προεπισκόπηση και εκτέλεση

**Files:**
- Create (γενικά): `components/data-import/{PreviewSummary,PreviewTable,RowDiffDrawer,WritePolicy,RunProgress}.tsx`.
  Ισχύει ο κανόνας της Φάσης 4: σελιδοποίηση 100, χωρίς νέο dependency.
- Create (Euronics): `components/admin/catalog/import-hub/TemplatePreview.tsx`. Είναι λεπτός προσαρμογέας και φτιάχνει
  τα `groups` «Πεδία eshop» / «Τιμή web» / «Χαρακτηριστικά» / «Μόνο στο eshop» (Task 4β).
- Modify: `components/admin/catalog/SupplierSheets.tsx:196-362`: η εισαγωγή template χρησιμοποιεί τα παραπάνω. Ορατή η
  πολιτική εγγραφής: «Μόνο κενά» / «Ό,τι άλλαξε», με εξήγηση.
- Modify: `components/admin/catalog/ForeignImportWizard.tsx`: το βήμα 4 χρησιμοποιεί `PreviewSummary` / `PreviewTable` /
  `RowDiffDrawer`.
- **Κείμενα:**
  - πάνω από το κουμπί, πάντα: «Τίποτα δεν έχει γραφτεί ακόμη»·
  - στο κουμπί: «Εκτέλεση: N νέα, M συμπληρώσεις»·
  - σήμανση: «Θα μπει στο eshop»·
  - αποτυχίες: «Ξανατρέξε τις αποτυχημένες (K)».
- `data-help`: `hub.summary`, `hub.rows`, `hub.diff`, `hub.policy`, `hub.run`, `hub.retry`.

- [ ] **Step 1:** Υλοποίηση. Το κουμπί ξανατρεξίματος καλεί την υπάρχουσα εκτέλεση παρτίδας μόνο με τα `rowNos` σε `error`.
- [ ] **Step 2:** Έλεγχος στο browser pane: καμία οριζόντια κύλιση, ένα κάθετο scrollbar, κινητό 360.

### Task 14: Αντιστοιχιστής χαρακτηριστικών κελιού

**Files:**
- Create (γενικό): `components/data-import/CellMapper.tsx`.
  - Οι στόχοι μπαίνουν με props, `targets: {key,label,group?}[]`.
  - Οι ειδικές επιλογές είναι `extraChoices`, π.χ. «Νέο χαρακτηριστικό» / «Αγνόηση» / «Στην περιγραφή».
  - Έχει δικό του απλό picker, χωρίς το `OptionPicker` του Euronics.
- Create (Euronics): `components/admin/catalog/import-hub/SpecCellMapper.tsx`, λεπτός προσαρμογέας. Φέρνει τα
  χαρακτηριστικά της ομάδας και καλεί `saveSpecCellMap`.
- Modify: `ForeignImportWizard.tsx`, βήμα 2: εμφανίζεται όταν υπάρχει στήλη `specCell`.
- **UI:**
  - ανά ομάδα: λίστα ετικετών με πλήθος και δείγματα·
  - η πρόταση φαίνεται με σήμανση πηγής («από μνήμη», «ίδιο όνομα», «παρόμοιο — έλεγξέ το»)·
  - επιλογή από `OptionPicker` (υπάρχον): χαρακτηριστικά ομάδας / «Νέο χαρακτηριστικό» / «Αγνόηση» / «Στην περιγραφή»·
  - μετρητής «X από Y ετικέτες αντιστοιχίστηκαν».
  - Στο «Επόμενο» καλείται `saveSpecCellMap`, που γράφει και τη μνήμη.
- `data-help`: `foreign.speccell`.

- [ ] **Step 1:** Υλοποίηση και οπτικός έλεγχος όπως στην Εργασία 12.
- [ ] **Step 2:** **Commit Φάσης 4 (με έγκριση)**, μαζί με `lib/help/**` και `generated.json`.

---

## Φάση 5 — Utilities: αναφορές, αρχείο διορθώσεων, ιστορικό και αναίρεση

### Task 15: Αναφορά προεπισκόπησης και αρχείο διορθώσεων σε Excel

**Files:**
- Create: `lib/data-import/report.ts` και `.test.ts`. Create
  `app/api/admin/catalog/import-hub/report/route.ts` (GET `?job=…&type=preview|fixes`).

**Interfaces:**
- Produces:
  ```ts
  export function reportRows(rows: PreviewRow[]): string[][]
  // header: ["Γραμμή","Είδος","Κατάσταση","MTRL","Μπαίνει στο eshop","Πεδίο","Πριν","Μετά","Πού","Σημειώσεις"] — μία γραμμή ανά FieldDiff
  export function fixRows(original: string[][], headerRow: number, rows: PreviewRow[]): string[][]
  // οι αρχικές στήλες + «Τι λείπει» + «Γιατί»· μόνο status=problem
  ```
- Ο server φτιάχνει xlsx με exceljs: πάγωμα της κεφαλίδας, αυτόματο πλάτος στηλών, χρώμα ανά κατάσταση.

- [ ] **Step 1:** Tests:
  - 2 γραμμές με 3 diffs → 1 + 3 γραμμές·
  - το `fixRows` κρατά τις αρχικές τιμές κελιών ακέραιες και μόνο τα problem.
- [ ] **Step 2:** FAIL → υλοποίηση → PASS. Route και κουμπιά «Λήψη προεπισκόπησης» / «Λήψη διορθώσεων» στο `PreviewSummary`.

### Task 16: Ιστορικό εκτελέσεων και αναίρεση

**Files:**
- Create: `lib/data-import/undo.ts` και `.test.ts`.
- Modify: `prisma/schema.prisma` + `prisma/sql/2026-12-02-import-hub.sql`:
  ```prisma
  /// Μία εγγραφή που έκανε το κέντρο εισαγωγής: για ιστορικό και αναίρεση
  model ImportWrite {
    id        String   @id @default(cuid())
    jobId     String
    mtrl      Int
    field     String   // ItemField ή "webExcluded" / "active"
    before    String?
    after     String?
    undoneAt  DateTime?
    createdAt DateTime @default(now())
    @@index([jobId])
  }
  ```
- Modify:
  - μετά από κάθε `writeItem` με `ok`/`stored`, οι `written` καταγράφονται ως `ImportWrite` (από το `changes`). Αφορά τα
    supplier-import, foreign server και deactivate.
  - Για δημιουργίες: εγγραφή `field:"created"`, που αναιρείται με απενεργοποίηση (`active=false`), όχι με διαγραφή (μνήμη
    softone-deldata-orphan-specs).
- Create: `lib/catalog/import-hub/history.ts` με
  - `recentRuns(take)`·
  - `runWrites(jobId)`·
  - `undoRun(jobId, staffId): Promise<{ restored: number; skipped: { mtrl: number; field: string; why: string }[] }>`.
- UI: `components/admin/catalog/import-hub/RunHistory.tsx` στο κέντρο, με «Επαναφορά» και διάλογο επιβεβαίωσης που λέει
  ακριβώς πόσα πεδία σε πόσα είδη.

**Interfaces:**
- Produces:
  ```ts
  export interface Written { mtrl: number; field: string; before: string | null; after: string | null }
  export function undoPlan(writes: Written[], current: Record<number, Record<string, string | null>>):
    { restore: Written[]; skipped: (Written & { why: string })[] }
  // επαναφέρει μόνο όπου current === after (με sameValue), αλλιώς skipped «άλλαξε από άλλον μετά την εισαγωγή»
  ```

- [ ] **Step 1:** Tests `undoPlan`:
  - ίδιο τρέχον → restore·
  - τρέχον διαφορετικό → skipped με το why·
  - το `created` γίνεται `active:false`.
- [ ] **Step 2:** FAIL → υλοποίηση → PASS.
- [ ] **Step 3:** Καταγραφή, `history.ts`, UI. Το `undoRun` περνά από τους ίδιους διακόπτες και το ίδιο δικαίωμα με την
  εγγραφή, και καταγράφει `audit(…, "catalog.import.undo", …)`.
- [ ] **Step 4:** Βοήθεια (`hub.history`, `hub.undo`), `npm run help:gen`, `npm test`, `npx tsc --noEmit`.
  **Commit Φάσης 5 (με έγκριση).**

---

## Φάση 6 — Skill για όλα τα projects

### Task 17: `~/.claude/skills/data-import/`

**Files:**
- Create: `~/.claude/skills/data-import/SKILL.md`, με:
  - τις αρχές της σχεδίασης·
  - τη ροή ανέβασμα → αναγνώριση → αντιστοίχιση → προεπισκόπηση → εκτέλεση → ιστορικό/αναίρεση·
  - πώς γράφεις προσαρμογέα (resolve, write, memory)·
  - το UI checklist (κείμενα σιγουριάς, γράφημα-σύνοψη, ποτέ αποτυχία σε υπάρχον).
- Create: `~/.claude/skills/data-import/assets/data-import/`: αντίγραφο των `lib/data-import/*.ts` και `*.test.ts`, χωρίς
  imports `@/`.
- Create: `~/.claude/skills/data-import/assets/ui/`: αντίγραφο του `components/data-import/*`. Περιλαμβάνει το
  `demo-data.ts` και το `boundary.test.ts`. Το README γράφει:
  - τα απαιτούμενα shadcn components (button, checkbox, sheet, dialog, badge, input, separator) και το `lucide-react`·
  - τις μεταβλητές `--di-*` και τα `--fs-*`·
  - ένα ελάχιστο παράδειγμα σελίδας Next.js (server component που φέρνει δεδομένα + client `ImportWizard` με callbacks
    σε server actions).
- Create: `~/.claude/skills/data-import/reference/euronics.md`: δείκτες στα αρχεία του Euronics ως υλοποίηση αναφοράς.
  Ο φάκελος `components/admin/catalog/import-hub/` είναι το παράδειγμα λεπτού προσαρμογέα.
- Modify: `~/.claude/CLAUDE.md`: νέα ενότητα «Εισαγωγή δεδομένων (όλα τα projects)» με 5 γραμμές και δείκτη στο skill, όπως
  οι ενότητες VIES / ΕΛΤΑ.

- [ ] **Step 1:** Φόρτωσε `skill-creator`. Γράψε το `SKILL.md` με περιγραφή που ενεργοποιείται σε «εισαγωγή excel», «csv»,
  «mapping στηλών», «upsert», «μαζική ενημέρωση».
- [ ] **Step 2:** Αντιγραφή του πυρήνα. Στον φάκελο του skill, `npx tsx --test assets/data-import/*.test.ts` → PASS.
- [ ] **Step 3:** Τελικός έλεγχος (`superpowers:verification-before-completion`) και ανασκόπηση όλου του κλάδου
  (`superpowers:requesting-code-review`).

---

## Σειρά και εξαρτήσεις

- Φ1 → Φ2 → Φ2β (Task 18–21) → Φ3: η λογική, χωρίς αλλαγή UI. Η Φ1 μόνη της διορθώνει το περιστατικό της 2/12 και μπορεί να βγει πρώτη.
- Η Φ4 περιμένει την έγκριση του mockup (Εργασία 11). Το mockup μπορεί να ετοιμαστεί παράλληλα με τη Φ1.
- Η Φ5 χρειάζεται τη Φ3 (`PreviewRow`). Η Φ6 γίνεται στο τέλος.
