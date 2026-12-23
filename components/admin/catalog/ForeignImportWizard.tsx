"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowLeft, ArrowRight, BookmarkCheck, Check, ChevronDown, CircleAlert, Clock, Link2, EyeOff, Columns3, ListChecks, FileSpreadsheet, FolderTree, HelpCircle, History, Images, Info, Layers, Loader2, PackagePlus, Sparkles, PowerOff, RefreshCw, Upload } from "lucide-react";
import { suggestTarget, unknownHeader, configForHeaders, toRows, composeValue, mergeMedia, COMPOSITE_UNITS, type ComposeField, type ForeignRow, type MappingConfig, type SpecCellMap, type SpecValueMap, type Target } from "@/lib/catalog/foreign-import/core";
import { ComposeBuilder, LivePreview, destLabel, type LiveInfo } from "@/components/admin/catalog/ForeignColumns";
import { proposeNameCompose } from "@/lib/catalog/foreign-import/compose-suggest";
import { encodeTarget, decodeTarget, smartColumns, samplesOf, type ColWhy, valuesAfter, countsAfter, autoMatch, codeQuestion, answerCodes, categoryMapFor, PREVIEW_ROWS, type InspectSheet, type SavedMappingRef, type RecentJob } from "@/lib/catalog/foreign-import/ui-core";
import { detectComposite, suggestDecode, type CompositeDecode } from "@/lib/data-import/composite";
import { brokenBarcode } from "@/lib/data-import/health";
import { statusValues, isPageUrl } from "@/lib/data-import/columns";
import { withPagePhotos, pageHints, pageIds, dropShared, NOT_ABOUT, type PageHit } from "@/lib/catalog/foreign-import/page-photos-core";
import { OneOfQuestion, ValueMapQuestion, OrderQuestion, Notice } from "@/components/data-import/ColumnQuestions";
import { CompositeDecoder } from "@/components/data-import/CompositeDecoder";
import { HierarchyHint, ContentHint } from "@/components/data-import/ColumnHints";
import type { Choice } from "@/components/data-import/ChoiceSelect";
import { LABELS_EL, fmt } from "@/components/data-import/labels.el";
import { PathCategories } from "@/components/admin/catalog/import-hub/PathCategories";
import type { SpecAiPick } from "@/lib/catalog/import-hub/spec-ai-core";
import { SpecCellMapper, labelsToDecode, icecatMapFor, type Touched, type FoundState, unitsFor, decodePreview, decoderSamples, AXES } from "@/components/admin/catalog/import-hub/SpecCellMapper";
import type { SourcePicks } from "@/lib/data-import/target-view";
import type { CellGroup } from "@/components/data-import/TargetGroup";
import type { ForeignPlanRow, RowStatus } from "@/lib/catalog/foreign-import/plan-core";
import { PriceOptions, type PriceOpts } from "@/components/admin/catalog/PriceOptions";
import { BlockConversion } from "@/components/admin/catalog/BlockConversion";
import { BLOCK_SHEET, type BlockSummary } from "@/lib/data-import/block-layout";
import { lookupMapping, liveCardInfo, pagePhotosInfo, categorySpecsInfo, runForeignBatch, replanJob, saveDraftMapping, saveSpecCellMap, saveSpecValueMap, rememberPathCats, rememberImportDecisions, rememberLabelChoices, finishData, deactivateMissingProducts, suggestJobCategories, applyJobCategories, applyJobWebFlags, fixJobRows, type FinishData, type JobCategoryAi, type ReplanResult } from "@/app/admin/(shell)/catalog/templates/import/actions";
import { ImportStops, RowFix } from "@/components/admin/catalog/ImportFixes";
import type { WebExcludedChoice, WebExcludedOpts } from "@/lib/catalog/foreign-import/plan-core";
import { retryKeys, seenSig, summarize, type PreviewRow, type RunOutcome } from "@/lib/data-import/diff";
import { WEB_FLAG_OFF } from "@/lib/softone/web-price-core";
import { PreviewSummary, type PreviewFilter } from "@/components/data-import/PreviewSummary";
import { PreviewTable } from "@/components/data-import/PreviewTable";
import { RowDiffDrawer } from "@/components/data-import/RowDiffDrawer";
import { RunProgress, type RunIssue } from "@/components/data-import/RunProgress";
import { OptionPicker, type PickOpt } from "@/components/admin/catalog/OptionPicker";
import { PendingItems } from "@/components/admin/catalog/PendingItems";
import { CategorySpecsTab, suggestCatSpecs, type AiState, type CatMode, type Col } from "@/components/admin/catalog/ForeignCategories";
import type { CategorySpecs, PathCategory } from "@/lib/catalog/foreign-import/server";
import { CategoryProposals } from "@/components/admin/catalog/CategoryProposals";
import type { Settings } from "@/lib/cms/settings";
import { CardPeek } from "@/components/admin/catalog/CardPeek";
import { handOff, type HubHandoff } from "@/lib/catalog/import-hub/hub-file";
import { hubTarget } from "@/lib/catalog/import-hub/hub-core";
import { HubFileLoader } from "@/components/admin/catalog/import-hub/HubFileLoader";
import { useImportDraft, fetchDraft, fetchDraftState } from "@/components/admin/catalog/import-hub/useImportDraft";
import { DraftBar } from "@/components/admin/catalog/import-hub/DraftBar";
import type { Decision } from "@/lib/catalog/import-hub/decision-memory-core";
import { draftProgress, resumeStep, toArr, toSet, recToArr, recToSet, type DraftState } from "@/lib/catalog/import-hub/draft-core";

type Brand = { id: string; name: string; s1: boolean };
type Category = { id: string; name: string; path: string; /** έχει ομάδα χαρακτηριστικών του SoftOne: μόνο εκεί μπαίνει νέο είδος */ group?: boolean };
/** reopened = όνομα αρχείου όταν η προεπισκόπηση άνοιξε από τις «Πρόσφατες εισαγωγές» (χωρίς αρχείο στον browser) */
type Plan = { jobId: string; rows: ForeignPlanRow[]; preview: PreviewRow[]; writeOn: boolean; reopened?: string; /** «Μόνο συμπλήρωση» (από το Κέντρο ή από την αποθηκευμένη εισαγωγή) */ noCreate?: boolean; /** δεύτερο αρχείο φωτογραφιών: πόσες γραμμές του βρήκαν προϊόν */ mediaMatch?: { matched: number; total: number; file: string }; /** αποθηκευμένη «Εξαίρεση Web»: αρχείο + παρακάμψεις ανά γραμμή */ webExcluded?: WebExcludedOpts; /** γραμμές που ο χρήστης άφησε έξω από την προεπισκόπηση */ ignored?: number };
type Step = 1 | 2 | 3 | 4 | 5;

const btn = "inline-flex items-center justify-center gap-1.5 rounded-full px-4 min-h-11 md:min-h-9 font-bold text-[length:var(--fs-14)] transition-colors disabled:opacity-50 disabled:cursor-not-allowed";
const primary = `${btn} bg-eu-navy text-white hover:bg-eu-blue`;
const secondary = `${btn} border-2 border-eu-navy text-eu-navy hover:bg-eu-chip`;
const input = "w-full min-w-0 rounded-lg border border-eu-line bg-white px-3 min-h-11 md:min-h-9 text-[length:var(--fs-14)] focus-visible:outline-2 focus-visible:outline-eu-blue";
const chip = "rounded-full px-2 py-0.5 font-bold text-[length:var(--fs-12)] tabular-nums";
const card = "rounded-xl border border-eu-line bg-white p-3 md:p-4 grid gap-3 min-w-0";
const BATCH = 50;
const PAGE_HELP = "Σελίδες προϊόντων, όχι φωτογραφίες: ανοίγουμε κάθε σελίδα και παίρνουμε τις φωτογραφίες της.";
const colName = (i: number) => { let s = "", n = i + 1; while (n > 0) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); } return s; };

/** Οι στόχοι μιας στήλης, με μία γραμμή εξήγησης ο καθένας (φαίνεται κάτω από την επιλογή). */
const TARGETS: { group: string; items: { value: string; label: string; help: string }[] }[] = [
  { group: "Πεδία είδους", items: [
    { value: "field:code", label: "Κωδικός είδους", help: "Ο δικός μας κωδικός στο SoftOne — βρίσκει το είδος. Στα νέα είδη γίνεται ο κωδικός τους." },
    { value: "field:mtrl", label: "MTRL (αριθμός SoftOne)", help: "Μόνο σε αρχεία που βγήκαν από εμάς — βρίσκει το είδος με σιγουριά." },
    { value: "field:name", label: "Όνομα", help: "Μπαίνει μόνο αν το είδος δεν έχει όνομα· στα νέα είναι το όνομά τους. Γεμίζει και την «Περιγραφή για Web» (τίτλος στο site), όταν το αρχείο δεν έχει δική της στήλη." },
    { value: "field:webName", label: "Περιγραφή για Web (τίτλος στο site)", help: "Το πεδίο «Περιγραφή για Web» του SoftOne (καρτέλα Site Info, έως 64 χαρακτήρες) — αυτό βλέπει ο πελάτης ως τίτλο. Χωρίς στήλη, παίρνει το «Όνομα»." },
    { value: "field:barcode", label: "EAN / barcode", help: "Βρίσκει το είδος από το barcode· γράφεται μόνο αν λείπει." },
    { value: "field:factoryCode", label: "Κωδικός κατασκευαστή", help: "Μοντέλο / part number — μαζί με τη μάρκα βρίσκει το είδος." },
    { value: "field:shortDesc", label: "Σύντομη περιγραφή", help: "Μία–δύο προτάσεις για τη λίστα προϊόντων· μόνο αν λείπει." },
    { value: "field:descText", label: "Αναλυτική περιγραφή", help: "Κείμενο της σελίδας προϊόντος — μπαίνει μόνο αν το είδος δεν έχει ήδη κείμενο." },
    { value: "field:guaranteeMonths", label: "Εγγύηση (μήνες)", help: "Ακέραιος αριθμός μηνών· μόνο αν λείπει." },
    { value: "field:extWarranty", label: "Επέκταση εγγύησης (Ναι / Όχι)", help: "«Ναι» / «Όχι» (ή YES/NO, 1/0, ✓): ανάβει την «Επέκταση εγγύησης» του SoftOne (Site Info). Ό,τι δεν λέει ρητά ναι ή όχι αγνοείται." },
    { value: "field:availText", label: "Κείμενο διαθεσιμότητας", help: "Το «Κείμενο διαθεσιμότητας» του SoftOne (Site Info) — ελεύθερο κείμενο π.χ. «Παράδοση σε 3-5 ημέρες». Όχι κατάσταση αποθέματος." },
    { value: "field:widthCm", label: "Πλάτος (εκ.)", help: "Διάσταση σε εκατοστά· μόνο αν λείπει." },
    { value: "field:heightCm", label: "Ύψος (εκ.)", help: "Διάσταση σε εκατοστά· μόνο αν λείπει." },
    { value: "field:lengthCm", label: "Βάθος (εκ.)", help: "Διάσταση σε εκατοστά· μόνο αν λείπει." },
    { value: "field:weightKg", label: "Βάρος (kg)", help: "Καθαρό βάρος σε κιλά· μόνο αν λείπει." },
  ] },
  { group: "Χαρακτηριστικά & πολυμέσα", items: [
    { value: "spec", label: "Χαρακτηριστικό", help: "Γίνεται χαρακτηριστικό με την ετικέτα που γράφεις — μόνο αν υπάρχει στην ομάδα του είδους και δεν έχει ήδη τιμή." },
    { value: "siteSpec", label: "Χαρακτηριστικό μόνο στο site", help: LABELS_EL.cells.siteLine },
    { value: "specCell", label: "Χαρακτηριστικά σε ένα κελί", help: "Κελί με πολλά «Ετικέτα: τιμή» μαζί. Κάθε ετικέτα αντιστοιχίζεται σε χαρακτηριστικό της ομάδας, στην καρτέλα «Κατηγορίες και χαρακτηριστικά»." },
    { value: "composite", label: "Σύνθετο κελί (πολλές τιμές)", help: "Π.χ. «10.6 x 9.4 x 15.8»: λες πιο κάτω τι είναι κάθε τιμή και σε ποια μονάδα. Χωρίς αυτό δεν γράφεται τίποτα." },
    { value: "media:image", label: "Φωτογραφίες (διευθύνσεις)", help: "URL φωτογραφιών: κατεβαίνουν και προστίθενται στο προϊόν (δεν αντικαθιστούν τις υπάρχουσες)." },
    { value: "media:banner", label: "Banners (διευθύνσεις)", help: "URL banners: προστίθενται στο προϊόν." },
    { value: "media:video", label: "Βίντεο (διευθύνσεις)", help: "URL βίντεο: προστίθενται στο προϊόν." },
  ] },
  { group: "Ταξινόμηση", items: [
    { value: "brand", label: "Μάρκα", help: "Κάθε τιμή της στήλης αντιστοιχίζεται σε δική μας μάρκα στο βήμα 3." },
    { value: "category", label: "Κατηγορία", help: "Κάθε τιμή αντιστοιχίζεται σε κατηγορία μας μία φορά, στην καρτέλα «Κατηγορίες και χαρακτηριστικά» — δίνει ομάδα χαρακτηριστικών στα νέα και κανόνα τιμής." },
    { value: "pathPart", label: "Μέρος διαδρομής κατηγορίας", help: "Πολλές στήλες μαζί (π.χ. Group › Category › SubCategory) γίνονται μία διαδρομή. Η σειρά τους ορίζεται πιο πάνω." },
    { value: "availability", label: "Διαθεσιμότητα προμηθευτή", help: "«Διαθέσιμο», «Κατόπιν παραγγελίας», 1 / 0 ή ποσότητα: δίνει τη διαθεσιμότητα του είδους από τον προμηθευτή (0 = χωρίς απόθεμα)." },
    { value: "supplierStatus", label: "Κατάσταση προμηθευτή", help: "Active / Obsolete κ.λπ.: τα καταργημένα δεν δημιουργούνται, τα υπάρχοντα προτείνονται για απενεργοποίηση στο τέλος." },
  ] },
  { group: "Τιμές", items: [
    { value: "cost", label: "Κόστος (χωρίς ΦΠΑ)", help: "Με τον κανόνα τιμολόγησης βγάζει την τιμή web. Γράφεται όπου το είδος δεν έχει τιμή, και διορθώνεται όπου η νέα είναι μεγαλύτερη από αυτήν που έχει." },
    { value: "webPrice", label: "Τιμή web (τελική, με ΦΠΑ)", help: "Η τιμή που θα δείχνει το site, αυτούσια από το αρχείο — χωρίς κανόνα τιμολόγησης και χωρίς πλαφόν. Γράφεται στο SoftOne (Αρχική σελίδα Site Info)." },
    { value: "initialPrice", label: "Αρχική τιμή web (διαγραμμένη)", help: "Η παλιά τιμή που φαίνεται διαγραμμένη δίπλα στην τιμή web. Γράφεται μόνο όπου λείπει, εκτός αν διαλέξεις «Αντικατάσταση» στις τιμές." },
    { value: "rrp", label: "Προτεινόμενη λιανική", help: "Πλαφόν: η τιμή από τον κανόνα δεν την ξεπερνά." },
  ] },
  { group: "Άλλο", items: [{ value: "ignore", label: "Αγνόηση", help: "Η στήλη δεν χρησιμοποιείται." }] },
];
const TARGET_OF = new Map(TARGETS.flatMap((g) => g.items).map((t) => [t.value, t]));
const KEY_TARGETS = new Set(["field:code", "field:mtrl", "field:barcode", "field:factoryCode"]);
const QL = LABELS_EL.questions;
/** Στόχοι για κάθε τιμή σύνθετου κελιού: τα πεδία με μονάδα (ό,τι δέχεται το parseDecode)· + χαρακτηριστικά των κατηγοριών + αγνόηση. */
const COMPOSITE_TARGETS: Choice[] = Object.keys(COMPOSITE_UNITS).map((k) => ({ key: k, label: TARGET_OF.get(k)?.label ?? k, group: "Πεδία είδους" }));
/** Οι τιμές μιας στήλης για αναγνώριση: όλες οι διαφορετικές του φύλλου, αλλιώς (πάνω από 300) οι πρώτες γραμμές. */
/** Πρόχειρη αποκωδικοποίηση σύνθετης στήλης (θέλει επιβεβαίωση)· null = η στήλη δεν έχει σταθερό διαχωριστικό. */
const draftDecode = (sh: InspectSheet, i: number, hr: number): CompositeDecode | null => { const g = detectComposite(samplesOf(sh, i, hr)); return g ? suggestDecode(g, sh.preview[hr]?.[i] ?? "", AXES) : null; };
const drop = (s: Set<number>, i: number) => { if (!s.has(i)) return s; const x = new Set(s); x.delete(i); return x; };

const STATUS: Record<RowStatus, { label: string; cls: string }> = {
  update: { label: "Ενημέρωση", cls: "bg-eu-chip text-eu-navy" },
  unchanged: { label: "Χωρίς αλλαγή", cls: "bg-eu-surface text-eu-ink-3" },
  new: { label: "Νέο είδος", cls: "bg-eu-green/12 text-eu-ink" },
  waiting: { label: "Σε αναμονή", cls: "bg-eu-yellow/30 text-eu-ink" },
  problem: { label: "Πρόβλημα", cls: "bg-eu-red/10 text-eu-red" },
};
const STATUS_ORDER: RowStatus[] = ["update", "new", "waiting", "unchanged", "problem"];
// Τι σημαίνει μια γραμμή που εκτελέστηκε χωρίς σφάλμα, ανά κατάσταση (ίδια λογική με το applyForeign)
const DONE_TEXT: Record<RowStatus, string> = {
  update: "Έγινε.", new: "Έτοιμο για δημιουργία — συνέχισε στο βήμα 5.", waiting: "Σε αναμονή (οι φωτογραφίες πέρασαν): όταν ανοίξουν οι αλλαγές προς το SoftOne, πάτα «Νέα προεπισκόπηση» σε αυτή την εισαγωγή από τις «Πρόσφατες εισαγωγές» και εκτέλεσε ξανά.",
  unchanged: "Τίποτα να γίνει.", problem: "",
};
const JOB_STATUS: Record<string, string> = { draft: "Προεπισκόπηση", partial: "Μερικώς", applied: "Εκτελέστηκε" };
const when = new Intl.DateTimeFormat("el-GR", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Athens" }); // ίδια ώρα σε server και browser (hydration)

/** Οδηγός εισαγωγής από ξένο Excel: 1 αρχείο · 2 στήλες (με ερωτήσεις για ό,τι δεν αναγνωρίστηκε) · 3 τιμή & τιμές μάρκας/κατηγορίας · 4 προεπισκόπηση & εκτέλεση · 5 δημιουργία νέων ειδών & όσα λείπουν από το αρχείο. */
export function ForeignImportWizard({ brands, categories, writeOn, canSync, flagOn = false, aiOn = true, recent, settings, hub, draftId, jobId }: { brands: Brand[]; categories: Category[]; writeOn: boolean; canSync: boolean; /** S1_WEB_FLAG_WRITE: γράφεται η «Εξαίρεση Web» */ flagOn?: boolean; /** το AI είναι ρυθμισμένο (Ρυθμίσεις → AI): αλλιώς τα κουμπιά του δεν προσφέρονται */ aiOn?: boolean; recent: RecentJob[]; settings: Settings; /** ανοίχτηκε από το Κέντρο εισαγωγής: το αρχείο είναι ήδη ανεβασμένο */ hub?: HubHandoff | null; /** «Συνέχεια» δουλειάς σε εξέλιξη (?draft=…) */ draftId?: string | null; /** αποθηκευμένη εισαγωγή που ανοίγει κατευθείαν στην προεπισκόπηση (?job=…) */ jobId?: string | null }) {
  const router = useRouter();
  const [step, setStep] = useState<Step>(1);
  const [file, setFile] = useState<File | null>(null);
  /** προαιρετικό δεύτερο αρχείο μόνο με φωτογραφίες / βίντεο — δένει με τις γραμμές στην προεπισκόπηση */
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  /** οι γραμμές του αρχείου φωτογραφιών (κλειδιά + URL), για τη ζωντανή κάρτα πριν από την προεπισκόπηση */
  const [mediaExtra, setMediaExtra] = useState<{ rows: ForeignRow[] } | { error: string } | "loading" | null>(null);
  const mediaSeq = useRef(0);
  const pickMedia = (f: File | null) => {
    setMediaFile(f); touch();
    const seq = ++mediaSeq.current;
    if (!f) { setMediaExtra(null); return; }
    setMediaExtra("loading");
    const body = new FormData(); body.set("file", f);
    fetch("/api/admin/catalog/foreign-import/media", { method: "POST", body })
      .then(async (r) => { const j = await r.json().catch(() => ({ error: "Το αρχείο φωτογραφιών δεν διαβάστηκε." })); return r.ok ? { rows: j.rows as ForeignRow[] } : { error: String(j.error ?? "Το αρχείο φωτογραφιών δεν διαβάστηκε.") }; })
      .catch(() => ({ error: "Το αρχείο φωτογραφιών δεν διαβάστηκε." }))
      .then((x) => { if (seq === mediaSeq.current) setMediaExtra(x); });
  };
  const [sheets, setSheets] = useState<InspectSheet[] | null>(null);
  const [sheetIdx, setSheetIdx] = useState(0);
  /** κατάλογος «σε μπλοκ» που ο server μετέτρεψε σε πίνακα (επιπλέον βήμα «Μετατροπή καταλόγου») */
  const [blocks, setBlocks] = useState<BlockSummary | null>(null);
  /** στο βήμα 1: true = η οθόνη «Μετατροπή» (μόνο σε κατάλογο σε μπλοκ), false = το ανέβασμα */
  const [conv, setConv] = useState(false);
  const [headerRow, setHeaderRow] = useState(0);
  const [saved, setSaved] = useState<SavedMappingRef | null>(null);
  const [usedMapping, setUsedMapping] = useState<SavedMappingRef | null>(null);
  const [cols, setCols] = useState<Record<number, string>>({});
  const [labels, setLabels] = useState<Record<number, string>>({});
  /** στήλες με δεδομένα που ο τίτλος τους δεν αναγνωρίστηκε: ο χρήστης πρέπει να πει τι είναι πριν προχωρήσει */
  const [unsureRaw, setUnsure] = useState<Set<number>>(new Set());
  const [sheetBrandId, setSheetBrandId] = useState<string | null>(null);
  const [sheetCategoryId, setSheetCategoryId] = useState<string | null>(null);
  const [saveAs, setSaveAs] = useState("");
  /** σύνθετα πεδία (π.χ. όνομα = Περιγραφή + Μάρκα + Μοντέλο) */
  const [compose, setCompose] = useState<ComposeField[]>([]);
  /** ποια γραμμή δείχνει η ζωντανή κάρτα του eshop */
  const [liveIdx, setLiveIdx] = useState(0);
  // σελίδες προϊόντων που έδωσε ο προμηθευτής αντί για φωτογραφίες → τι βρέθηκε στην καθεμία (για τη ζωντανή κάρτα)
  const [pageHits, setPageHits] = useState<Record<string, PageHit>>({});
  const pageAsked = useRef(new Set<string>());
  /** απάντηση του server για την κάρτα, με το κλειδί της γραμμής/επιλογών που τη ζήτησαν */
  const [liveRes, setLiveRes] = useState<{ key: string; info: Exclude<LiveInfo, "loading" | null> } | null>(null);
  /** καρτέλα του βήματος 2: στήλες ή κατηγορίες και χαρακτηριστικά */
  const [catTab, setCatTab] = useState<"cols" | "cats">("cols");
  const [catMode, setCatMode] = useState<CatMode>("ai");
  /** κατηγορία ανά γραμμή (από τις προτάσεις AI, με τις διορθώσεις του χρήστη) */
  const [rowCats, setRowCats] = useState<Record<number, string>>({});
  /** κατηγορία → στήλη → χαρακτηριστικό της ομάδας της */
  const [catSpecs, setCatSpecs] = useState<Record<string, Record<number, string>>>({});
  const [specInfo, setSpecInfo] = useState<CategorySpecs>({});
  const [ai, setAi] = useState<AiState>(null);
  const aiSeq = useRef(0);
  const [brandMap, setBrandMap] = useState<Record<string, string | null>>({});
  const [categoryMap, setCategoryMap] = useState<Record<string, string | null>>({});
  /** σύνθετες στήλες: αποκωδικοποίηση ανά στήλη και ποιες επιβεβαίωσε ο χρήστης (μόνο αυτές γράφουν) */
  const [decodes, setDecodes] = useState<Record<number, CompositeDecode>>({});
  const [decoded, setDecoded] = useState<Set<number>>(new Set());
  /** στήλες της διαδρομής κατηγορίας, από τη γενική προς την ειδική */
  const [pathOrder, setPathOrder] = useState<number[]>([]);
  const [statusMap, setStatusMap] = useState<Record<string, "active" | "obsolete" | null>>({});
  const [specCellMap, setSpecCellMap] = useState<SpecCellMap>({});
  /** γιατί προτάθηκε ο στόχος μιας στήλης (ιεραρχία / περιεχόμενο)· σβήνει με κάθε ρητή επιλογή */
  const [colWhy, setColWhy] = useState<Record<number, ColWhy>>({});
  /** ετικέτες κελιού με σύνθετη τιμή: αποκωδικοποίηση που επιβεβαίωσε ο χρήστης · οι ομάδες ετικετών που φορτώθηκαν */
  const [specCellDecode, setSpecCellDecode] = useState<Record<string, CompositeDecode>>({});
  const [cellGroups, setCellGroups] = useState<CellGroup[]>([]);
  /** ετικέτες κελιού που ο χρήστης άγγιξε ρητά: εδώ (όχι στην οθόνη του βήματος 2) για να αντέχουν το πήγαινε-έλα 2 → 3 → 2 */
  const cellTouched = useRef<Touched>({});
  /** «Ψάξε τώρα» (Icecat / EPREL) στο βήμα και οι ρητές επιλογές πηγής: αντέχουν βήμα 3 → 2, μηδενίζονται με νέο αρχείο */
  const [enrichFound, setEnrichFound] = useState<FoundState>(null);
  const [sourcePicks, setSourcePicks] = useState<Record<string, SourcePicks>>({});
  const [cellDismissed, setCellDismissed] = useState<Record<string, Set<string>>>({});
  const [aiPicks, setAiPicks] = useState<Record<string, SpecAiPick[]>>({});
  /** «Σε υπάρχουσα…» για νέες τιμές του κελιού: ομάδα → χαρακτηριστικό → valueNorm → δική μας τιμή */
  const [specValueMap, setSpecValueMap] = useState<SpecValueMap>({});
  /** τιμές κατηγορίας του βήματος 3 που ο χρήστης διάλεξε ρητά — μόνο αυτές γίνονται μνήμη */
  const [valTouched, setValTouched] = useState<Set<string>>(new Set());
  /** διαδρομές του προμηθευτή με τις προτάσεις τους (όλο το φύλλο)· οι επιλογές γράφονται στο categoryMap, μία ανά γραφή */
  const [paths, setPaths] = useState<PathCategory[] | null>(null);
  /** τιμές κατηγορίας / διαδρομές που ο χρήστης εξαίρεσε («Εξαίρεση»): τα είδη τους δεν εισάγονται· μένουν στην αποθηκευμένη αντιστοίχιση */
  const [excludedRaws, setExcludedRaws] = useState<Set<string>>(new Set());
  /** διαδρομές που ο χρήστης διάλεξε ή επιβεβαίωσε ρητά — μόνο αυτές γίνονται μνήμη */
  const [pathTouched, setPathTouched] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<"inspect" | "plan" | `replan:${string}` | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [webExcl, setWebExcl] = useState<"keep" | "hide" | "show">("keep");
  const [priceOpts, setPriceOpts] = useState<PriceOpts>({ priceMode: "cost", vatIncluded: false, markupPercent: null });
  const lookupSeq = useRef(0);
  /** «Μόνο συμπλήρωση» / Icecat-EPREL: από το URL του Κέντρου ή από τη δουλειά που συνεχίζεται */
  const [draftHub, setDraftHub] = useState<{ noCreate: boolean; enrich?: string } | null>(null);
  const hubOpts = hub ? { noCreate: hub.noCreate, ...(hub.enrich ? { enrich: hub.enrich } : {}) } : draftHub;

  const sheet = sheets?.[sheetIdx] ?? null;
  const headers = useMemo(() => sheet?.preview[headerRow] ?? [], [sheet, headerRow]);
  const brandOpts: PickOpt[] = useMemo(() => brands.map((b) => ({ id: b.id, name: b.name, hint: b.s1 ? undefined : "χωρίς σύνδεση με SoftOne" })), [brands]);
  const catOpts: PickOpt[] = useMemo(() => categories.map((c) => ({ id: c.id, name: c.path })), [categories]);
  const catChoices: Choice[] = useMemo(() => categories.map((c) => ({ key: c.id, label: c.path })), [categories]);
  // για νέο είδος: μόνο οι κατηγορίες με ομάδα χαρακτηριστικών (εκεί μπορεί να μπει) — το δέντρο της προεπισκόπησης
  const newCatChoices: Choice[] = useMemo(() => categories.filter((c) => c.group !== false).map((c) => ({ key: c.id, label: c.path })), [categories]);

  /** Κάθε αλλαγή σε βήματα 1–3 ακυρώνει την προεπισκόπηση (θέλει νέο έλεγχο). */
  const touch = () => { if (plan) setPlan(null); };

  /** Στόχοι στηλών: από αποθηκευμένη αντιστοίχιση ή πρόταση ανά επικεφαλίδα. */
  const initColumns = (sh: InspectSheet, hr: number, m: SavedMappingRef | null) => {
    const hs = sh.preview[hr] ?? [];
    const cfg = m ? configForHeaders(m.config, hs) : null;
    const next: Record<number, string> = {}, lbl: Record<number, string> = {}, ask = new Set<number>(), dec: Record<number, CompositeDecode> = {}, ok = new Set<number>(), base: Target[] = [];
    for (let i = 0; i < sh.cols.length; i++) {
      const t: Target = cfg ? cfg.columns[i] ?? { kind: "ignore" } : suggestTarget(hs[i] ?? "", samplesOf(sh, i, hr).slice(0, 300));
      base[i] = t;
      next[i] = encodeTarget(t);
      lbl[i] = t.kind === "spec" ? t.label : (hs[i] ?? "").trim();
      if (t.kind === "composite") { const d = t.decode ?? draftDecode(sh, i, hr); if (d) dec[i] = d; if (t.decode) ok.add(i); }
      // Χωρίς αποθηκευμένη αντιστοίχιση: άγνωστος τίτλος + στήλη με δεδομένα = ερώτηση (όχι σιωπηλή αγνόηση)
      if (!cfg && t.kind === "ignore" && unknownHeader(hs[i] ?? "") && valuesAfter(sh.cols[i], hr)?.length !== 0) ask.add(i);
    }
    for (const i of cfg?.pathColumns ?? []) next[i] = "pathPart";
    // χωρίς αποθηκευμένη αντιστοίχιση: ιεραρχία στηλών και περιεχόμενο πάνω από τις αδύναμες προτάσεις της επικεφαλίδας
    const sm = cfg ? null : smartColumns(sh, hs, base, brands.map((b) => b.name));
    for (const [k, t] of Object.entries(sm?.targets ?? {})) {
      const i = Number(k), w = sm!.why[i];
      next[i] = t === "pathPart" ? "pathPart" : encodeTarget(t);
      // μόνο βέβαιο εύρημα (ιεραρχία, βέβαιο περιεχόμενο) κλείνει την ερώτηση· η «Πρόταση» μένει «Τι είναι;» με τον λόγο της
      if (w?.kind === "hier" || (w?.kind === "content" && w.finding.sure)) ask.delete(i);
    }
    setColWhy(sm?.why ?? {});
    setDecodes(dec); setDecoded(ok); setPathOrder(cfg?.pathColumns ?? sm?.pathOrder ?? []); setStatusMap(cfg?.statusMap ?? {}); setSpecCellMap(cfg?.specCellMap ?? {}); setSpecCellDecode(cfg?.specCellDecode ?? {}); setSpecValueMap({}); setCellGroups([]); cellTouched.current = {}; setEnrichFound(null); setSourcePicks({}); setCellDismissed({}); setAiPicks({}); setPaths(null); setExcludedRaws(new Set(cfg?.excludeCats ?? [])); setPathTouched(new Set()); setValTouched(new Set());
    setCols(next); setLabels(lbl); setUnsure(ask); setCompose(cfg?.compose ?? []); setLiveIdx(0);
    setCatSpecs(cfg?.catSpecs ?? {}); setRowCats({}); setAi(null); aiSeq.current++; setCatMode(cfg?.sheetCategoryId ? "one" : "ai");
    if (m?.config.price) setPriceOpts(m.config.price);
    setBrandMap(cfg?.brandMap ?? {}); setCategoryMap(cfg?.categoryMap ?? {});
    setSheetBrandId(cfg?.sheetBrandId ?? null); setSheetCategoryId(cfg?.sheetCategoryId ?? null);
    setUsedMapping(m);
    touch();
  };
  /** Νέο φύλλο / νέα γραμμή επικεφαλίδας: προτάσεις από την αρχή και αναζήτηση αποθηκευμένης αντιστοίχισης. */
  const choose = (sh: InspectSheet, idx: number, hr: number, known?: SavedMappingRef | null) => {
    setSheetIdx(idx); setHeaderRow(hr); setSaved(known ?? null); initColumns(sh, hr, null);
    if (known !== undefined) return;
    const seq = ++lookupSeq.current;
    lookupMapping(sh.preview[hr] ?? []).then((m) => { if (seq === lookupSeq.current) setSaved(m); }).catch(() => {});
  };

  const inspect = async (f: File, restore?: { id: string; state: DraftState; step: number }) => {
    if (restore) draft.adopt(restore.id); else void draft.checkFile(f);
    setFile(f); cellTouched.current = {}; setEnrichFound(null); setSourcePicks({}); setCellDismissed({}); setAiPicks({}); setMediaFile(null); setMediaExtra(null); mediaSeq.current++; setSheets(null); setBlocks(null); setConv(false); setPlan(null); setErr(null); setBusy("inspect"); setStep(1); setSaveAs("");
    try {
      const body = new FormData(); body.set("file", f);
      const r = await fetch("/api/admin/catalog/foreign-import/inspect", { method: "POST", body });
      const j = await r.json().catch(() => ({ error: "Ο έλεγχος του αρχείου απέτυχε." }));
      if (!r.ok) throw new Error(j.error ?? "Ο έλεγχος του αρχείου απέτυχε.");
      // δικό μας αρχείο φωτογραφιών: εδώ δεν υπάρχει τίποτα να αντιστοιχιστεί — συνεχίζει μόνο του στον οδηγό πολυμέσων, χωρίς νέο ανέβασμα
      if (j.ourTemplate) { router.push(hubTarget("template", "upsert", handOff(f), { icecat: false, eprel: false })); return; }
      const list = j.sheets as InspectSheet[];
      setSheets(list); setBlocks((j.blocks as BlockSummary | undefined) ?? null);
      const first = list.reduce((best, s, i) => (s.rowCount > list[best].rowCount ? i : best), 0); // το φύλλο με τις περισσότερες γραμμές
      if (restore && list[restore.state.sheetIdx]) applyDraft(list, restore.state, restore.step);
      else choose(list[first], first, list[first].headerRow, list[first].mapping);
    } catch (e) { setErr((e as Error).message); setFile(null); } finally { setBusy(null); }
  };

  // ---- βήμα 3: τιμές μάρκας / κατηγορίας ----
  const colsOf = (v: string) => Object.entries(cols).filter(([, t]) => t === v).map(([i]) => Number(i));
  const valuesOf = (v: string) => {
    let many = false;
    const set = new Set<string>();
    for (const i of colsOf(v)) { const l = valuesAfter(sheet?.cols[i], headerRow); if (l == null) many = true; else l.forEach((x) => set.add(x)); }
    return { values: [...set].sort((a, b) => a.localeCompare(b, "el")), many };
  };
  const brandVals = valuesOf("brand"), catVals = valuesOf("category");
  // Ο τίτλος της στήλης που δίνει κόστος / λιανική (null = το αρχείο δεν έχει) — για να φαίνεται από πού βγαίνει η τιμή
  const head = (i: number) => (headers[i] ?? "").trim() || `Στήλη ${colName(i)}`;
  const colTitle = (v: string) => { const i = colsOf(v)[0]; return i == null ? null : (headers[i] ?? "").trim() || `Στήλη ${colName(i)}`; };
  // ---- βήμα 2: διαδρομές κατηγορίας, ερωτήσεις στηλών ----
  const pathCols = pathOrder.filter((i) => cols[i] === "pathPart");
  const pathRaws = new Set((paths ?? []).flatMap((p) => p.raws));
  /** Η επιλογή ανά διαδρομή, από το categoryMap (ίδια για όλες τις γραφές της). null χωρίς ρητή επιλογή = δεν αποφασίστηκε ακόμη. */
  const pathValue: Record<string, string | null> = Object.fromEntries((paths ?? []).flatMap((p) => {
    const r = p.raws.find((x) => Object.hasOwn(categoryMap, x)), v = r === undefined ? undefined : categoryMap[r] ?? null;
    return v === undefined || (v === null && !pathTouched.has(p.key)) ? [] : [[p.key, v]];
  }));
  const setPathCat = (key: string, id: string | null) => {
    const p = paths?.find((x) => x.key === key);
    if (!p) return;
    setPathTouched((t) => new Set(t).add(key));
    setCategoryMap((m) => ({ ...m, ...Object.fromEntries(p.raws.map((r) => [r, id])) }));
    touch();
  };
  /** Ήρθαν οι διαδρομές: οι βέβαιες προεπιλέγονται όπου δεν υπάρχει ήδη επιλογή· οι αβέβαιες μένουν ανοιχτές. */
  const onPaths = (list: PathCategory[]) => {
    setPaths(list);
    setCategoryMap((m) => {
      const x = { ...m };
      for (const p of list) if (p.sure && p.pick && !p.raws.some((r) => x[r]) && !pathTouched.has(p.key)) for (const r of p.raws) x[r] = p.pick;
      return x;
    });
  };
  /** βέβαιες διαδρομές που μπήκαν αυτόματα και ο χρήστης δεν τις έχει δει/επιβεβαιώσει (όχι από μνήμη) — φαίνονται, δεν περνούν σιωπηλά */
  const autoSure = (paths ?? []).filter((p) => p.sure && !p.memory && !pathTouched.has(p.key) && p.pick && pathValue[p.key] === p.pick);
  const codeQ = codeQuestion(cols);
  const statusCols = colsOf("supplierStatus"), compositeCols = colsOf("composite");
  const statusRows = sheet ? statusCols.flatMap((i) => statusValues(countsAfter(sheet.cols[i], headerRow) ?? [], statusMap)) : [];
  /** Barcode σε επιστημονική μορφή (χάλασε από το Excel): πόσα κελιά και ένα παράδειγμα, ανά στήλη barcode. */
  /** διακόπτες Icecat / EPREL του Κέντρου (JSON στο handoff)· null = όχι από το Κέντρο */
  const enrichState = (() => { try { const e = hubOpts?.enrich ? JSON.parse(hubOpts.enrich) : null; return e ? { icecat: !!e.icecat, eprel: !!e.eprel } : null; } catch { return null; } })();
  const broken = !sheet ? [] : colsOf("field:barcode").flatMap((i) => {
    const vals = countsAfter(sheet.cols[i], headerRow) ?? sheet.preview.slice(headerRow + 1).map((r) => ({ value: (r[i] ?? "").trim(), count: 1 }));
    const bad = vals.filter((v) => brokenBarcode(v.value));
    return bad.length ? [{ i, n: bad.reduce((a, v) => a + v.count, 0), ex: bad[0].value }] : [];
  });
  const costCol = colTitle("cost"), retailCol = colTitle("rrp"), webPriceCol = colTitle("webPrice"), initialCol = colTitle("initialPrice"), catCol = colTitle("category") ?? (pathCols.length ? pathCols.map((i) => (headers[i] ?? "").trim() || `Στήλη ${colName(i)}`).join(" › ") : null);
  const goValues = () => {
    // Αυτόματη αντιστοίχιση μόνο για τιμές που δεν έχουν ήδη επιλογή (π.χ. από αποθηκευμένη αντιστοίχιση) — όχι στις διαδρομές του βήματος 2
    const bm = autoMatch(brandVals.values.filter((v) => !(v in brandMap)), brands);
    const cm = autoMatch(catVals.values.filter((v) => !(v in categoryMap) && !pathRaws.has(v)), categories);
    if (Object.keys(bm).length) setBrandMap((m) => ({ ...bm, ...m }));
    if (Object.keys(cm).length) setCategoryMap((m) => ({ ...cm, ...m }));
    // Η τιμή ξεκινά από τη στήλη που υπάρχει: επιλογή χωρίς στήλη πίσω της δεν θα έβγαζε τίποτα
    if (priceOpts.priceMode === "cost" ? !costCol && retailCol : !retailCol && costCol) setPriceOpts((o) => ({ ...o, priceMode: costCol ? "cost" : "retail" }));
    // Οι στήλες κρατιούνται από τώρα (όχι μόνο στην προεπισκόπηση): ίδιο αρχείο άλλη μέρα → συνεχίζεις από εδώ. Αποτυχία = απλώς δεν κρατήθηκε.
    void saveDraftMapping(headers, config(), priceOpts, file?.name ?? "", saveAs.trim()).catch(() => {});
    // Μνήμη μόνο με επιβεβαίωση: διαδρομές που διάλεξε/επιβεβαίωσε ο χρήστης και ετικέτες κελιού. Χωρίς πίνακα μνήμης απλώς δεν κρατιούνται.
    const confirmed = Object.fromEntries((paths ?? []).flatMap((p) => (pathTouched.has(p.key) && pathValue[p.key] ? [[p.path, pathValue[p.key]!]] : [])));
    if (Object.keys(confirmed).length) void rememberPathCats(confirmed).catch(() => {});
    // Μνήμη RAG: κάθε ρητή απόφαση (κατηγορία, «χωρίς κατηγορία», εξαίρεση) γίνεται πρόταση για ΠΑΡΟΜΟΙΕΣ διαδρομές άλλων προμηθευτών
    const decisions = (paths ?? []).flatMap((p): Decision[] => {
      const base = { path: p.path, names: p.names };
      if (p.raws.some((r) => excludedRaws.has(r))) return [{ ...base, decision: "exclude" as const }];
      if (!pathTouched.has(p.key)) return [];
      return pathValue[p.key] ? [{ ...base, decision: "category" as const, categoryId: pathValue[p.key] }] : [{ ...base, decision: "none" as const }];
    });
    if (decisions.length) void rememberImportDecisions(decisions, file?.name ?? "").catch(() => {});
    if (colsOf("specCell").length && Object.keys(specCellMap).length) void saveSpecCellMap(specCellMap).catch(() => {});
    // Μνήμη RAG ετικετών: στόχος που επιβεβαίωσε ο χρήστης (όχι το ίδιο όνομα / μνήμη — αυτά τα βρίσκει ήδη) ή ρητή «Αγνόηση»
    const labelChoices = colsOf("specCell").length ? cellGroups.flatMap((g) => g.labels.flatMap((l) => {
      if (l.only) return []; // «Λέξη του ονόματος»: τη θυμάται η μνήμη ετικετών της ομάδας (και προτείνεται σε άλλες ομάδες από εκεί)
      const v = specCellMap[g.key]?.[l.key], t = g.targets.find((x) => x.key === v), how = l.suggestion?.key === v ? l.suggestion?.how : undefined;
      const explicitIgnore = v === "ignore" && !!cellTouched.current[g.key]?.has(l.key);
      if (!(t && !["exact", "alias", "memory"].includes(how ?? "")) && !explicitIgnore) return [];
      return [{ label: l.label, samples: l.samples.slice(0, 3), target: v!, targetName: t ? t.label : "Αγνόηση", groupId: Number(g.key), group: g.title }];
    })) : [];
    if (labelChoices.length) void rememberLabelChoices(labelChoices, file?.name ?? "").catch(() => {});
    if (colsOf("specCell").length && Object.keys(specValueMap).length) void saveSpecValueMap(specValueMap).catch(() => {});
    setStep(3);
  };

  /** Απάντηση σε στήλη-ερώτηση (ή οποιαδήποτε αλλαγή στόχου): η στήλη παύει να είναι ερώτηση. */
  const setTarget = (i: number, raw: string) => {
    const nv = raw.startsWith("spec::") ? "spec" : raw;
    setColWhy((w) => { if (!(i in w)) return w; const x = { ...w }; delete x[i]; return x; });
    if (raw.startsWith("spec::")) setLabels((l) => ({ ...l, [i]: raw.slice(6) }));
    setCols((c) => ({ ...c, [i]: nv }));
    if ((nv === "spec" || nv === "siteSpec") && !(labels[i] ?? "").trim()) setLabels((l) => ({ ...l, [i]: (headers[i] ?? "").trim() }));
    if (nv === "composite" && !decodes[i] && sheet) { const d = draftDecode(sheet, i, headerRow); if (d) setDecodes((x) => ({ ...x, [i]: d })); }
    if (nv !== "composite") setDecoded((s) => drop(s, i));
    setPathOrder((o) => (nv === "pathPart" ? (o.includes(i) ? o : [...o, i]) : o.filter((x) => x !== i)));
    setUnsure((u) => { if (!u.has(i)) return u; const x = new Set(u); x.delete(i); return x; });
    touch();
  };
  const answerAll = (nv: string) => { for (const i of unsure) setTarget(i, nv); };
  const specMissing = Object.entries(cols).some(([i, t]) => (t === "spec" || t === "siteSpec") && !(labels[Number(i)] ?? "").trim());
  const mapped = Object.values(cols).filter((t) => t !== "ignore").length;
  const hasKey = Object.values(cols).some((t) => KEY_TARGETS.has(t));
  const config = (): MappingConfig => {
    const columns: Record<number, Target> = {};
    for (const [k, t] of Object.entries(cols)) {
      const i = Number(k);
      if (t === "ignore" || t === "pathPart") continue;
      // σύνθετη στήλη: γράφει μόνο με αποκωδικοποίηση που επιβεβαίωσε ο χρήστης
      columns[i] = t === "composite" ? { kind: "composite", ...(decoded.has(i) && decodes[i] ? { decode: decodes[i] } : {}) } : decodeTarget(t, (labels[i] ?? "").trim());
    }
    const pick = (m: Record<string, string | null>, vals: string[]) => Object.fromEntries(vals.map((v) => [v, m[v] ?? null]));
    // «Λέξη του ονόματος: X» → οι δικές μας τιμές που βρέθηκαν στα ονόματα· γράφουν μόνο αν η ετικέτα έχει στόχο στο specCellMap
    const nw = colsOf("specCell").length ? cellGroups.flatMap((g) => { const m = Object.fromEntries(g.labels.filter((l) => l.only && specCellMap[g.key]?.[l.key] === l.only).map((l) => [l.key, l.samples])); return Object.keys(m).length ? [[g.key, m] as const] : []; }) : [];
    const nameWords = nw.length ? Object.fromEntries(nw) : undefined;
    const comp = compose.filter((f) => f.parts.length);
    const cs = Object.fromEntries(Object.entries(catSpecs).filter(([, m]) => Object.keys(m).length));
    const rc = catMode === "ai" && Object.keys(rowCats).length ? { rowCats } : {};
    const status = { ...statusMap, ...Object.fromEntries(statusRows.map((r) => [r.value, r.choice])) };
    return {
      columns, ...(comp.length ? { compose: comp } : {}), ...(Object.keys(cs).length ? { catSpecs: cs } : {}), ...rc,
      ...(pathCols.length ? { pathColumns: pathCols } : {}), ...(statusCols.length && Object.keys(status).length ? { statusMap: status } : {}), ...(colsOf("specCell").length && Object.keys(specCellMap).length ? { specCellMap } : {}),
      ...(colsOf("specCell").length && Object.keys(specCellDecode).length ? { specCellDecode } : {}),
      ...(colsOf("specCell").length && Object.keys(specValueMap).length ? { specValueMap } : {}),
      ...(nameWords ? { specNameWords: nameWords } : {}),
      // ετικέτες του Icecat όπως φάνηκαν στο «Ψάξε τώρα»: βέβαιες / δεκτές γεμίζουν, προτάσεις όχι (ίδιο με την οθόνη)
      ...(enrichFound && enrichFound.key === cellsKey && cellGroups.length ? { icecatMap: icecatMapFor(enrichFound.data, cellGroups, specCellMap, cellDismissed, sourcePicks, aiPicks) } : {}),
      // διαδρομές που δεν φορτώθηκαν ακόμη: οι αποθηκευμένες αποφάσεις πάνε όπως είναι (όχι σιωπηλή απώλεια)
      ...(excludedRaws.size ? { excludeCats: [...excludedRaws] } : {}),
      brandMap: pick(brandMap, brandVals.values), categoryMap: categoryMapFor(categoryMap, catVals.values, paths || !pathCols.length ? pathRaws : null), sheetBrandId, sheetCategoryId,
    };
  };

  // ---- βήμα 2, καρτέλα «Κατηγορίες και χαρακτηριστικά» ----
  const catCols = (all: { i: number; h: string; ex: string[] }[]): Col[] => all.map((c) => ({ i: c.i, letter: colName(c.i), title: c.h || "(χωρίς τίτλο)", ex: c.ex }));
  // κατηγορίες από τη στήλη ή τις διαδρομές (για χαρακτηριστικά ανά κατηγορία και στόχους σύνθετων τιμών)
  const columnCats = [...new Set([...catVals.values, ...pathRaws].map((v) => categoryMap[v] ?? null).filter((x): x is string => !!x))];
  const activeCats = catMode === "one" ? (sheetCategoryId ? [sheetCategoryId] : []) : [...new Set([...Object.values(rowCats), ...columnCats])];
  // Στήλη που γράφεται σε χαρακτηριστικό κάποιας κατηγορίας έχει απαντηθεί — δεν ρωτιέται πια «Τι είναι;»
  const catUsed = new Set(activeCats.flatMap((id) => Object.keys(catSpecs[id] ?? {}).map(Number)));
  const unsure = catUsed.size ? new Set([...unsureRaw].filter((i) => !catUsed.has(i))) : unsureRaw;
  const catNeeds = activeCats.filter((id) => specInfo[id] && (specInfo[id].specs.length === 0 || specInfo[id].specs.some((sp) => !Object.values(catSpecs[id] ?? {}).includes(sp)))).length;
  // «1200W/230V» → Ισχύς / Τάση: τα χαρακτηριστικά των κατηγοριών του φύλλου ως στόχοι των σύνθετων τιμών
  const decodeTargets: Choice[] = [...COMPOSITE_TARGETS, ...[...new Set(activeCats.flatMap((id) => specInfo[id]?.specs ?? []))].filter((n) => n.length <= 80).sort((a, b) => a.localeCompare(b, "el")).map((n) => ({ key: `spec:${n}`, label: n, group: "Χαρακτηριστικά" })), { key: "ignore", label: "Αγνόηση" }];
  const catBadge = catNeeds ? `${catNeeds} θέλ${catNeeds === 1 ? "ει" : "ουν"} ματιά` : activeCats.length ? String(activeCats.length) : "";
  // ετικέτες που έδωσε ο χρήστης στις στήλες-χαρακτηριστικά της καρτέλας «Στήλες» (βοηθούν την πρώτη αντιστοίχιση)
  const specLabels = useMemo(() => Object.fromEntries(Object.entries(cols).filter(([, t]) => t === "spec").map(([i]) => [Number(i), labels[Number(i)] ?? ""])), [cols, labels]);
  const setCatSpec = (catId: string, col: number | null, spec: string) => {
    setCatSpecs((all) => {
      const m = Object.fromEntries(Object.entries(all[catId] ?? {}).filter(([, l]) => l !== spec));
      if (col != null) m[col] = spec;
      return { ...all, [catId]: m };
    });
    touch();
  };
  /** Νέες κατηγορίες: τα χαρακτηριστικά τους και μια πρώτη αντιστοίχιση από τα ονόματα των στηλών (μόνο όπου δεν υπάρχει ήδη). */
  const addSpecInfo = useCallback((info: CategorySpecs) => {
    setSpecInfo((s) => ({ ...s, ...info }));
    if (!sheet) return;
    const hs = sheet.preview[headerRow] ?? [];
    const colsNow: Col[] = sheet.cols.map((_, i) => ({ i, letter: "", title: (hs[i] ?? "").trim(), ex: [] }));
    setCatSpecs((cs) => {
      const next = { ...cs };
      for (const [id, x] of Object.entries(info)) if (!next[id] && x.specs.length) next[id] = suggestCatSpecs(x.specs, colsNow, specLabels);
      return next;
    });
  }, [sheet, headerRow, specLabels]);
  // οι ετικέτες κελιού ξαναφορτώνονται όταν αλλάξουν οι ΟΜΑΔΕΣ χαρακτηριστικών, όχι σε κάθε νέα κατηγορία της ίδιας ομάδας
  const cellsKey = JSON.stringify([colsOf("specCell"), [...new Set([sheetCategoryId, ...Object.values(categoryMap), ...Object.values(rowCats)].filter((x): x is string => !!x).map((id) => specInfo[id]?.group ?? id))].sort()]);
  const needSpecs = activeCats.filter((id) => !specInfo[id]).sort().join(",");
  useEffect(() => {
    if (!needSpecs) return;
    let off = false;
    categorySpecsInfo(needSpecs.split(",")).then((r) => { if (!off && !("error" in r)) addSpecInfo(r as CategorySpecs); });
    return () => { off = true; };
  }, [needSpecs, addSpecInfo]);
  const askAi = () => {
    if (!file || !sheet) return;
    const seq = ++aiSeq.current;
    setAi("loading");
    const body = new FormData();
    body.set("file", file); body.set("sheet", sheet.name); body.set("headerRow", String(headerRow));
    body.set("config", JSON.stringify({ ...config(), rowCats: undefined, sheetCategoryId: null }));
    fetch("/api/admin/catalog/foreign-import/categories", { method: "POST", body })
      .then(async (r) => { const j = await r.json().catch(() => null); return r.ok && j ? j : { error: String(j?.error ?? "Το AI δεν απάντησε — δοκίμασε ξανά σε λίγο.") }; })
      .catch(() => ({ error: "Το AI δεν απάντησε — δοκίμασε ξανά σε λίγο." }))
      .then((j) => {
        if (seq !== aiSeq.current) return;
        if ("error" in j) { setAi({ error: j.error }); return; }
        setAi({ guesses: j.guesses, asked: j.asked, left: j.left, total: j.total });
        // μόνο οι σίγουρες μπαίνουν μόνες τους· οι αβέβαιες μένουν «Χωρίς κατηγορία» μέχρι να τις διαλέξει ο χρήστης
        setRowCats(Object.fromEntries((j.guesses as { rowNo: number; categoryId: string; sure: boolean }[]).filter((g) => g.sure).map((g) => [g.rowNo, g.categoryId])));
        addSpecInfo(j.specs as CategorySpecs);
        touch();
      });
  };

  // ---- βήμα 2: ζωντανή εικόνα του αποτελέσματος (οι πρώτες γραμμές του αρχείου, ίδια λογική με τον server) ----
  const brandNameOf = useMemo(() => new Map(brands.map((b) => [b.id, b.name])), [brands]);
  const lineOf = (r: ForeignRow) => sheet?.preview[r.rowNo - 1] ?? [];
  const brandOf = (r: ForeignRow) => (r.brandId && brandNameOf.get(r.brandId)) || colsOf("brand").map((i) => (lineOf(r)[i] ?? "").trim()).find(Boolean) || "";
  const liveRows = (() => {
    if ((step !== 2 && step !== 3) || !sheet) return [];
    // Μάρκες/κατηγορίες αντιστοιχίζονται στο βήμα 3· για την εικόνα, όσες ταιριάζουν ήδη με δικές μας παίρνουν αυτές
    const cfg = config(), auto = autoMatch(brandVals.values, brands), autoCat = autoMatch(catVals.values, categories);
    cfg.brandMap = Object.fromEntries(brandVals.values.map((v) => [v, cfg.brandMap[v] ?? auto[v] ?? null]));
    cfg.categoryMap = { ...cfg.categoryMap, ...Object.fromEntries(catVals.values.map((v) => [v, cfg.categoryMap[v] ?? autoCat[v] ?? null])) };
    const rows = toRows(sheet.preview, headerRow, cfg, (id) => brandNameOf.get(id));
    // οι φωτογραφίες του δεύτερου αρχείου, με το ίδιο ταίριασμα που κάνει ο server στην προεπισκόπηση
    if (mediaExtra && mediaExtra !== "loading" && "rows" in mediaExtra) mergeMedia(rows, mediaExtra.rows);
    return rows;
  })();
  // Πόσες από τις πρώτες γραμμές του φύλλου βρίσκουν φωτογραφίες στο δεύτερο αρχείο (για να φαίνεται αν ταιριάζουν καθόλου)
  const mediaHits = (() => {
    if (!sheet || !mediaExtra || mediaExtra === "loading" || !("rows" in mediaExtra)) return null;
    const rows = toRows(sheet.preview, headerRow, config());
    const before = rows.map((r) => r.media.image.length);
    mergeMedia(rows, mediaExtra.rows);
    return { hit: rows.filter((r, i) => r.media.image.length > before[i]).length, of: rows.length };
  })();
  const liveAt = Math.min(liveIdx, Math.max(0, liveRows.length - 1)), liveRow = liveRows[liveAt];
  // Η γραμμή της κάρτας έχει σελίδα προϊόντος αντί για φωτογραφία: τη διαβάζει ο server (μία φορά ανά διεύθυνση) και η κάρτα δείχνει ό,τι βρέθηκε
  const livePages = liveRow ? liveRow.media.image.filter(isPageUrl).slice(0, 3) : [], livePagesKey = livePages.join("\n");
  useEffect(() => {
    for (const u of livePagesKey ? livePagesKey.split("\n") : []) {
      if (pageAsked.current.has(u)) continue;
      pageAsked.current.add(u);
      const put = (h: PageHit) => setPageHits((x) => ({ ...x, [u]: h }));
      void pagePhotosInfo(u, { rowNo: liveRow?.rowNo ?? 0, hints: liveRow ? pageHints(liveRow) : [], ids: liveRow ? pageIds(liveRow) : [] }).then(put, () => put({ reason: "δεν διαβάστηκε" }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [livePagesKey]);
  const liveHits = livePages.length ? dropShared(new Map(Object.entries(pageHits))) : null;
  const liveShown = liveHits ? liveRows.map((r) => (r === liveRow ? withPagePhotos(r, liveHits) : r)) : liveRows;
  const livePageNote = liveHits && liveRow ? (() => {
    const hits = livePages.map((u) => liveHits.get(u)), wrong = (h: PageHit | undefined) => !!h && "images" in h && !!h.notFor?.includes(liveRow.rowNo);
    return {
      loading: hits.some((h) => !h), got: hits.reduce((n, h) => n + (h && "images" in h && !wrong(h) ? h.images.length : 0), 0),
      failed: hits.map((h) => (h && "reason" in h ? h.reason : wrong(h) ? `${NOT_ABOUT}, άρα ίσως είναι άλλο προϊόν` : "")).find(Boolean),
    };
  })() : undefined;
  // Τιμή και χαρακτηριστικά κατηγορίας από τον server, μόνο για τη γραμμή που φαίνεται (με μικρή καθυστέρηση στις αλλαγές)
  const liveKey = liveRow ? JSON.stringify({ b: liveRow.brandId, c: liveRow.categoryId, cost: liveRow.cost, rrp: liveRow.rrp, webPrice: liveRow.webPrice ?? null, s: liveRow.specs, p: priceOpts }) : "";
  useEffect(() => {
    if (!liveKey) return;
    const q = JSON.parse(liveKey);
    let off = false;
    const done = (info: Exclude<LiveInfo, "loading" | null>) => { if (!off) setLiveRes({ key: liveKey, info }); };
    const t = setTimeout(() => { liveCardInfo({ brandId: q.b, categoryId: q.c, cost: q.cost, rrp: q.rrp, webPrice: q.webPrice, specs: q.s, price: q.p }).then(done).catch(() => done({ error: "Η τιμή και τα χαρακτηριστικά δεν φορτώθηκαν." })); }, 350);
    return () => { off = true; clearTimeout(t); };
  }, [liveKey]);
  const liveInfo: LiveInfo = !liveKey ? null : liveRes?.key === liveKey ? liveRes.info : "loading";
  const livePanel = sheet && (
    <aside aria-label="Πώς θα φαίνεται στο eshop" className="rounded-xl border border-eu-line bg-white p-3 md:p-4 min-w-0">
      <LivePreview mediaFile={mediaExtra && mediaExtra !== "loading" && "rows" in mediaExtra ? mediaFile?.name : undefined} rows={liveShown} pages={livePageNote} idx={liveAt} onIdx={setLiveIdx} brandOf={brandOf} settings={settings} total={sheet.rowCount - headerRow - 1} info={liveInfo} />
    </aside>
  );
  const composeLine = (f: ComposeField, r: ForeignRow) => composeValue(f.parts, lineOf(r), brandOf(r), f.target.kind === "field" && f.target.key === "name");
  const usedInCompose = new Map<number, string>();
  for (const f of compose) for (const p of f.parts) if (p.kind === "col" && !usedInCompose.has(p.col)) usedInCompose.set(p.col, destLabel(f));
  const changeCompose = (c: ComposeField[]) => {
    setCompose(c);
    // στήλη-ερώτηση που μπήκε σε σύνθετο πεδίο: απαντήθηκε (δεν χρειάζεται δικό της στόχο)
    for (const f of c) for (const p of f.parts) if (p.kind === "col" && unsure.has(p.col)) setTarget(p.col, "ignore");
    touch();
  };
  const suggestCompose = (): ComposeField => {
    const nameCol = colsOf("field:name")[0] ?? colsOf("field:shortDesc")[0] ?? colsOf("field:descText")[0], modelCol = colsOf("field:factoryCode")[0];
    return { target: { kind: "field", key: "name" }, parts: [...(nameCol != null ? [{ kind: "col" as const, col: nameCol }] : []), { kind: "brand" as const }, ...(modelCol != null ? [{ kind: "col" as const, col: modelCol }] : [])] };
  };

  // πρόταση του συστήματος: όνομα που βγαίνει χωρίς μάρκα / μοντέλο στις πρώτες γραμμές (όχι όταν υπάρχει ήδη σύνθετο όνομα)
  const composeHint = step === 2 && !compose.some((f) => f.target.kind === "field" && f.target.key === "name")
    ? proposeNameCompose({ nameCol: colsOf("field:name")[0] ?? null, descCol: colsOf("field:shortDesc")[0] ?? null, modelCol: colsOf("field:factoryCode")[0] ?? null, rows: liveRows.map((r) => ({ line: lineOf(r), brand: brandOf(r) })) })
    : null;

  // ---- αυτόματη αποθήκευση της δουλειάς στον server (ImportDraft) ----
  /** Οι επιλογές του οδηγού ως JSON — ό,τι χρειάζεται για να συνεχίσει κάποιος από το ίδιο σημείο (όχι αποτελέσματα AI / «Ψάξε τώρα»). */
  const snapshot = (): DraftState => ({
    v: 1, sheetIdx, headerRow, hub: hubOpts, cols, labels, unsure: toArr(unsureRaw), sheetBrandId, sheetCategoryId, saveAs, compose, catTab, catMode, rowCats, catSpecs,
    brandMap, categoryMap, decodes, decoded: toArr(decoded), pathOrder, statusMap, specCellMap, colWhy, specCellDecode, cellTouched: recToArr(cellTouched.current),
    sourcePicks, cellDismissed: recToArr(cellDismissed), aiPicks, specValueMap, valTouched: toArr(valTouched), excludedRaws: toArr(excludedRaws), pathTouched: toArr(pathTouched),
    webExcl, priceOpts, usedMapping,
  });
  /** «Συνέχεια»: πρώτα οι προτάσεις του φύλλου (όπως με νέο αρχείο), μετά από πάνω οι σωσμένες επιλογές. */
  const applyDraft = (list: InspectSheet[], st: DraftState, stp: number) => {
    const sh = list[st.sheetIdx], g = st as Record<string, unknown>;
    const obj = <T,>(k: string, d: T): T => (g[k] && typeof g[k] === "object" ? (g[k] as T) : d);
    choose(sh, st.sheetIdx, st.headerRow);
    setDraftHub(obj<{ noCreate: boolean; enrich?: string } | null>("hub", null));
    setCols(obj("cols", {})); setLabels(obj("labels", {})); setUnsure(toSet<number>(g.unsure)); setSheetBrandId((g.sheetBrandId as string) ?? null); setSheetCategoryId((g.sheetCategoryId as string) ?? null);
    setSaveAs(typeof g.saveAs === "string" ? g.saveAs : ""); setCompose(obj("compose", [])); setCatTab(g.catTab === "cats" ? "cats" : "cols"); if (g.catMode) setCatMode(g.catMode as CatMode);
    setRowCats(obj("rowCats", {})); setCatSpecs(obj("catSpecs", {})); setBrandMap(obj("brandMap", {})); setCategoryMap(obj("categoryMap", {}));
    setDecodes(obj("decodes", {})); setDecoded(toSet<number>(g.decoded)); setPathOrder(obj("pathOrder", [])); setStatusMap(obj("statusMap", {})); setSpecCellMap(obj("specCellMap", {}));
    setColWhy(obj("colWhy", {})); setSpecCellDecode(obj("specCellDecode", {})); cellTouched.current = recToSet(g.cellTouched);
    setSourcePicks(obj("sourcePicks", {})); setCellDismissed(recToSet(g.cellDismissed)); setAiPicks(obj("aiPicks", {})); setSpecValueMap(obj("specValueMap", {}));
    setValTouched(toSet<string>(g.valTouched)); setExcludedRaws(toSet<string>(g.excludedRaws)); setPathTouched(toSet<string>(g.pathTouched));
    if (g.webExcl === "hide" || g.webExcl === "show") setWebExcl(g.webExcl); if (g.priceOpts) setPriceOpts(g.priceOpts as PriceOpts);
    setUsedMapping(obj<SavedMappingRef | null>("usedMapping", null));
    setStep(resumeStep(stp) as Step);
  };
  const decidedPaths = new Set(Object.keys(pathValue));
  // progress μόνο όταν έχουν μαζευτεί οι διαδρομές (paths=null = μαζεύονται ακόμη): αλλιώς το autosave της «Συνέχειας» μηδένιζε τη σύνοψη της λίστας
  const draft = useImportDraft(file, sheet && !busy ? { state: snapshot(), step, progress: paths ? draftProgress(sheet.rowCount - headerRow - 1, paths, decidedPaths, excludedRaws) : null } : null);
  /** «Συνέχεια» από τη λίστα «Σε εξέλιξη» (?draft=…): φορτώνει αρχείο + επιλογές μία φορά */
  const draftLoaded = useRef(false);
  useEffect(() => {
    if (!draftId || draftLoaded.current) return;
    draftLoaded.current = true;
    setBusy("inspect");
    fetchDraft(draftId).then((r) => { if ("error" in r) { setErr(r.error); setBusy(null); } else void inspect(r.file, { id: draftId, ...r }); });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- μία φορά, στο άνοιγμα
  }, [draftId]);
  /** «Υπάρχει δουλειά για αυτό το αρχείο» → Συνέχεια: ίδιο αρχείο, μόνο οι επιλογές */
  const resumeMatch = async () => {
    const m = draft.match;
    if (!m || !sheets) return;
    const r = await fetchDraftState(m.id);
    if ("error" in r) { setErr(r.error); return; }
    draft.adopt(m.id);
    if (sheets[r.state.sheetIdx]) applyDraft(sheets, r.state, r.step);
  };

  const preview = async () => {
    if (!file || !sheet) return;
    setBusy("plan"); setErr(null); setPlan(null);
    try {
      const body = new FormData();
      body.set("file", file); body.set("sheet", sheet.name); body.set("headerRow", String(headerRow)); body.set("config", JSON.stringify(config())); body.set("opts", JSON.stringify(priceOpts)); body.set("webExcluded", JSON.stringify({ file: flagOn ? webExcl : "keep" }));
      if (saveAs.trim()) body.set("saveAs", saveAs.trim());
      if (usedMapping) body.set("mappingId", usedMapping.id);
      if (mediaFile) body.set("mediaFile", mediaFile);
      if (hubOpts?.noCreate) body.set("noCreate", "1");
      if (hubOpts?.enrich) body.set("enrich", hubOpts.enrich);
      const r = await fetch("/api/admin/catalog/foreign-import/plan", { method: "POST", body });
      const j = await r.json().catch(() => ({ error: "Η προεπισκόπηση απέτυχε." }));
      if (!r.ok) throw new Error(j.error ?? "Η προεπισκόπηση απέτυχε.");
      // μνήμη μόνο από ρητές επιλογές του βήματος 3 (οι αυτόματες προεπιλογές δεν μαθαίνονται)
      const picked = Object.fromEntries([...valTouched].flatMap((v) => (categoryMap[v] ? [[v, categoryMap[v]!]] : [])));
      if (Object.keys(picked).length) void rememberPathCats(picked).catch(() => {});
      setPlan({ jobId: j.jobId, rows: j.rows, preview: j.preview, writeOn: j.writeOn, webExcluded: j.webExcluded, ...(hubOpts?.noCreate ? { noCreate: true } : {}), ...(j.mediaMatch && mediaFile ? { mediaMatch: { ...j.mediaMatch, file: mediaFile.name } } : {}) });
      // Μόλις αποθηκεύτηκε: ξαναδιαβάζεται, ώστε να φαίνεται ως η αντιστοίχιση σε χρήση
      if (saveAs.trim()) { setSaveAs(""); lookupMapping(headers).then((m) => { if (m) { setSaved(m); setUsedMapping(m); } }).catch(() => {}); }
      setStep(4);
    } catch (e) { setErr((e as Error).message); } finally { setBusy(null); }
  };

  /** «Νέα προεπισκόπηση» μιας αποθηκευμένης εισαγωγής: ξαναϋπολογίζεται με τον τωρινό διακόπτη και ανοίγει το βήμα 4 (χωρίς αρχείο). */
  const reopen = async (job: RecentJob) => {
    setBusy(`replan:${job.id}`); setErr(null);
    try {
      const r = await replanJob(job.id);
      if ("error" in r) throw new Error(r.error);
      setFile(null); setSheets(null); setSaveAs("");
      setPlan({ jobId: r.jobId, rows: r.rows, preview: r.preview, writeOn: r.writeOn, webExcluded: r.webExcluded, reopened: r.fileName, ignored: r.ignored ?? 0, ...(r.noCreate ? { noCreate: true } : {}) });
      setStep(4);
      router.refresh(); // οι μετρητές της λίστας
    } catch (e) { setErr((e as Error).message || "Η νέα προεπισκόπηση απέτυχε."); } finally { setBusy(null); }
  };

  /** Από τη σελίδα «Προμηθευτές» (?job=…): η ίδια «Νέα προεπισκόπηση», μία φορά στο άνοιγμα */
  const jobOpened = useRef(false);
  useEffect(() => {
    if (!jobId || draftId || jobOpened.current) return;
    jobOpened.current = true;
    void reopen({ id: jobId } as RecentJob);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- μία φορά, στο άνοιγμα
  }, [jobId]);

  // Στο βήμα 3 μπαίνεις μόνο μέσω goValues (αυτόματη προεπιλογή) και μόνο με έγκυρες στήλες· το 4 θέλει προεπισκόπηση
  const composeMissing = compose.some((f) => f.target.kind === "spec" && !f.target.label.trim() && f.parts.length);
  const undecoded = compositeCols.filter((i) => !decoded.has(i));
  // ετικέτες κελιού με σύνθετη τιμή σε διαστάσεις/βάρος χωρίς επιβεβαιωμένη αποκωδικοποίηση: δεν προχωράς (αλλιώς δεν θα γράφονταν)
  const cellUndecoded = colsOf("specCell").length ? labelsToDecode(cellGroups, specCellMap).filter((l) => !specCellDecode[l.key]).length : 0;
  const colsOk = (mapped > 0 || compose.some((f) => f.parts.length)) && !specMissing && !composeMissing && !unsure.size && !codeQ.length && !undecoded.length && !cellUndecoded;
  const can = (s: Step) => s === 1 || (s >= 4 && !!plan) || (!!sheet && (s === 2 || (colsOk && s === 3)));
  // Κατάλογος σε μπλοκ: η «Μετατροπή» μπαίνει ως δικό της βήμα ανάμεσα σε Αρχείο και Στήλες (μέσα στο βήμα 1, οπότε οι αριθμοί των πρόχειρων δεν αλλάζουν)
  const isBlock = !!(sheet && blocks && sheet.name === BLOCK_SHEET);
  const at = (n: Step, c = false) => step === n && (n !== 1 || conv === c);
  const STEPS: { n: Step; c?: boolean; l: string }[] = [{ n: 1, l: "Αρχείο" }, ...(isBlock ? [{ n: 1 as Step, c: true, l: "Μετατροπή" }] : []), { n: 2, l: "Στήλες" }, { n: 3, l: "Τιμή & κατηγορία" }, { n: 4, l: "Προεπισκόπηση" }, { n: 5, l: "Δημιουργία" }];
  const shown = (n: Step) => n + (isBlock && n > 1 ? 1 : 0); // ο αριθμός που βλέπει ο χρήστης

  return (
    <div className="grid gap-4 min-w-0">
      <ol data-help="foreign.steps" aria-label="Βήματα" className="m-0 p-0 list-none flex flex-wrap gap-2">
        {STEPS.map(({ n, c = false, l }, i) => {
          const cur = at(n, c), done = n < step || (n === 1 && step === 1 && !c && conv);
          return (
            <li key={l} className="flex-auto"><button type="button" disabled={!can(n) || !!busy} onClick={() => (n === 3 ? goValues() : (setConv(c), setStep(n)))} aria-current={cur ? "step" : undefined}
              className={`w-full flex items-center gap-2 rounded-xl border-2 px-3 min-h-11 md:min-h-9 text-left font-bold text-[length:var(--fs-14)] whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed ${cur ? "border-eu-navy bg-eu-navy text-white" : done ? "border-eu-blue/40 bg-eu-chip/40 text-eu-navy" : "border-eu-line bg-white text-eu-ink-3"}`}>
              <span className={`grid place-items-center size-6 shrink-0 rounded-full text-[length:var(--fs-12)] ${cur ? "bg-white text-eu-navy" : "bg-eu-surface text-eu-ink-2"}`}>{done ? <Check className="size-3.5" aria-hidden /> : i + 1}</span>{l}
            </button></li>
          );
        })}
      </ol>

      {hub && <HubFileLoader token={hub.token} onFile={inspect} onError={setErr} />}
      {file && sheet && <DraftBar status={draft.status} match={draft.match} onResume={() => void resumeMatch()} onFresh={draft.fresh} />}
      {(plan ? plan.noCreate : hubOpts?.noCreate) && <p className="m-0 flex gap-2 items-start rounded-xl bg-eu-chip px-3 py-2 text-eu-navy text-[length:var(--fs-14)]"><Info className="size-4 text-eu-blue shrink-0 mt-0.5" aria-hidden /><span className="min-w-0">Διάλεξες «Μόνο συμπλήρωση» στο Κέντρο εισαγωγής: όσα δεν υπάρχουν στο SoftOne μένουν εκτός και δεν δημιουργούνται.</span></p>}
      {err && <p role="alert" className="m-0 flex gap-2 items-start rounded-xl bg-eu-red/10 px-3 py-2 text-eu-ink text-[length:var(--fs-14)]"><CircleAlert className="size-4 text-eu-red shrink-0 mt-0.5" aria-hidden /><span className="min-w-0 [overflow-wrap:anywhere]">{err}</span></p>}

      {step === 1 && conv && isBlock && blocks && (
        <BlockConversion summary={blocks} no={2} ready={Object.values(cols).filter((t) => t !== "ignore").length} onBack={() => setConv(false)} onNext={() => setStep(2)} />
      )}

      {step === 1 && !(conv && isBlock) && (
        <>
          <section data-help="foreign.upload" className={card} aria-labelledby="f-file">
            <div>
              <h3 id="f-file" className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-16)]">1. Αρχείο</h3>
              <p className="m-0 text-eu-muted text-[length:var(--fs-13)]">.xlsx ή .csv (με ; , ή tab), έως 15 MB και 10.000 γραμμές. Τίποτα δεν γράφεται πριν πατήσεις «Εκτέλεση» στο τελευταίο βήμα. {writeOn ? "Οι αλλαγές προς το SoftOne είναι ανοιχτές: τα κενά στοιχεία των υπαρχόντων ειδών θα γραφτούν στο ERP." : "Οι αλλαγές προς το SoftOne είναι κλειστές (Ρυθμίσεις → SoftOne): τα στοιχεία θα μείνουν σε αναμονή, οι φωτογραφίες θα ανέβουν κανονικά."}</p>
            </div>
            <label onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) void inspect(f); }}
              className="flex flex-wrap items-center gap-3 rounded-xl border-2 border-dashed border-eu-line-2 bg-eu-surface/50 p-4 cursor-pointer hover:border-eu-blue focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-eu-blue min-w-0">
              {busy === "inspect" ? <Loader2 className="size-6 text-eu-blue shrink-0 animate-spin" aria-hidden /> : <Upload className="size-6 text-eu-blue shrink-0" aria-hidden />}
              <span className="min-w-0 flex-1 grid">
                <span className="font-bold text-eu-ink text-[length:var(--fs-15)] break-all">{busy === "inspect" ? "Διαβάζω το αρχείο…" : file ? file.name : "Διάλεξε ή σύρε εδώ ένα .xlsx / .csv"}</span>
                <span className="text-eu-muted text-[length:var(--fs-12)]">{file ? `${Math.round(file.size / 1024)} KB${blocks ? ` · ${blocks.sheets.length} ${blocks.sheets.length === 1 ? "φύλλο" : "φύλλα"}` : sheets ? ` · ${sheets.length} ${sheets.length === 1 ? "φύλλο" : "φύλλα"}` : ""}` : "Τιμοκατάλογος προμηθευτή, λίστα προϊόντων κ.λπ."}</span>
              </span>
              <input type="file" accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="sr-only" disabled={!!busy}
                onChange={(e) => { const f = e.target.files?.[0]; if (f) void inspect(f); e.target.value = ""; }} />
            </label>
            {isBlock && blocks && (
              <p data-help="foreign.blocks.found" className="m-0 flex gap-3 items-start rounded-xl border border-eu-blue/25 bg-eu-chip px-4 py-3 min-w-0">
                <Layers className="size-5 text-eu-blue shrink-0 mt-0.5" aria-hidden />
                <span className="grid min-w-0">
                  <strong className="text-eu-navy text-[length:var(--fs-14)]">Κατάλογος σε μπλοκ: {blocks.products.toLocaleString("el-GR")} προϊόντα σε {blocks.sheets.length} {blocks.sheets.length === 1 ? "φύλλο" : "φύλλα"}</strong>
                  <span className="text-eu-ink-3 text-[length:var(--fs-13)]">Κάθε προϊόν είναι τίτλος και από κάτω «χαρακτηριστικό | τιμή», όχι μία γραμμή. Στο επόμενο βήμα βλέπεις πώς έγινε πίνακας.</span>
                </span>
              </p>
            )}
            {sheet && (
              <div data-help="foreign.media-file" className="grid gap-1.5 rounded-xl border border-eu-line p-3 min-w-0">
                <span className="font-bold text-eu-ink text-[length:var(--fs-14)] inline-flex items-center gap-1.5"><Images className="size-4 text-eu-blue" aria-hidden /> Οι φωτογραφίες είναι σε άλλο αρχείο; <span className="font-normal text-eu-muted">(προαιρετικό)</span></span>
                <span className="text-eu-ink-3 text-[length:var(--fs-13)]">Δώσε και το Excel με τις διευθύνσεις φωτογραφιών / βίντεο. Τα ταιριάζω με τα προϊόντα από τον κωδικό, το barcode ή το MTRL — από όλα τα φύλλα του — και τα βλέπεις στην προεπισκόπηση.</span>
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <label className={`${secondary} cursor-pointer focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-eu-blue`}><Upload className="size-4" aria-hidden />{mediaFile ? "Άλλο αρχείο" : "Διάλεξε αρχείο φωτογραφιών"}
                    <input type="file" accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="sr-only" disabled={!!busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) pickMedia(f); e.target.value = ""; }} />
                  </label>
                  {mediaFile && <><span className="min-w-0 break-all font-bold text-eu-ink text-[length:var(--fs-13)]">{mediaFile.name}</span><button type="button" className="min-h-11 md:min-h-9 font-bold text-eu-blue text-[length:var(--fs-13)] hover:underline" onClick={() => pickMedia(null)}>Αφαίρεση</button></>}
                </div>
                {mediaFile && mediaExtra && (
                  <p role="status" className={`m-0 flex gap-1.5 items-start text-[length:var(--fs-13)] ${mediaExtra !== "loading" && "error" in mediaExtra ? "text-eu-red" : "text-eu-ink-2"}`}>
                    {mediaExtra === "loading" ? <><Loader2 className="size-4 animate-spin shrink-0" aria-hidden />Διαβάζω τις φωτογραφίες…</>
                      : "error" in mediaExtra ? <><CircleAlert className="size-4 shrink-0 mt-0.5" aria-hidden /><span className="min-w-0">{mediaExtra.error}</span></>
                      : <><Check className="size-4 text-eu-green shrink-0 mt-0.5" aria-hidden /><span className="min-w-0">{mediaExtra.rows.length === 1 ? "1 γραμμή" : `${mediaExtra.rows.length} γραμμές`} με φωτογραφίες ({((n) => (n === 1 ? "1 φωτογραφία" : `${n} φωτογραφίες`))(mediaExtra.rows.reduce((n, r) => n + r.media.image.length, 0))}). {mediaHits && <> Στις πρώτες {mediaHits.of} γραμμές του φύλλου «{sheet?.name}» βρίσκουν φωτογραφία <strong className={mediaHits.hit ? "" : "text-eu-red"}>{mediaHits.hit}</strong>{mediaHits.hit ? " — φαίνονται στην κάρτα του eshop των επόμενων βημάτων." : ". Έλεγξε ότι οι κωδικοί / barcodes είναι ίδιοι στα δύο αρχεία και ότι διάλεξες το σωστό φύλλο."}</>}</span></>}
                  </p>
                )}
              </div>
            )}
            {sheets && sheets.length > 1 && (
              <label className="grid gap-1 max-w-md">
                <span className="text-eu-ink-2 font-bold text-[length:var(--fs-13)]">Φύλλο</span>
                <select value={sheetIdx} onChange={(e) => { const i = Number(e.target.value); choose(sheets[i], i, sheets[i].headerRow, sheets[i].mapping); }} className={input}>
                  {sheets.map((s, i) => <option key={i} value={i}>{s.name} · {s.vertical ? `${s.vertical.products} προϊόντα` : `${s.rowCount} γραμμές`}</option>)}
                </select>
              </label>
            )}
            {sheet?.vertical && (
              <p className="m-0 flex gap-2 items-start text-eu-ink-2 text-[length:var(--fs-13)]">
                <Check className="size-4 text-eu-green shrink-0 mt-0.5" aria-hidden />
                <span className="min-w-0">Κάθετος κατάλογος: κάθε προϊόν ήταν μια λίστα «χαρακτηριστικό — τιμή», το ένα κάτω από το άλλο. Το γύρισα σε πίνακα — {sheet.vertical.products === 1 ? "1 προϊόν" : `${sheet.vertical.products} προϊόντα`}, {sheet.vertical.labels} χαρακτηριστικά ως στήλες — και συνεχίζεις κανονικά. Οι αριθμοί γραμμών από εδώ και κάτω μετράνε προϊόντα, όχι γραμμές του Excel.</span>
              </p>
            )}
          </section>

          {sheet && !isBlock && (
            <section data-help="foreign.header-row" className={card} aria-labelledby="f-head">
              <div>
                <h3 id="f-head" className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-16)]">Γραμμή επικεφαλίδας</h3>
                <p className="m-0 text-eu-muted text-[length:var(--fs-13)]">Η γραμμή με τους τίτλους των στηλών. Προτείνεται αυτόματα· αν δεν είναι σωστή, διάλεξε άλλη από τις πρώτες {PREVIEW_ROWS}. Οι γραμμές από πάνω αγνοούνται.</p>
              </div>
              <fieldset className="m-0 p-0 border-0 grid gap-1 max-h-96 overflow-y-auto min-w-0">
                <legend className="sr-only">Γραμμή επικεφαλίδας</legend>
                {sheet.preview.map((r, i) => {
                  const cells = r.filter(Boolean);
                  if (!cells.length) return null;
                  const on = i === headerRow;
                  return (
                    <label key={i} className={`flex gap-2 items-start rounded-lg px-2 py-1.5 cursor-pointer min-w-0 ${on ? "bg-eu-navy text-white" : i < headerRow ? "text-eu-muted hover:bg-eu-surface" : "text-eu-ink hover:bg-eu-surface"}`}>
                      <input type="radio" name="headerRow" checked={on} onChange={() => choose(sheet, sheetIdx, i)} className="size-5 mt-0.5 accent-eu-yellow shrink-0" />
                      <span className={`shrink-0 tabular-nums font-bold text-[length:var(--fs-12)] mt-0.5 ${on ? "text-eu-yellow" : "text-eu-muted"}`}>{i + 1}</span>
                      <span className="min-w-0 [overflow-wrap:anywhere] line-clamp-2 text-[length:var(--fs-13)]">{cells.join(" · ")}</span>
                    </label>
                  );
                })}
              </fieldset>
            </section>
          )}

          {sheet && saved && (
            <section data-help="foreign.saved-mapping" className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-eu-chip/50 border border-eu-blue/30 p-3 min-w-0">
              <span className="flex gap-2 items-start min-w-0 text-eu-ink text-[length:var(--fs-14)]"><BookmarkCheck className="size-5 text-eu-blue shrink-0" aria-hidden />
                <span className="min-w-0 [overflow-wrap:anywhere]">{usedMapping?.id === saved.id ? <>Εφαρμόστηκε η αποθηκευμένη αντιστοίχιση «<strong>{saved.name}</strong>».</> : <>Υπάρχει αποθηκευμένη αντιστοίχιση για αυτές τις επικεφαλίδες: «<strong>{saved.name}</strong>».</>}</span>
              </span>
              {usedMapping?.id !== saved.id && <button type="button" className={secondary} onClick={() => initColumns(sheet, headerRow, saved)}>Χρήση αποθηκευμένης αντιστοίχισης «{saved.name}»</button>}
            </section>
          )}

          {sheet && <div className="flex flex-wrap justify-end gap-2">{isBlock
            ? <button type="button" className={primary} onClick={() => setConv(true)}>Μετατροπή <ArrowRight className="size-4" aria-hidden /></button>
            : <button type="button" className={primary} onClick={() => setStep(2)}>Στήλες <ArrowRight className="size-4" aria-hidden /></button>}</div>}

          {recent.length > 0 && (
            <section data-help="foreign.recent" className={card} aria-labelledby="f-recent">
              <div>
                <h3 id="f-recent" className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-16)] inline-flex items-center gap-1.5"><History className="size-4 text-eu-blue" aria-hidden /> Πρόσφατες εισαγωγές</h3>
                <p className="m-0 text-eu-muted text-[length:var(--fs-12)]">Οι τελευταίες 10. Η «Νέα προεπισκόπηση» ξαναελέγχει τις γραμμές με τα σημερινά δεδομένα, χωρίς το αρχείο.</p>
              </div>
              {/* γραμμές πίνακα, όχι κάρτες: όνομα και κατάσταση στην ίδια γραμμή */}
              <ul className="m-0 p-0 list-none border-y border-eu-line">
                {recent.map((j) => (
                  <li key={j.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-eu-line py-1 first:border-t-0 min-w-0">
                    <span className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 min-w-0 flex-1">
                      <span className="font-semibold text-eu-ink text-[length:var(--fs-14)] min-w-0 break-all">{j.fileName}</span>
                      <span className="flex flex-wrap items-center gap-1.5 text-eu-muted text-[length:var(--fs-12)]">
                        <span className="tabular-nums">{when.format(new Date(j.createdAt))}</span>
                        <span className={`${chip} bg-eu-surface text-eu-ink-2`}>{JOB_STATUS[j.status] ?? j.status}</span>
                        {STATUS_ORDER.filter((k) => j.counts[k]).map((k) => <span key={k} className={`${chip} ${STATUS[k].cls}`}>{STATUS[k].label} {j.counts[k]}</span>)}
                      </span>
                    </span>
                    <button type="button" className={secondary} disabled={!!busy} onClick={() => void reopen(j)}>
                      {busy === `replan:${j.id}` ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <RefreshCw className="size-4" aria-hidden />} Νέα προεπισκόπηση
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}

      {step === 2 && sheet && (() => {
        const all = sheet.cols.map((_, i) => ({ i, h: (headers[i] ?? "").trim(), ex: sheet.preview.slice(headerRow + 1).map((r) => (r[i] ?? "").trim()).filter(Boolean).slice(0, 3) })).filter((c) => c.h || c.ex.length);
        // στήλες που περνούν ως χαρακτηριστικό σε κάποια από τις κατηγορίες της καρτέλας «Κατηγορίες και χαρακτηριστικά»
        const usedCols = new Set([...Object.entries(cols).filter(([, t]) => t !== "ignore").map(([i]) => Number(i)), ...usedInCompose.keys()]);
        const inCats = catUsed;
        // στήλη που αγνοείται με εύρημα περιεχομένου (π.χ. ίδια με το Όνομα) έχει απαντηθεί: μένει στη λίστα με τον λόγο της
        const off = all.filter((c) => (cols[c.i] ?? "ignore") === "ignore" && !unsure.has(c.i) && !usedInCompose.has(c.i) && !inCats.has(c.i) && !colWhy[c.i]);
        // Αγνοημένη στήλη με τιμές μένει σε κοινή θέα: μπορεί να είναι χαρακτηριστικό που χάνεται· κρύβονται μόνο οι κενές
        const idle = off.filter((c) => c.ex.length > 0), quiet = off.filter((c) => !c.ex.length);
        const shown = all.filter((c) => !off.includes(c));
        const colRow = (c: (typeof all)[number]) => {
          const v = cols[c.i] ?? "ignore", t = TARGET_OF.get(v), ask = unsure.has(c.i);
          return (
            <li key={c.i} className={`grid grid-cols-[1.75rem_minmax(0,1fr)] sm:grid-cols-[1.75rem_minmax(0,1fr)_minmax(0,13rem)] gap-x-3 gap-y-1 items-start px-3 py-1.5 min-w-0 ${ask ? "bg-eu-yellow/15" : ""}`}>
              <span className="font-mono text-eu-ink-3 text-[length:var(--fs-12)] pt-0.5">{colName(c.i)}</span>
              <div className="grid gap-0.5 min-w-0">
                {/* όνομα και παραδείγματα στην ίδια γραμμή: κάθε στήλη πιάνει δύο γραμμές αντί για τέσσερις */}
                <span className="flex items-baseline gap-x-2 min-w-0">
                  {ask && <span className="inline-flex shrink-0 items-center gap-1 self-center rounded-md bg-eu-yellow px-1.5 font-semibold text-eu-navy text-[length:var(--fs-12)]"><HelpCircle className="size-3.5" aria-hidden />Τι είναι;</span>}
                  <span className="max-w-[55%] shrink-0 truncate font-semibold text-eu-ink text-[length:var(--fs-14)]" title={c.h}>{c.h || <span className="text-eu-muted font-normal">(χωρίς τίτλο)</span>}</span>
                  <span className="min-w-0 truncate text-eu-ink-3 text-[length:var(--fs-12)]" title={c.ex.join(" · ")}>{c.ex.length ? c.ex.join(" · ") : "κενή στις πρώτες γραμμές"}</span>
                </span>
                {usedInCompose.has(c.i) && <span className="inline-flex items-center gap-1 text-eu-blue text-[length:var(--fs-12)]"><Link2 className="size-3" aria-hidden />μέρος του σύνθετου: {usedInCompose.get(c.i)}</span>}
                {inCats.has(c.i) && v === "ignore" && <span className="inline-flex items-center gap-1 text-eu-blue text-[length:var(--fs-12)]"><ListChecks className="size-3" aria-hidden />χαρακτηριστικό ανά κατηγορία</span>}
                {/* μία γραμμή: ολόκληρη η εξήγηση φαίνεται όταν σταθείς πάνω της, το αποτέλεσμα φαίνεται δεξιά */}
                {!ask && t && v !== "ignore" && !colWhy[c.i] && (v === "media:image" && c.ex.some(isPageUrl)
                  // ο προμηθευτής έδωσε τη σελίδα του προϊόντος αντί για φωτογραφίες: το λέμε, γιατί αλλιώς η στήλη μοιάζει λάθος
                  ? <span className="flex items-center gap-1 min-w-0 text-eu-blue text-[length:var(--fs-12)]"><Link2 className="size-3 shrink-0" aria-hidden /><span className="truncate" title={PAGE_HELP}>{PAGE_HELP}</span></span>
                  : <span className="truncate text-eu-muted text-[length:var(--fs-12)]" title={t.help}>{t.help}</span>)}
                {(() => {
                  const w = colWhy[c.i];
                  if (w?.kind === "hier") return <HierarchyHint help="foreign.columns.hierarchy" parent={(headers[w.link.parent] ?? "").trim() || colName(w.link.parent)} childValues={w.link.childValues} level={w.level} top={w.link.top} paths={w.link.paths} before={w.link.parentValues} />;
                  if (w?.kind === "content") return <ContentHint help="foreign.columns.content" why={w.finding.why} meter={w.finding.meter} sure={w.finding.sure} ignore={w.finding.target === "ignore"} />;
                  return null;
                })()}
              </div>
              <div className="col-span-2 sm:col-span-1 grid gap-1 min-w-0">
                <select aria-label={`Στόχος της στήλης ${colName(c.i)} ${c.h}`} value={ask ? "" : v} onChange={(e) => setTarget(c.i, e.target.value)} className={input}>
                  {ask && <option value="" disabled>Διάλεξε τι είναι…</option>}
                  {TARGETS.map((g) => <optgroup key={g.group} label={g.group}>{g.items.map((o) => <option key={o.value} value={o.value}>{o.value === "ignore" && usedInCompose.has(c.i) ? "Μόνο στο σύνθετο πεδίο" : o.label}</option>)}</optgroup>)}
                </select>
                {(v === "spec" || v === "siteSpec") && !ask && <input aria-label={`Ετικέτα χαρακτηριστικού για τη στήλη ${colName(c.i)}`} value={labels[c.i] ?? ""} onChange={(e) => { const nv = e.target.value; setLabels((l) => ({ ...l, [c.i]: nv })); touch(); }} maxLength={80} placeholder="Ετικέτα, π.χ. Χρώμα" className={`${input} ${(labels[c.i] ?? "").trim() ? "" : "border-eu-red"}`} />}
                {ask && <div className="grid grid-cols-[1.4fr_1fr] gap-1"><button type="button" className={`${secondary} px-1!`} onClick={() => setTarget(c.i, "spec")}>Χαρακτηριστικό</button><button type="button" className={`${secondary} px-1!`} onClick={() => setTarget(c.i, "ignore")}>Αγνόηση</button></div>}
              </div>
            </li>
          );
        };
        return (
        <>
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_16rem] items-start min-w-0">
            <div className="grid gap-4 min-w-0">
              <div role="tablist" aria-label="Αντιστοίχιση" data-help="foreign.tabs" className="flex flex-wrap gap-1 border-b border-eu-line min-w-0">
                {([["cols", "Στήλες", Columns3, String(all.length)], ["cats", "Κατηγορίες και χαρακτηριστικά", ListChecks, catBadge]] as const).map(([k, l, Icon, n]) => (
                  <button key={k} type="button" role="tab" aria-selected={catTab === k} onClick={() => setCatTab(k)}
                    className={`-mb-px inline-flex items-center gap-2 px-3 min-h-11 border-b-2 text-[length:var(--fs-14)] transition-colors ${catTab === k ? "border-eu-blue text-eu-ink font-semibold" : "border-transparent text-eu-ink-3 hover:text-eu-ink"}`}>
                    <Icon className="size-4" aria-hidden />{l}{n && <span className={`rounded-md px-1.5 text-[length:var(--fs-12)] tabular-nums ${k === "cats" && catNeeds ? "bg-eu-amber/20 text-eu-ink font-semibold" : "text-eu-muted"}`}>{n}</span>}
                  </button>
                ))}
              </div>
              {/* πάντα φορτωμένα (κρυφά στην άλλη καρτέλα): οι διαδρομές και οι ετικέτες κελιού μετρούν στο «Επόμενο» και στο config */}
              <div className={catTab === "cats" ? "grid gap-4 min-w-0" : "hidden"}>
                {(colsOf("category").length > 0 || pathCols.length > 0) && (
                  <section className={card}>
                    <PathCategories file={file} sheet={sheet.name} headerRow={headerRow} config={config} reloadKey={JSON.stringify([colsOf("category"), pathCols])}
                      paths={paths} onPaths={onPaths} value={pathValue} onChange={setPathCat} options={catChoices}
                      confirmed={pathTouched} onAccept={(keys) => setPathTouched((t) => new Set([...t, ...keys]))}
                      excluded={new Set((paths ?? []).filter((p) => p.raws.some((r) => excludedRaws.has(r))).map((p) => p.key))}
                      onExclude={(key, on) => { const p = paths?.find((x) => x.key === key); if (!p) return; setExcludedRaws((s) => { const n = new Set(s); for (const r of p.raws) if (on) n.add(r); else n.delete(r); return n; }); touch(); }} />
                  </section>
                )}
                {colsOf("specCell").length > 0 && (
                  <section className={card}>
                    <SpecCellMapper file={file} sheet={sheet.name} headerRow={headerRow} config={config} reloadKey={cellsKey}
                      value={specCellMap} onGroups={setCellGroups /* η προσυμπλήρωση γίνεται στην οθόνη, με το cellTouched */} touched={cellTouched.current}
                      onChange={(g, l, t) => { setSpecCellMap((m) => ({ ...m, [g]: { ...m[g], [l]: t } })); touch(); }}
                      onSet={(m) => { setSpecCellMap(m); touch(); }}
                      decodes={specCellDecode} decodeTargets={decodeTargets}
                      onDecode={(k, d) => { setSpecCellDecode((m) => { const x = { ...m }; if (d) x[k] = d; else delete x[k]; return x; }); touch(); }}
                      valueMap={specValueMap} onValueMap={(g, t, norm, v) => { setSpecValueMap((m) => { const x = { ...m[g]?.[t] }; if (v) x[norm] = v; else delete x[norm]; return { ...m, [g]: { ...m[g], [t]: x } }; }); touch(); }}
                      enrich={enrichState} barcodeBroken={broken.length > 0}
                      found={enrichFound} onFound={(f) => { setEnrichFound(f); touch(); }} sourcePicks={sourcePicks}
                      onSourcePick={(g, t, v) => { setSourcePicks((m) => { const x = { ...m[g] }; if (v) x[t] = v; else delete x[t]; return { ...m, [g]: x }; }); touch(); }}
                      dismissed={cellDismissed} onDismissed={(f) => { setCellDismissed(f); touch(); }}
                      aiPicks={aiPicks} onAiPicks={(g, p) => { setAiPicks((m) => ({ ...m, [g]: p })); touch(); }} />
                  </section>
                )}
              </div>
              {catTab === "cats" ? (<>
                <CategorySpecsTab mode={catMode} onMode={(m) => { setCatMode(m); touch(); }} sheetCategoryId={sheetCategoryId} onSheetCategory={(v) => { setSheetCategoryId(v); touch(); }} catOpts={catOpts}
                  columnCats={columnCats} ai={ai} onAsk={askAi} aiDisabled={!aiOn ? AI_OFF : !file ? "Χρειάζεται το αρχείο στον browser — ανέβασέ το ξανά στο βήμα 1." : null}
                  rowCats={rowCats} onRowCat={(rowNos, id) => { setRowCats((m) => { const x = { ...m }; for (const n of rowNos) { if (id) x[n] = id; else delete x[n]; } return x; }); touch(); }}
                  specInfo={specInfo} cols={catCols(all)} catSpecs={catSpecs} onCatSpec={setCatSpec} usedCols={usedCols}
                  // παραδείγματα ανά κατηγορία από τα είδη των διαδρομών της (όχι από τις πρώτες γραμμές του φύλλου)
                  exFor={(id) => { const ps = (paths ?? []).filter((p) => pathValue[p.key] === id && p.colEx); return ps.length ? Object.assign({}, ...ps.map((p) => p.colEx).reverse()) : undefined; }}
                  specCellCols={colsOf("specCell").map((i) => (headers[i] ?? "").trim() || colName(i))} />
              </>) : (<>
              <section data-help="foreign.columns" className="rounded-xl border border-eu-line bg-white min-w-0" aria-labelledby="f-cols">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 px-3 py-2 border-b border-eu-line">
                  <h3 id="f-cols" className="m-0 font-heading font-semibold text-eu-ink text-[length:var(--fs-16)]">Τι είναι κάθε στήλη</h3>
                  <p className="m-0 min-w-0 flex-1 text-eu-ink-3 text-[length:var(--fs-12)]">Άλλαξε μόνο ό,τι δεν ταιριάζει· δεξιά βλέπεις πώς βγαίνει το προϊόν</p>
                  <span className="text-eu-ink-3 text-[length:var(--fs-12)] tabular-nums">{shown.length} από {all.length} χρησιμοποιούνται</span>
                </div>
                {unsure.size > 0 && (
                  <div data-help="foreign.questions" role="status" className="grid gap-2 border-b border-eu-line bg-eu-yellow/15 px-3 py-2.5 text-eu-ink text-[length:var(--fs-13)]">
                    <p className="m-0 flex gap-2 items-start"><HelpCircle className="size-4 text-eu-navy shrink-0 mt-0.5" aria-hidden /><span className="min-w-0"><strong className="font-semibold">Δεν κατάλαβα {unsure.size === 1 ? "1 στήλη" : `${unsure.size} στήλες`}.</strong> Πες τι είναι η καθεμία, ή απάντησε για όλες μαζί. Δεν προχωράμε πριν απαντηθούν, για να μη χαθεί κάτι χωρίς να το ξέρεις.</span></p>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" className={secondary} onClick={() => answerAll("spec")}>Όλες είναι χαρακτηριστικά</button>
                      <button type="button" className={secondary} onClick={() => answerAll("ignore")}>Αγνόησέ τες όλες</button>
                    </div>
                  </div>
                )}
                {!hasKey && <p className="m-0 flex gap-2 items-start border-b border-eu-line bg-eu-yellow/15 px-3 py-2.5 text-eu-ink text-[length:var(--fs-13)]"><AlertTriangle className="size-4 text-eu-navy shrink-0 mt-0.5" aria-hidden />Καμία στήλη-κλειδί (κωδικός, EAN, κωδικός κατασκευαστή ή MTRL): κανένα είδος δεν θα αναγνωριστεί — όλες οι γραμμές θα βγουν «νέα είδη».</p>}
                {(codeQ.length > 0 || statusRows.length > 0 || pathCols.length > 1 || broken.length > 0) && (
                  <div data-help="foreign.columns.questions" className="grid gap-3 border-b border-eu-line bg-eu-surface/40 p-3 md:p-4 min-w-0">
                    {broken.map((b) => <Notice key={b.i} tone="bad">{fmt(QL.barcode, { col: head(b.i), n: b.n.toLocaleString("el-GR"), ex: b.ex })}</Notice>)}
                    {codeQ.length > 0 && <OneOfQuestion title={QL.codes} hint={QL.codesHint} value={null}
                      options={[...codeQ.map((i) => ({ key: String(i), label: `«${head(i)}»${samplesOf(sheet, i, headerRow)[0] ? ` · π.χ. ${samplesOf(sheet, i, headerRow)[0]}` : ""}` })), { key: "none", label: QL.codesNone }]}
                      onChange={(k) => { setCols((c) => answerCodes(c, k === "none" ? null : Number(k))); touch(); }} />}
                    {statusCols.map((i) => {
                      const rows = statusValues(countsAfter(sheet.cols[i], headerRow) ?? [], statusMap);
                      return rows.length > 0 && <div key={i} data-help="foreign.supplierstatus" className="min-w-0"><ValueMapQuestion title={fmt(QL.status, { col: head(i) })} hint={QL.statusHint} values={rows}
                        choices={(["active", "obsolete", "ignore"] as const).map((k) => ({ key: k, label: QL.statusChoices[k] }))}
                        value={Object.fromEntries(rows.map((r) => [r.value, r.choice ?? "ignore"]))}
                        onChange={(v, k) => { setStatusMap((m) => ({ ...m, [v]: k === "ignore" ? null : (k as "active" | "obsolete") })); touch(); }} /></div>;
                    })}
                    {pathCols.length > 1 && <OrderQuestion title={QL.path} hint={fmt(QL.pathHint, { p: pathCols.map((i) => samplesOf(sheet, i, headerRow)[0] ?? "…").join(" › ") })}
                      items={pathCols.map((i) => ({ key: String(i), label: head(i), sample: samplesOf(sheet, i, headerRow).slice(0, 3).join(" · ") }))}
                      onMove={(k, dir) => { setPathOrder((o) => { const x = o.filter((i) => cols[i] === "pathPart"), at = x.indexOf(Number(k)), to = at + dir; if (at < 0 || to < 0 || to >= x.length) return o; [x[at], x[to]] = [x[to], x[at]]; return x; }); touch(); }} />}
                  </div>
                )}
                <ul className="m-0 p-0 list-none divide-y divide-eu-line min-w-0">{shown.map(colRow)}</ul>
                {idle.length > 0 && (
                  <div data-help="foreign.idle" className="border-t border-eu-line">
                    <div className="grid gap-2 bg-eu-amber/10 px-3 py-2.5 text-[length:var(--fs-13)]">
                      <p className="m-0 flex gap-2 items-start text-eu-ink"><AlertTriangle className="size-4 text-eu-navy shrink-0 mt-0.5" aria-hidden /><span className="min-w-0"><strong className="font-semibold">{idle.length === 1 ? "1 στήλη έχει τιμές αλλά δεν περνά πουθενά" : `${idle.length} στήλες έχουν τιμές αλλά δεν περνούν πουθενά`}.</strong> Αν είναι χαρακτηριστικά (χωρητικότητα, τύπος, ισχύς…), αντιστοίχισέ τες στα χαρακτηριστικά κάθε κατηγορίας (ή «Χαρακτηριστικό» για όλα τα προϊόντα)· αλλιώς άφησέ τες στην αγνόηση.</span></p>
                      <div className="flex flex-wrap gap-2"><button type="button" className={secondary} onClick={() => setCatTab("cats")}><ListChecks className="size-4" aria-hidden />Αντιστοίχισέ τες ανά κατηγορία</button><button type="button" className={secondary} onClick={() => idle.forEach((c) => setTarget(c.i, "spec"))}>{idle.length === 1 ? "Κάν' τη χαρακτηριστικό για όλα" : "Κάν' τες χαρακτηριστικά για όλα"}</button></div>
                    </div>
                    <ul className="m-0 p-0 list-none divide-y divide-eu-line border-t border-eu-line min-w-0">{idle.map(colRow)}</ul>
                  </div>
                )}
                {quiet.length > 0 && (
                  <details className="border-t border-eu-line group">
                    <summary className="flex items-center gap-2 px-3 min-h-11 cursor-pointer text-eu-ink-3 text-[length:var(--fs-13)] hover:text-eu-ink"><ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden />{quiet.length === 1 ? "1 κενή στήλη αγνοείται" : `${quiet.length} κενές στήλες αγνοούνται`}: {quiet.slice(0, 4).map((c) => c.h || colName(c.i)).join(", ")}{quiet.length > 4 ? "…" : ""}</summary>
                    <ul className="m-0 p-0 list-none divide-y divide-eu-line border-t border-eu-line min-w-0">{quiet.map(colRow)}</ul>
                  </details>
                )}
              </section>

              {compositeCols.map((i) => {
                const d = decodes[i], vals = samplesOf(sheet, i, headerRow), g = detectComposite(vals);
                if (!d || !g) return <section key={i} data-help="foreign.composite" className={card}><Notice tone="warn">Η στήλη «{head(i)}» δεν έχει σταθερό διαχωριστικό (π.χ. «x» ή «/»), οπότε δεν διαβάζεται ως σύνθετο κελί.</Notice><div><button type="button" className={secondary} onClick={() => setTarget(i, "ignore")}>Αγνόησέ τη</button></div></section>;
                const ds = decoderSamples(g, d);
                return (
                  <CompositeDecoder key={i} help="foreign.composite" column={head(i)} samples={ds.samples} cellUnits={ds.cellUnits}
                    coverage={`${g.matching.toLocaleString("el-GR")} από ${g.total.toLocaleString("el-GR")} διαφορετικές τιμές της στήλης έχουν ${g.parts} τιμές· οι υπόλοιπες δεν γράφονται.`}
                    targets={decodeTargets} unitsFor={unitsFor} value={d} confirmed={decoded.has(i)}
                    onChange={(nd) => { setDecodes((x) => ({ ...x, [i]: nd })); setDecoded((s) => drop(s, i)); touch(); }}
                    onConfirm={() => { setDecoded((s) => new Set(s).add(i)); touch(); }} onIgnore={() => setTarget(i, "ignore")}
                    preview={(x) => decodePreview(g.samples, x, decodeTargets)} />
                );
              })}

              <ComposeBuilder compose={compose} onChange={changeCompose} rows={liveRows} line={composeLine} suggest={suggestCompose} proposal={composeHint}
                columns={all.map((c) => ({ i: c.i, letter: colName(c.i), title: c.h || "(χωρίς τίτλο)" }))} />
              </>)}

          <section data-help="foreign.sheet-defaults" className={card} aria-labelledby="f-def">
            <div>
              <h3 id="f-def" className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-16)]">Για όλο το φύλλο</h3>
              <p className="m-0 text-eu-muted text-[length:var(--fs-12)]">Για αρχείο χωρίς στήλη μάρκας ή με κενά κελιά. Η μάρκα βρίσκει το είδος από τον κωδικό κατασκευαστή και μπαίνει στα νέα είδη.</p>
            </div>
            {!colsOf("brand").length && !sheetBrandId && <p className="m-0 flex gap-2 items-start rounded-lg bg-eu-yellow/20 px-3 py-2 text-eu-ink text-[length:var(--fs-13)]"><HelpCircle className="size-4 text-eu-navy shrink-0 mt-0.5" aria-hidden /><span className="min-w-0">Το αρχείο δεν έχει στήλη μάρκας. Διάλεξε εδώ τη μάρκα όλων των προϊόντων του φύλλου — χωρίς αυτήν τα <strong>νέα είδη</strong> δεν δημιουργούνται. Για ενημέρωση υπαρχόντων δεν χρειάζεται.</span></p>}
            {/* τα δύο πεδία δίπλα δίπλα, δίπλα στην προεπισκόπηση: δεν μένει άδεια λωρίδα κάτω από τις στήλες */}
            <div className="grid gap-3 sm:grid-cols-2 items-start min-w-0">
            <div className="grid gap-1 content-start min-w-0"><span className="text-eu-ink-2 font-bold text-[length:var(--fs-13)]">Μάρκα για όλο το φύλλο</span><OptionPicker label="Μάρκα για όλο το φύλλο" options={brandOpts} value={sheetBrandId} onChange={(v) => { setSheetBrandId(v); touch(); }} empty="Καμία (από τη στήλη)" /></div>
            <label className="grid gap-1 min-w-0">
              <span className="text-eu-ink-2 font-bold text-[length:var(--fs-13)]">Αποθήκευση αντιστοίχισης ως… (προαιρετικό)</span>
              <input value={saveAs} onChange={(e) => setSaveAs(e.target.value)} maxLength={80} placeholder={usedMapping ? usedMapping.name : "π.χ. Τιμοκατάλογος Allwan"} className={input} />
              <span className="text-eu-muted text-[length:var(--fs-12)]">Την επόμενη φορά που θα ανεβάσεις αρχείο με τις ίδιες επικεφαλίδες θα σου προταθεί αυτόματα. Αποθηκεύεται με την προεπισκόπηση.</span>
            </label>
            </div>
          </section>

          {catTab !== "cats" && autoSure.length > 0 && (
            <p data-help="foreign.autosure" className="m-0 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg bg-eu-chip/60 px-3 py-2 text-eu-ink text-[length:var(--fs-14)]">
              <Info className="size-4 text-eu-blue shrink-0" aria-hidden />
              <span className="min-w-0 flex-1">{autoSure.length === 1 ? "1 διαδρομή πήρε" : `${autoSure.length} διαδρομές πήραν`} βέβαιη κατηγορία αυτόματα ({autoSure.reduce((a, p) => a + p.rows, 0).toLocaleString("el-GR")} είδη). Δες τις πριν συνεχίσεις.</span>
              <button type="button" className={secondary} onClick={() => setCatTab("cats")}><FolderTree className="size-4" aria-hidden />Δες τις</button>
            </p>
          )}
          <div className="flex flex-wrap justify-between gap-2">
            <button type="button" className={secondary} onClick={() => { setConv(isBlock); setStep(1); }}><ArrowLeft className="size-4" aria-hidden /> {isBlock ? "Μετατροπή" : "Αρχείο"}</button>
            <span className="flex flex-wrap items-center gap-2">
              {unsure.size > 0 ? <span className="text-eu-ink text-[length:var(--fs-13)]">Απάντησε πρώτα για {unsure.size === 1 ? "τη στήλη" : `τις ${unsure.size} στήλες`} με «Τι είναι;».</span>
                : codeQ.length > 0 ? <span className="text-eu-ink text-[length:var(--fs-13)]">Πες ποια στήλη είναι ο δικός μας κωδικός.</span>
                : undecoded.length > 0 ? <span className="text-eu-ink text-[length:var(--fs-13)]">Πες πώς διαβάζεται {undecoded.length === 1 ? "η σύνθετη στήλη" : `καθεμία από τις ${undecoded.length} σύνθετες στήλες`} («Αυτή είναι η σειρά» ή «Αγνόησέ τη»).</span>
                : cellUndecoded > 0 ? <span className="text-eu-ink text-[length:var(--fs-13)]">Πες πώς διαβάζεται {cellUndecoded === 1 ? "η ετικέτα" : `καθεμία από τις ${cellUndecoded} ετικέτες`} του κελιού χαρακτηριστικών με πολλές τιμές (καρτέλα «Κατηγορίες και χαρακτηριστικά»).</span>
                : (specMissing || composeMissing) && <span className="text-eu-red text-[length:var(--fs-13)]">Συμπλήρωσε τις ετικέτες χαρακτηριστικών.</span>}
              <button type="button" className={primary} disabled={!colsOk} onClick={goValues}>Τιμή &amp; κατηγορία <ArrowRight className="size-4" aria-hidden /></button>
            </span>
          </div>
            </div>

            {livePanel}
          </div>
        </>
      );
      })()}

      {step === 3 && sheet && (
        <>
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_16rem] items-start min-w-0">
          <div className="grid gap-4 min-w-0">
          <section data-help="foreign.price" className={card} aria-labelledby="f-price">
            <div>
              <h3 id="f-price" className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-16)]">{shown(3)}. Τιμή πώλησης</h3>
              {(costCol || retailCol) && !webPriceCol && <p className="m-0 text-eu-muted text-[length:var(--fs-13)]">Από ποια στήλη ξεκινά η τιμή, αν το ποσό του αρχείου έχει ΦΠΑ και αν μπαίνει markup. Η τελική τιμή είναι πάντα με ΦΠΑ.</p>}
            </div>
            {!costCol && !retailCol && !webPriceCol && !initialCol ? (
              <div className="grid gap-2 rounded-lg bg-eu-yellow/20 px-3 py-3 text-eu-ink">
                <p className="m-0 flex gap-2 items-start font-bold text-[length:var(--fs-15)]"><AlertTriangle className="size-5 text-eu-navy shrink-0" aria-hidden />Αυτό το αρχείο δεν έχει τιμές</p>
                <ul className="m-0 pl-5 grid gap-1 text-[length:var(--fs-14)]">
                  <li>Δεν βρήκα στήλη με κόστος ή λιανική, άρα δεν έχω από πού να βγάλω τιμή πώλησης.</li>
                  <li>Μπορείς να συνεχίσεις: τα προϊόντα θα εισαχθούν <strong>χωρίς τιμή</strong> και στο eshop θα γράφουν «Τιμή στο κατάστημα» μέχρι να τη βάλεις στο SoftOne.</li>
                  <li>Αν το αρχείο έχει στήλη τιμής που δεν αναγνώρισα, δείξε μου ποια είναι.</li>
                </ul>
                <div><button type="button" className={secondary} onClick={() => setStep(2)}><ArrowLeft className="size-4" aria-hidden /> Να ορίσω στήλη τιμής</button></div>
              </div>
            ) : webPriceCol ? (
              <p className="m-0 flex gap-2 items-start rounded-xl bg-eu-chip px-3 py-2 text-eu-navy text-[length:var(--fs-14)]"><Info className="size-4 text-eu-blue shrink-0 mt-0.5" aria-hidden /><span className="min-w-0">Η τιμή έρχεται έτοιμη από τη στήλη «{webPriceCol}»: μπαίνει αυτούσια, χωρίς κανόνα τιμολόγησης και χωρίς πλαφόν.{initialCol ? ` Η διαγραμμένη τιμή από τη στήλη «${initialCol}».` : ""}</span></p>
            ) : !costCol && !retailCol ? (
              <p className="m-0 flex gap-2 items-start rounded-xl bg-eu-chip px-3 py-2 text-eu-navy text-[length:var(--fs-14)]"><Info className="size-4 text-eu-blue shrink-0 mt-0.5" aria-hidden /><span className="min-w-0">Μόνο η διαγραμμένη τιμή έρχεται από το αρχείο (στήλη «{initialCol}») — η τιμή πώλησης μένει όπως είναι στο SoftOne.</span></p>
            ) : <PriceOptions value={priceOpts} onChange={(v) => { setPriceOpts(v); touch(); }} costCol={costCol} retailCol={retailCol} />}
            <div data-help="foreign.webexcluded" className="grid gap-1.5 border-t border-eu-line pt-3">
              <label htmlFor="f-webexcl" className="font-bold text-eu-ink text-[length:var(--fs-14)]">Εξαίρεση Web για είδη που υπάρχουν ήδη</label>
              <select id="f-webexcl" value={flagOn ? webExcl : "keep"} disabled={!flagOn} aria-describedby="f-webexcl-hint" onChange={(e) => { setWebExcl(e.target.value as typeof webExcl); touch(); }} className={input}>
                <option value="keep">Καμία αλλαγή</option>
                <option value="hide">Κρύψ&apos; τα από το eshop</option>
                <option value="show">Εμφάνισέ τα στο eshop (αν περνούν τους κανόνες)</option>
              </select>
              <p id="f-webexcl-hint" className="m-0 text-eu-muted text-[length:var(--fs-13)]">{flagOn ? "Αλλάζει την «Εξαίρεση Web» στο SoftOne μόνο όπου διαφέρει." : `${WEB_FLAG_OFF} Μένει «Καμία αλλαγή».`} Τα νέα είδη μπαίνουν πάντα κρυφά μέχρι να τα ελέγξεις.</p>
            </div>
          </section>
          <section data-help="foreign.category" className={card} aria-labelledby="f-cat">
            <div>
              <h3 id="f-cat" className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-16)] inline-flex items-center gap-1.5"><FolderTree className="size-4 text-eu-blue" aria-hidden /> Κατηγορία στο eshop</h3>
              <p className="m-0 text-eu-muted text-[length:var(--fs-13)]">Σε ποια κατηγορία του site μπαίνουν τα νέα προϊόντα. Η κατηγορία ορίζει και την ομάδα χαρακτηριστικών τους και τον κανόνα τιμής. Τα υπάρχοντα είδη κρατούν την κατηγορία που έχουν.</p>
            </div>
            {catCol && paths?.length
              ? <p className="m-0 flex gap-2 items-start rounded-lg bg-eu-chip/60 px-3 py-2 text-eu-ink text-[length:var(--fs-14)]"><Check className="size-4 text-eu-blue shrink-0 mt-0.5" aria-hidden /><span className="min-w-0">Η κατηγορία κάθε προϊόντος βγαίνει από τη διαδρομή «<strong>{catCol}</strong>»: {paths.filter((p) => pathValue[p.key]).length} από {paths.length} διαδρομές έχουν κατηγορία (βήμα 2, «Κατηγορίες και χαρακτηριστικά»). Η επιλογή εδώ ισχύει για όσα μείνουν χωρίς κατηγορία.</span></p>
              : catCol && pathCols.length
              ? <p className="m-0 flex gap-2 items-start rounded-lg bg-eu-chip/60 px-3 py-2 text-eu-ink text-[length:var(--fs-14)]"><Info className="size-4 text-eu-blue shrink-0 mt-0.5" aria-hidden /><span className="min-w-0">Η κατηγορία κάθε προϊόντος βγαίνει από τη διαδρομή «<strong>{catCol}</strong>». Οι διαδρομές δεν φορτώθηκαν ακόμη: ό,τι έχεις ήδη αποφασίσει (και η αποθηκευμένη αντιστοίχιση) κρατιέται. Για να τις δεις, γύρνα στο βήμα 2, «Κατηγορίες και χαρακτηριστικά». Η επιλογή εδώ ισχύει για όσα μείνουν χωρίς κατηγορία.</span></p>
              : catCol
              ? <p className="m-0 flex gap-2 items-start rounded-lg bg-eu-chip/60 px-3 py-2 text-eu-ink text-[length:var(--fs-14)]"><Check className="size-4 text-eu-blue shrink-0 mt-0.5" aria-hidden /><span className="min-w-0">Η κατηγορία κάθε προϊόντος βγαίνει από τη στήλη «<strong>{catCol}</strong>»: αντιστοίχισε πιο κάτω κάθε τιμή της με δική μας κατηγορία ({catVals.values.filter((v) => categoryMap[v]).length} από {catVals.values.length} έτοιμες). Η επιλογή εδώ ισχύει για όσα μείνουν χωρίς αντιστοίχιση.</span></p>
              : <p className="m-0 text-eu-ink text-[length:var(--fs-14)]">Το αρχείο δεν έχει στήλη κατηγορίας, οπότε διαλέγεις <strong>μία κατηγορία για όλα τα προϊόντα του φύλλου</strong>.</p>}
            <div className="grid gap-1 content-start min-w-0 max-w-xl"><span className="text-eu-ink-2 font-bold text-[length:var(--fs-13)]">{catCol ? "Κατηγορία για όσα μείνουν χωρίς αντιστοίχιση" : "Κατηγορία για όλο το φύλλο"}</span><OptionPicker label="Κατηγορία για όλο το φύλλο" options={catOpts} value={sheetCategoryId} onChange={(v) => { setSheetCategoryId(v); touch(); }} empty="Καμία" /></div>
            {sheetCategoryId
              ? <p className="m-0 flex gap-2 items-start text-eu-ink text-[length:var(--fs-13)]"><Check className="size-4 text-eu-green shrink-0 mt-0.5" aria-hidden /><span className="min-w-0 [overflow-wrap:anywhere]">{catCol ? "Όσα δεν έχουν αντιστοίχιση" : "Όλα τα νέα προϊόντα"} θα μπουν στην «{catOpts.find((c) => c.id === sheetCategoryId)?.name ?? "—"}».</span></p>
              : !catCol && <p className="m-0 flex gap-2 items-start rounded-lg bg-eu-yellow/20 px-3 py-2 text-eu-ink text-[length:var(--fs-13)]"><AlertTriangle className="size-4 text-eu-navy shrink-0 mt-0.5" aria-hidden /><span className="min-w-0">Χωρίς κατηγορία τα νέα προϊόντα δεν δημιουργούνται αμέσως: στο βήμα 5 θα χρειαστεί να ορίσεις ομάδα χαρακτηριστικών σε καθένα ξεχωριστά.</span></p>}
          </section>
          <section data-help="foreign.values" className={card} aria-labelledby="f-vals">
            <div>
              <h3 id="f-vals" className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-16)]">Μάρκες και κατηγορίες του αρχείου</h3>
              <p className="m-0 text-eu-muted text-[length:var(--fs-12)]">Όσα έχουν ίδιο όνομα με δικά μας είναι ήδη διαλεγμένα. Ό,τι μείνει χωρίς επιλογή παίρνει την τιμή «για όλο το φύλλο» ή μένει κενό.</p>
            </div>
            {!colsOf("brand").length && !colsOf("category").length && <p className="m-0 text-eu-ink-3 text-[length:var(--fs-14)]">Δεν αντιστοιχίστηκε στήλη μάρκας ή κατηγορίας — δεν χρειάζεται κάτι εδώ.</p>}
            {[{ kind: "brand" as const, title: "Μάρκες", vals: brandVals, map: brandMap, set: setBrandMap, opts: brandOpts }, { kind: "category" as const, title: "Κατηγορίες", vals: { ...catVals, values: catVals.values.filter((v) => !pathRaws.has(v)) }, map: categoryMap, set: setCategoryMap, opts: catOpts }]
              .filter((g) => colsOf(g.kind).length && (g.kind === "brand" || g.vals.values.length || g.vals.many)).map((g) => (
                <div key={g.kind} className="grid gap-2 min-w-0">
                  <h4 className="m-0 font-bold text-eu-ink text-[length:var(--fs-14)]">{g.title} <span className="text-eu-muted font-normal">· {g.vals.values.length} τιμές{g.vals.values.length ? ` · ${g.vals.values.filter((v) => g.map[v]).length} αντιστοιχισμένες` : ""}</span></h4>
                  {g.vals.many && <p className="m-0 flex gap-2 items-start rounded-lg bg-eu-yellow/20 px-3 py-2 text-eu-ink text-[length:var(--fs-13)]"><AlertTriangle className="size-4 text-eu-navy shrink-0 mt-0.5" aria-hidden />Η στήλη έχει πάνω από 300 διαφορετικές τιμές — μάλλον δεν είναι {g.kind === "brand" ? "μάρκα" : "κατηγορία"}. Έλεγξε την αντιστοίχιση στο βήμα 2.</p>}
                  {/* γραμμές πίνακα: η τιμή του αρχείου αριστερά, η δική μας δεξιά */}
                  <ul className="m-0 p-0 list-none border-y border-eu-line">
                    {g.vals.values.map((v) => (
                      <li key={v} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] items-center gap-3 border-t border-eu-line py-1 first:border-t-0 min-w-0">
                        <span className="font-semibold text-eu-ink text-[length:var(--fs-14)] min-w-0 [overflow-wrap:anywhere]">{v}</span>
                        <OptionPicker label={`${g.kind === "brand" ? "Μάρκα" : "Κατηγορία"} για «${v}»`} options={g.opts} value={g.map[v] ?? null} onChange={(id) => { g.set((m) => ({ ...m, [v]: id })); if (g.kind === "category") setValTouched((t) => new Set(t).add(v)); touch(); }} empty="Χωρίς αντιστοίχιση" />
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
          </section>
          {/* τα κουμπιά δίπλα στην προεπισκόπηση: το επόμενο βήμα φαίνεται χωρίς κύλιση ως το τέλος της */}
          <div className="flex flex-wrap justify-between gap-2">
            <button type="button" className={secondary} onClick={() => setStep(2)}><ArrowLeft className="size-4" aria-hidden /> Στήλες</button>
            <button type="button" className={primary} disabled={!!busy} onClick={preview}>{busy === "plan" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <FileSpreadsheet className="size-4" aria-hidden />} Προεπισκόπηση</button>
          </div>
          </div>
          {livePanel}
          </div>
          {busy === "plan" && <p role="status" className="m-0 text-eu-ink-3 text-[length:var(--fs-13)]">Βρίσκω τα είδη στο SoftOne και υπολογίζω τις αλλαγές — σε μεγάλα αρχεία μπορεί να πάρει λίγο.</p>}
        </>
      )}

      {step === 4 && plan && <Preview key={`${plan.jobId}:${plan.rows.length}:${plan.reopened ?? ""}`} no={shown(4)} plan={plan} catChoices={newCatChoices} canSync={canSync} flagOn={flagOn} aiOn={aiOn} settings={settings} backLabel={sheet ? "Τιμή & κατηγορία" : "Αρχείο"} onBack={() => { if (sheet) setStep(3); else { setPlan(null); setStep(1); } }} onNext={() => { draft.finish(); setStep(5); }}
        onReplanned={(r) => setPlan((p) => (p ? { ...p, rows: r.rows, preview: r.preview, writeOn: r.writeOn, webExcluded: r.webExcluded ?? p.webExcluded, ignored: r.ignored ?? 0 } : p))} />}
      {step === 5 && plan && <Finish no={shown(5)} jobId={plan.jobId} brands={brandOpts} settings={settings} onBack={() => setStep(4)} />}
    </div>
  );
}

// ======================= 4. Προεπισκόπηση & εκτέλεση =======================

/** note = εκτελέστηκε χωρίς σφάλμα αλλά με δικό της μήνυμα (π.χ. ήδη στη λίστα «Νέα είδη») */
/** το AI δεν είναι ρυθμισμένο εδώ: τα κουμπιά του δεν προσφέρονται, αντί να αποτυγχάνουν μετά το κλικ */
const AI_OFF = "Το AI δεν είναι ρυθμισμένο εδώ (Ρυθμίσεις → AI). Όλα γίνονται και με το χέρι.";
type RowResult = RunOutcome & { note?: boolean };
/** εδώ οι γραμμές με πρόβλημα λύνονται επί τόπου (ImportFixes), όχι με νέο ανέβασμα του αρχείου */
const FIX_LABELS = { ...LABELS_EL, statuses: { ...LABELS_EL.statuses, problem: { name: LABELS_EL.statuses.problem.name, say: "Δεν γράφονται ακόμη. Λύνονται εδώ, πάνω από τον πίνακα" } } };
const FLAG_ROW: { value: WebExcludedChoice; label: string }[] = [{ value: "keep", label: "Καμία αλλαγή" }, { value: "hide", label: "Κρύψ' το" }, { value: "show", label: "Εμφάνισέ το" }];

function Preview({ no, plan, canSync, flagOn, aiOn, settings, onBack, onNext, onReplanned, backLabel, catChoices }: { /** ο αριθμός του βήματος που βλέπει ο χρήστης */ no: number; plan: Plan; canSync: boolean; flagOn: boolean; aiOn: boolean; settings: Settings; /** για την επιλογή κατηγορίας ανά είδος */ catChoices: Choice[]; onBack: () => void; onNext: () => void; /** κατηγορίες ή «Εξαίρεση Web» μπήκαν στις γραμμές — νέο σχέδιο */ onReplanned: (r: { rows: ForeignPlanRow[]; preview: PreviewRow[]; writeOn: boolean; webExcluded?: WebExcludedOpts; ignored?: number }) => void; backLabel: string }) {
  /** νέα είδη χωρίς κατηγορία eshop: γι' αυτά προτείνει το AI, όταν το ζητήσει ο χρήστης */
  const noCategory = plan.rows.filter((r) => r.status === "new" && r.card && !r.card.category).length;
  const [ai, setAi] = useState<Exclude<JobCategoryAi, { error: string }> | null>(null);
  const [aiBusy, setAiBusy] = useState<"ask" | "apply" | null>(null);
  const [aiErr, setAiErr] = useState<string | null>(null);
  const askAi = async () => {
    setAiErr(null); setAi(null); setAiBusy("ask");
    let r: JobCategoryAi;
    try { r = await suggestJobCategories(plan.jobId); } catch { r = { error: "Η σύνδεση διακόπηκε." }; }
    setAiBusy(null);
    if ("error" in r) setAiErr(r.error); else setAi(r);
  };
  const applyAi = async (picks: { key: string; categoryId: string }[]) => {
    if (!ai) return;
    setAiBusy("apply"); setAiErr(null);
    let r;
    try { r = await applyJobCategories(plan.jobId, picks.map((p) => ({ rowNo: Number(p.key), categoryId: p.categoryId }))); } catch { r = { error: "Η σύνδεση διακόπηκε." }; }
    setAiBusy(null);
    if ("error" in r) { setAiErr(r.error); return; }
    setAi(null); onReplanned(r);
  };
  /** μία κάρτα ανοιχτή τη φορά (η κάρτα του site θέλει μοναδικό όνομα μετάβασης στη σελίδα) */
  const [cardRow, setCardRow] = useState<number | null>(null);
  const writeOn = plan.writeOn;
  const counts = useMemo(() => summarize(plan.preview), [plan.preview]);
  const byNo = useMemo(() => new Map(plan.rows.map((r) => [String(r.rowNo), r])), [plan.rows]);
  const [filter, setFilter] = useState<PreviewFilter>("all");
  // Προεπιλογή: ενημερώσεις, νέα ΚΑΙ «σε αναμονή» (οι φωτογραφίες τους περνούν και με κλειστό SoftOne)
  const [sel, setSel] = useState<Set<string>>(() => new Set(plan.rows.filter((r) => (r.status === "update" || r.status === "new" || r.status === "waiting") && !r.webExcluded).map((r) => String(r.rowNo))));
  const excludedCount = plan.rows.filter((r) => r.webExcluded && r.status !== "problem" && r.status !== "unchanged").length;
  const [results, setResults] = useState<Record<string, RowResult>>({});
  const [progress, setProgress] = useState<{ done: number; total: number; batch: number; batches: number } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [rowBusy, setRowBusy] = useState<string | null>(null);
  const running = !!progress && progress.done < progress.total;
  const blocked = writeOn && !canSync ? "Η εγγραφή στο SoftOne είναι ανοιχτή: για εκτέλεση χρειάζεται και το δικαίωμα «Εκτέλεση συγχρονισμού ERP»." : null;
  const todo = plan.rows.filter((r) => sel.has(String(r.rowNo)) && r.status !== "problem" && !results[r.rowNo]?.ok);
  const pendingDone = Object.entries(results).filter(([n, r]) => r.ok && !r.note && byNo.get(n)?.status === "new").length;

  const run = async (rows: number[]) => {
    if (!rows.length || blocked) return;
    const pick = rows.map((n) => byNo.get(String(n))!).filter(Boolean);
    const ex = pick.filter((r) => r.status !== "new").length, nw = pick.length - ex;
    const what = [ex ? `${ex} υπάρχοντα είδη ${writeOn ? "θα πάρουν τα κενά τους στοιχεία στο SoftOne και τις νέες φωτογραφίες" : "θα πάρουν τις νέες φωτογραφίες (τα στοιχεία μένουν σε αναμονή)"}` : "", nw ? `${nw} νέα είδη θα ετοιμαστούν για δημιουργία (τα δημιουργείς στο επόμενο βήμα)` : ""].filter(Boolean).join(" και ");
    if (!confirm(`Εκτέλεση ${rows.length} ${rows.length === 1 ? "γραμμής" : "γραμμών"}: ${what}. Συνέχεια;`)) return;
    setErr(null);
    const seen = Object.fromEntries(plan.preview.map((r) => [r.key, seenSig(r)]));
    const batches = Math.ceil(rows.length / BATCH);
    setProgress({ done: 0, total: rows.length, batch: 1, batches });
    for (let i = 0; i < rows.length; i += BATCH) {
      const part = rows.slice(i, i + BATCH);
      let res;
      try { res = await runForeignBatch(plan.jobId, part, plan.writeOn, Object.fromEntries(part.map((n) => [String(n), seen[String(n)] ?? ""]))); } catch (e) { res = { error: (e as Error).message || "Η σύνδεση διακόπηκε." }; }
      if ("error" in res) { setErr(`${res.error} — όσα έγιναν μέχρι εδώ έμειναν· πάτα ξανά «Εκτέλεση» για τα υπόλοιπα.`); // όσες παρτίδες γράφτηκαν μένουν ορατές («Γράφτηκαν N…»)
        setProgress((p) => (p ? { ...p, total: p.done } : p)); return; }
      const errs = new Map(res.errors.map((e) => [e.rowNo, e.error]));
      const notes = new Map((res.notes ?? []).map((x) => [x.rowNo, x.note]));
      const stale = new Set(res.stale);
      setResults((prev) => {
        const next = { ...prev };
        for (const n of part) next[n] = stale.has(n) ? { ok: false, stale: true, message: errs.get(n) } : errs.has(n) ? { ok: false, message: errs.get(n)! } : notes.has(n) ? { ok: true, message: notes.get(n)!, note: true } : { ok: true, message: DONE_TEXT[byNo.get(String(n))?.status ?? "unchanged"] };
        return next;
      });
      setProgress({ done: Math.min(i + BATCH, rows.length), total: rows.length, batch: Math.min(i / BATCH + 2, batches), batches });
    }
  };
  const failed = retryKeys(results).map(Number);
  // shortcut: κάθε επιλογή ανά γραμμή (κατηγορία, «Εξαίρεση Web») ξαναϋπολογίζει όλη την εισαγωγή — αργό σε χιλιάδες γραμμές· αναβάθμιση: replan μόνο της γραμμής
  const replanWith = async (key: string, call: () => Promise<ReplanResult>) => {
    setRowBusy(key); setErr(null);
    let r: ReplanResult;
    try { r = await call(); } catch { r = { error: "Η σύνδεση διακόπηκε." }; }
    setRowBusy(null);
    if ("error" in r) { setErr(r.error); return; }
    // νέα προεπισκόπηση: όσες αρνήθηκαν ως «άλλαξαν» τις ξαναβλέπει ο χρήστης τώρα, άρα ξαναμπαίνουν στην «Εκτέλεση»
    setResults((prev) => Object.fromEntries(Object.entries(prev).filter(([, x]) => !x.stale)));
    // όσες είχαν πρόβλημα και λύθηκαν εδώ μπαίνουν στην «Εκτέλεση» χωρίς δεύτερο κλικ
    const solved = r.rows.filter((x) => (x.status === "update" || x.status === "new" || x.status === "waiting") && !x.webExcluded && byNo.get(String(x.rowNo))?.status === "problem").map((x) => String(x.rowNo));
    if (solved.length) setSel((p) => new Set([...p, ...solved]));
    onReplanned(r);
  };
  // «άφησέ τη έξω» μόνο πριν από την πρώτη εκτέλεση (μετά, η γραμμή με πρόβλημα απλώς δεν γράφεται)
  const fixLocked = running ? "Περίμενε να τελειώσει η εκτέλεση." : Object.keys(results).length ? "Η εκτέλεση έχει ξεκινήσει: οι γραμμές δεν βγαίνουν πια. Όσες έχουν πρόβλημα απλώς δεν γράφονται." : undefined;
  const leaveOut = (key: string, rows: number[]) => void replanWith(key, () => fixJobRows(plan.jobId, { out: rows }));
  const giveCategory = (key: string, rows: number[], id: string) => void replanWith(key, () => applyJobCategories(plan.jobId, rows.map((rowNo) => ({ rowNo, categoryId: id }))));
  // όσες δεν έτρεξαν ακόμη (νέες επιλογές, μετά από διακοπή)· οι αποτυχημένες πάνε από το «Ξανατρέξε»
  const fresh = todo.filter((r) => !results[r.rowNo]);

  const vals = Object.values(results);
  const okN = vals.filter((r) => r.ok && !r.note).length, warnN = vals.filter((r) => r.ok && r.note).length;
  const phase = running ? "running" : vals.length ? "done" : "idle";
  const issues: RunIssue[] = Object.entries(results).filter(([, r]) => !r.ok || r.note).map(([k, r]) => {
    const row = plan.preview.find((p) => p.key === k);
    return { key: k, title: row?.title || `γραμμή ${k}`, subtitle: row?.subtitle, tone: r.stale ? "stale" : r.ok ? "warned" : "failed", message: r.message ?? "", href: row?.ref?.href };
  });
  const nav = (
    <>
      <button type="button" onClick={onBack} disabled={running} className={secondary}><ArrowLeft className="size-4" aria-hidden /> {backLabel}</button>
      {okN + warnN > 0 && !running && <button type="button" className={primary} onClick={onNext}>Δημιουργία <ArrowRight className="size-4" aria-hidden /></button>}
    </>
  );

  return (
    <section data-help="foreign.preview" className={`${card} @container`} aria-labelledby="f-plan">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 id="f-plan" className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-16)] min-w-0 [overflow-wrap:anywhere]">{no}. Προεπισκόπηση{plan.reopened ? ` · ${plan.reopened}` : ""}</h3>
        <span className="text-eu-muted text-[length:var(--fs-13)]">{plan.rows.length} γραμμές</span>
      </div>
      <p className={`m-0 flex gap-2 items-start rounded-lg px-3 py-2 text-eu-ink text-[length:var(--fs-13)] ${writeOn ? "bg-eu-chip/60" : "bg-eu-yellow/20"}`}>
        {writeOn ? <Check className="size-4 text-eu-blue shrink-0 mt-0.5" aria-hidden /> : <Clock className="size-4 text-eu-navy shrink-0 mt-0.5" aria-hidden />}
        {writeOn ? "Οι αλλαγές θα γραφτούν στο SoftOne — μόνο κενά πεδία." : "Οι αλλαγές προς το SoftOne είναι κλειστές — τα στοιχεία θα μείνουν σε αναμονή, οι φωτογραφίες θα ανέβουν."}
      </p>
      {plan.mediaMatch && (
        <p className={`m-0 flex gap-2 items-start rounded-lg px-3 py-2 text-eu-ink text-[length:var(--fs-13)] ${plan.mediaMatch.matched === plan.mediaMatch.total ? "bg-eu-green/12" : "bg-eu-yellow/20"}`}>
          <Images className="size-4 text-eu-navy shrink-0 mt-0.5" aria-hidden />
          <span className="min-w-0 [overflow-wrap:anywhere]">Φωτογραφίες από «{plan.mediaMatch.file}»: <strong>{plan.mediaMatch.matched} από {plan.mediaMatch.total}</strong> γραμμές του βρήκαν προϊόν σε αυτό το φύλλο.{plan.mediaMatch.matched < plan.mediaMatch.total ? " Οι υπόλοιπες είναι για προϊόντα άλλου φύλλου ή έχουν κωδικό που δεν υπάρχει εδώ — δεν χρησιμοποιούνται." : ""}</span>
        </p>
      )}
      {noCategory > 0 && (
        <div data-help="foreign.category-ai" className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-eu-yellow/20 px-3 py-2 min-w-0">
          <span className="flex gap-2 items-start text-eu-ink text-[length:var(--fs-13)] min-w-0"><FolderTree className="size-4 text-eu-navy shrink-0 mt-0.5" aria-hidden /><span className="min-w-0"><strong>{noCategory} {noCategory === 1 ? "νέο είδος δεν έχει" : "νέα είδη δεν έχουν"} κατηγορία eshop.</strong> Άνοιξε μια γραμμή: βλέπεις τις προτάσεις με τα τεκμήριά τους και όλο το δέντρο κατηγοριών.{aiOn ? " Ή ζήτα από το AI πρόταση για όλα· εσύ διαλέγεις ποιες μπαίνουν." : ""}</span></span>
          {aiOn && <button type="button" className={secondary} disabled={!!aiBusy || running} onClick={askAi}>{aiBusy === "ask" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Sparkles className="size-4" aria-hidden />} {aiBusy === "ask" ? "Ρωτάω το AI…" : "Πρότεινε κατηγορία"}</button>}
        </div>
      )}
      {aiErr && <p role="alert" className="m-0 flex gap-2 items-start rounded-xl bg-eu-red/10 px-3 py-2 text-eu-ink text-[length:var(--fs-14)]"><CircleAlert className="size-4 text-eu-red shrink-0 mt-0.5" aria-hidden /><span className="min-w-0 [overflow-wrap:anywhere]">{aiErr}</span></p>}
      {ai && <CategoryProposals key={ai.guesses.map((g) => g.key).join()} asked={ai.asked} left={ai.left} busy={aiBusy === "apply"} onClose={() => setAi(null)} onApply={applyAi} options={ai.options}
        rows={ai.guesses.map((g) => ({ key: g.key, label: g.label || `γραμμή ${g.key}`, sub: `γραμμή ${g.key}`, categoryId: g.categoryId, sure: g.sure }))} />}
      {excludedCount > 0 && (
        <p data-help="foreign.web-excluded" className="m-0 flex gap-2 items-start rounded-lg bg-eu-surface px-3 py-2 text-eu-ink text-[length:var(--fs-13)]">
          <EyeOff className="size-4 text-eu-ink-2 shrink-0 mt-0.5" aria-hidden />
          <span className="min-w-0"><strong>{excludedCount} {excludedCount === 1 ? "είδος έχει" : "είδη έχουν"} «Εξαίρεση Web» στο SoftOne</strong> και δεν {excludedCount === 1 ? "ανεβαίνει" : "ανεβαίνουν"} στο site. Δεν {excludedCount === 1 ? "είναι προεπιλεγμένο" : "είναι προεπιλεγμένα"}: τσέκαρε όσα θέλεις να ενημερωθούν παρ&apos; όλα αυτά.</span>
        </p>
      )}

      <ImportStops rows={plan.rows} ignored={plan.ignored ?? 0} busy={rowBusy} locked={fixLocked} catChoices={catChoices} onShow={() => setFilter("problem")}
        onOut={leaveOut} onCategory={giveCategory} onBack={() => void replanWith("back", () => fixJobRows(plan.jobId, { back: true }))} />
      <PreviewSummary counts={counts} filter={filter} onFilter={setFilter} labels={FIX_LABELS} />
      <PreviewTable rows={plan.preview} counts={counts} filter={filter} onFilter={setFilter} results={results} labels={FIX_LABELS}
        selected={sel} onSelect={(n) => { if (!running) setSel(new Set([...n].filter((k) => byNo.get(k)?.status !== "problem"))); }}
        renderDrawer={(p) => {
          const r = byNo.get(p.key);
          const existing = !!r?.mtrl && r.status !== "problem";
          return (
            <RowDiffDrawer row={p} picking={rowBusy} override={r?.status === "new" ? catChoices : undefined}
              fix={r?.problem ? <RowFix row={r} busy={rowBusy} locked={fixLocked} catChoices={catChoices} onOut={(rows) => leaveOut(`out:${p.key}`, rows)} onCategory={(id) => giveCategory(id, [p.rowNo], id)}
                onKeys={(keys) => void replanWith(`keys:${p.key}`, () => fixJobRows(plan.jobId, { edit: { rowNo: p.rowNo, keys } }))} /> : undefined}
              onPickCategory={running ? undefined : (id) => void replanWith(id, () => applyJobCategories(plan.jobId, [{ rowNo: p.rowNo, categoryId: id }]))}
              choice={existing ? {
                legend: "«Εξαίρεση Web» για αυτό το είδος", options: FLAG_ROW,
                // η αποθηκευμένη επιλογή (και το ρητό «Καμία αλλαγή»), όχι μόνο το αποτέλεσμα στη γραμμή
                value: plan.webExcluded?.rows?.[p.rowNo] ?? plan.webExcluded?.file ?? "keep",
                onChange: (v) => void replanWith(`flag:${p.key}`, () => applyJobWebFlags(plan.jobId, { [p.rowNo]: v as WebExcludedChoice })),
                hint: "Υπερισχύει της επιλογής για όλο το αρχείο. Η προεπισκόπηση ξαναϋπολογίζεται.",
                disabled: !flagOn ? `${WEB_FLAG_OFF} Μένει «Καμία αλλαγή».` : running || rowBusy ? "Περίμενε να τελειώσει η τρέχουσα ενέργεια." : undefined,
              } : undefined}
              extra={r?.card && r.status !== "problem" ? (
                <CardPeek open={cardRow === r.rowNo} onToggle={() => setCardRow(cardRow === r.rowNo ? null : r.rowNo)} settings={settings}
                  data={{ key: String(r.rowNo), title: r.title, sku: r.code, brand: r.card.brand, images: r.card.images, price: r.price?.price ?? r.card.current ?? null }}
                  notes={[r.status === "new" ? "Ενεργειακή κλάση, απόθεμα και προσφορές μπαίνουν μετά τη δημιουργία." : r.price ? "Η τιμή είναι αυτή που θα γράψει η εισαγωγή." : "Η τιμή είναι αυτή που έχει ήδη το είδος."]} />
              ) : undefined} />
          );
        }} />

      {pendingDone > 0 && !running && <p role="status" className="m-0 flex gap-2 items-start rounded-lg bg-eu-green/12 px-3 py-2 text-eu-ink text-[length:var(--fs-14)]"><Check className="size-4 text-eu-green shrink-0 mt-0.5" aria-hidden /><span className="min-w-0">{pendingDone} νέα είδη είναι έτοιμα για δημιουργία στο SoftOne και στο eshop. Στο τελευταίο βήμα βλέπεις και ποια προϊόντα της μάρκας λείπουν από το αρχείο.</span></p>}
      {err && <p role="alert" className="m-0 flex gap-2 items-start rounded-xl bg-eu-red/10 px-3 py-2 text-eu-ink text-[length:var(--fs-14)]"><CircleAlert className="size-4 text-eu-red shrink-0 mt-0.5" aria-hidden /><span className="min-w-0 [overflow-wrap:anywhere]">{err}</span></p>}

      <div data-help="foreign.run" className="min-w-0">
        <RunProgress phase={phase} onRun={() => void run(fresh.map((r) => r.rowNo))} blocked={blocked ?? (rowBusy ? "Περίμενε να τελειώσει η τρέχουσα ενέργεια." : undefined)}
          plan={{ create: fresh.filter((r) => r.status === "new").length, fill: fresh.filter((r) => r.status !== "new").length, total: fresh.length, batches: Math.ceil(fresh.length / BATCH) }}
          progress={progress ? { ...progress, ok: okN, warned: warnN, failed: vals.length - okN - warnN } : undefined}
          issues={issues} retry={phase === "done" ? failed.length : 0} onRetry={() => void run(failed)} actions={nav} />
      </div>
    </section>
  );
}

// ======================= 5. Δημιουργία νέων ειδών & όσα λείπουν από το αρχείο =======================

function Finish({ no, jobId, brands, settings, onBack }: { no: number; jobId: string; brands: PickOpt[]; settings: Settings; onBack: () => void }) {
  const [data, setData] = useState<Exclude<FinishData, { error: string }> | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [off, setOff] = useState<Record<string, { ok: boolean; error?: string }>>({});
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => {
    finishData(jobId).then((r) => { if ("error" in r) setErr(r.error); else { setErr(null); setData(r); } }).catch(() => setErr("Η σύνδεση διακόπηκε — ξαναδοκίμασε."));
  }, [jobId]);
  useEffect(load, [load]);

  if (!data) return (
    <section className={card}>
      {err ? <p role="alert" className="m-0 flex gap-2 items-start text-eu-red text-[length:var(--fs-14)]"><CircleAlert className="size-4 shrink-0 mt-0.5" aria-hidden />{err}</p>
        : <p role="status" className="m-0 flex gap-2 items-center text-eu-ink-3 text-[length:var(--fs-14)]"><Loader2 className="size-4 animate-spin" aria-hidden />Φορτώνω τα νέα είδη της εισαγωγής…</p>}
      <div><button type="button" className={secondary} onClick={onBack}><ArrowLeft className="size-4" aria-hidden /> Προεπισκόπηση</button></div>
    </section>
  );
  const open = data.pending.filter((p) => p.mtrl == null && (p.status === "pending" || p.status === "error"));
  const created = data.pending.length - open.length, ready = open.filter((p) => !p.missing.length).length;
  const left = data.missing.filter((p) => !off[p.id]?.ok);
  const lock = !data.writeOn ? "Οι αλλαγές προς το SoftOne είναι κλειστές (Ρυθμίσεις → SoftOne) — μέχρι να ανοίξουν, μπορείς να διαλέξεις αλλά όχι να απενεργοποιήσεις." : !data.flagOn ? "Η εγγραφή της «Εξαίρεσης Web» στο SoftOne δεν έχει ενεργοποιηθεί σε αυτό το περιβάλλον (S1_WEB_FLAG_WRITE) — μπορείς να διαλέξεις αλλά όχι να απενεργοποιήσεις." : !data.canApprove ? "Για απενεργοποίηση χρειάζεται και το δικαίωμα «Εκτέλεση συγχρονισμού ERP»." : null;
  const deactivate = async () => {
    const ids = left.filter((p) => sel.has(p.id)).map((p) => p.id);
    if (!ids.length || lock) return;
    const withStock = left.filter((p) => sel.has(p.id) && (p.stock ?? 0) > 0).length;
    if (!confirm(`${ids.length} ${ids.length === 1 ? "προϊόν" : "προϊόντα"}: στο SoftOne τσεκάρεται η «Εξαίρεση Web» και γίνεται ανενεργό (ISACTIVE=0), οπότε φεύγει από το eshop.${withStock ? ` ${withStock} από αυτά έχουν ακόμη απόθεμα.` : ""} Τα ξαναενεργοποιείς από το SoftOne. Συνέχεια;`)) return;
    setBusy(true); setErr(null);
    for (let i = 0; i < ids.length; i += 20) {
      let res;
      try { res = await deactivateMissingProducts(jobId, ids.slice(i, i + 20)); } catch { res = { error: "Η σύνδεση διακόπηκε." }; }
      if ("error" in res) { setErr(`${res.error}${i ? " — όσα έγιναν μέχρι εδώ έμειναν." : ""}`); break; }
      setOff((o) => ({ ...o, ...Object.fromEntries(res.map((r) => [r.id, r])) }));
    }
    setBusy(false); setSel(new Set());
  };

  return (
    <>
      <section data-help="foreign.create" className={card} aria-labelledby="f-create">
        <div>
          <h3 id="f-create" className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-16)] inline-flex items-center gap-1.5"><PackagePlus className="size-4 text-eu-blue" aria-hidden /> {no}. Δημιουργία νέων ειδών</h3>
          <p className="m-0 text-eu-muted text-[length:var(--fs-13)]">Τα νέα είδη αυτής της εισαγωγής. Με την έγκριση δημιουργούνται στο SoftOne και στο eshop <strong>ανενεργά</strong>, παίρνουν τιμή και φωτογραφίες, και τα δημοσιεύεις όταν είναι έτοιμα. Όπου λείπει κάτι, πάτα «Επεξεργασία» και συμπλήρωσέ το.</p>
        </div>
        <div className="flex flex-wrap gap-2 text-[length:var(--fs-13)]">
          <span className={`${chip} bg-eu-green/12 text-eu-ink`}>Έτοιμα για δημιουργία {ready}</span>
          <span className={`${chip} ${open.length - ready ? "bg-eu-yellow/30 text-eu-ink" : "bg-eu-surface text-eu-ink-3"}`}>Τους λείπει κάτι {open.length - ready}</span>
          <span className={`${chip} bg-eu-chip text-eu-navy`}>Δημιουργήθηκαν {created}</span>
        </div>
        {err && <p role="alert" className="m-0 flex gap-2 items-start rounded-xl bg-eu-red/10 px-3 py-2 text-eu-ink text-[length:var(--fs-14)]"><CircleAlert className="size-4 text-eu-red shrink-0 mt-0.5" aria-hidden />{err}</p>}
        <PendingItems items={data.pending} status="pending" writeOn={data.writeOn} canWrite canApprove={data.canApprove} brands={brands} groups={data.groups} units={data.units} erpOpts={data.erpOpts} onChanged={load} flagOn={data.flagOn} settings={settings} />
      </section>

      <section data-help="foreign.missing" className={card} aria-labelledby="f-missing">
        <div>
          <h3 id="f-missing" className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-16)] inline-flex items-center gap-1.5"><PowerOff className="size-4 text-eu-blue" aria-hidden /> Λείπουν από το αρχείο</h3>
          <p className="m-0 text-eu-muted text-[length:var(--fs-13)]">Ενεργά προϊόντα της ίδιας μάρκας που δεν υπάρχουν σε αυτό το φύλλο — ίσως ο προμηθευτής τα κατάργησε. Τίποτα δεν απενεργοποιείται μόνο του: τσέκαρε όσα θέλεις και πάτα «Ανενεργά σε eshop και SoftOne» — γίνονται ανενεργά (ISACTIVE=0) με «Εξαίρεση Web», ακόμη κι αν έχουν απόθεμα. Αν το αρχείο έχει κι άλλα φύλλα ή είναι μέρος του καταλόγου, κάποια από αυτά απλώς βρίσκονται αλλού.</p>
        </div>
        {!data.missing.length ? <p className="m-0 flex gap-2 items-center text-eu-ink text-[length:var(--fs-14)]"><Check className="size-4 text-eu-green shrink-0" aria-hidden />Κανένα ενεργό προϊόν της μάρκας δεν λείπει από το αρχείο.</p> : (
          <>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[length:var(--fs-13)]">
              <span className="text-eu-ink-3">Λείπουν: <strong className="text-eu-ink tabular-nums">{left.length}</strong> · επιλεγμένα: <strong className="text-eu-ink tabular-nums">{sel.size}</strong></span>
              <button type="button" className="min-h-11 md:min-h-9 font-bold text-eu-blue hover:underline" disabled={busy} onClick={() => setSel(new Set(left.map((p) => p.id)))}>Όλα</button>
              {left.some((p) => !(p.stock ?? 0)) && left.some((p) => (p.stock ?? 0) > 0) && <button type="button" className="min-h-11 md:min-h-9 font-bold text-eu-blue hover:underline" disabled={busy} onClick={() => setSel(new Set(left.filter((p) => !(p.stock ?? 0)).map((p) => p.id)))}>Μόνο χωρίς απόθεμα</button>}
              <button type="button" className="min-h-11 md:min-h-9 font-bold text-eu-blue hover:underline" disabled={busy} onClick={() => setSel(new Set())}>Κανένα</button>
            </div>
            <ul className="m-0 p-0 list-none grid gap-1.5">
              {data.missing.map((p) => {
                const r = off[p.id];
                return (
                  <li key={p.id} className={`rounded-lg border p-2 min-w-0 ${r ? (r.ok ? "border-eu-green/50" : "border-eu-red/50") : "border-eu-line"}`}>
                    <label className="flex items-start gap-2 min-w-0 cursor-pointer min-h-11 md:min-h-9">
                      <input type="checkbox" checked={sel.has(p.id)} disabled={busy || !!r?.ok} onChange={() => setSel((x) => { const n = new Set(x); if (n.has(p.id)) n.delete(p.id); else n.add(p.id); return n; })} className="size-5 mt-0.5 accent-eu-navy shrink-0 disabled:opacity-40" />
                      <span className="grid gap-0.5 min-w-0">
                        <span className="font-bold text-eu-ink text-[length:var(--fs-14)] min-w-0 [overflow-wrap:anywhere]">{p.title}</span>
                        <span className="flex flex-wrap gap-x-2 gap-y-0.5 text-eu-muted text-[length:var(--fs-12)] break-all">
                          <span>{p.brand} · {p.sku} · MTRL {p.mtrl}</span>
                          {p.stock != null && <span className={`rounded-md px-1.5 font-semibold ${p.stock > 0 ? "bg-eu-amber/20 text-eu-ink" : "bg-eu-surface text-eu-ink-3"}`}>{p.stock > 0 ? `απόθεμα ${p.stock.toLocaleString("el-GR")}` : "χωρίς απόθεμα"}</span>}
                          {p.webExcluded && <span className="rounded-md bg-eu-surface px-1.5 text-eu-ink-3">ήδη «Εξαίρεση Web»</span>}
                        </span>
                        {r && <span className={`flex gap-1.5 items-start text-[length:var(--fs-13)] ${r.ok ? "text-eu-ink" : "text-eu-red"}`}>{r.ok ? <Check className="size-3.5 text-eu-green shrink-0 mt-0.5" aria-hidden /> : <CircleAlert className="size-3.5 shrink-0 mt-0.5" aria-hidden />}{r.ok ? "Έγινε ανενεργό στο SoftOne (ISACTIVE=0, «Εξαίρεση Web») και έφυγε από το eshop." : r.error}</span>}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
            <div data-help="foreign.missing-action" className="flex flex-wrap items-center justify-end gap-x-3 gap-y-2">
              {lock && <p className="m-0 flex gap-2 items-start text-eu-ink text-[length:var(--fs-13)] max-w-[60ch]"><AlertTriangle className="size-4 text-eu-navy shrink-0 mt-0.5" aria-hidden />{lock}</p>}
              <button type="button" onClick={deactivate} disabled={busy || !!lock || !sel.size} className={`${btn} border-2 border-eu-red/60 text-eu-red hover:bg-eu-red/10`}>{busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <PowerOff className="size-4" aria-hidden />} Ανενεργά σε eshop και SoftOne {sel.size || ""}</button>
            </div>
          </>
        )}
      </section>
      <div><button type="button" className={secondary} onClick={onBack}><ArrowLeft className="size-4" aria-hidden /> Προεπισκόπηση</button></div>
    </>
  );
}
