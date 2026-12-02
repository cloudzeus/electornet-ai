import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { can } from "@/lib/rbac/permissions";
import { UserError, mediaRows } from "@/lib/catalog/foreign-import/core";
import { ensureFreshSpecGroups } from "@/lib/catalog/supplier-sheet";
import { readWorkbook, autosaveMapping } from "@/lib/catalog/foreign-import/read";
import { planForeign, assertConfigIds } from "@/lib/catalog/foreign-import/server";
import { rememberCategories } from "@/lib/catalog/import-hub/category-memory";
import { parseConfig, parsePrice, parseWebExcluded, PREVIEW_ROWS } from "@/lib/catalog/foreign-import/ui-core";
import { normPolicy } from "@/lib/catalog/xml-import/policy-core";
import { parseEnrich } from "@/lib/catalog/import-hub/enrich-sources";

const rawJson = (v: FormDataEntryValue | null): unknown => { try { return JSON.parse(String(v ?? "null")); } catch { return null; } };
export const runtime = "nodejs";
const MAX_BODY = 16 * 1024 * 1024, MAX_FILE = 15 * 1024 * 1024;
const TOO_BIG = "Το αρχείο ξεπερνά τα 15 MB.";
export const maxDuration = 300;

/**
 * Εισαγωγή από ξένο Excel — βήμα 4, προεπισκόπηση (multipart: `file`, `sheet`, `headerRow`, `config` JSON, προαιρετικά
 * `saveAs` / `mappingId`). Ξαναδιαβάζει το αρχείο (ο browser το κρατά), αποθηκεύει την αντιστοίχιση μαζί με τις επιλογές τιμής και
 * φτιάχνει το σχέδιο (ImportJob «draft»). Καμία εγγραφή σε SoftOne ή κατάστημα — η εκτέλεση είναι Server Action σε παρτίδες.
 */
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user || !can(session.user.permissions, "catalog.products.write")) return NextResponse.json({ error: "Δεν έχεις δικαίωμα εισαγωγής προϊόντων." }, { status: 403 });
  // Όριο πριν διαβαστεί το σώμα στη μνήμη (αρχείο 15 MB + πεδία)
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY) return NextResponse.json({ error: TOO_BIG }, { status: 413 });
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!form || !(file instanceof File)) return NextResponse.json({ error: "Δεν ήρθε αρχείο." }, { status: 400 });
  if (file.size > MAX_FILE) return NextResponse.json({ error: TOO_BIG }, { status: 413 });
  try {
    const sheetName = String(form.get("sheet") ?? "");
    const headerRow = Number(form.get("headerRow"));
    if (!Number.isInteger(headerRow) || headerRow < 0 || headerRow >= PREVIEW_ROWS) throw new UserError("Η γραμμή επικεφαλίδας πρέπει να είναι μία από τις πρώτες 40.");
    let raw: unknown;
    try { raw = JSON.parse(String(form.get("config") ?? "")); } catch { throw new UserError("Μη έγκυρη αντιστοίχιση στηλών."); }
    const config = parseConfig(raw);
    if (!Object.keys(config.columns).length) throw new UserError("Δεν αντιστοιχίστηκε καμία στήλη.");
    // Μάρκες/κατηγορίες της αντιστοίχισης πρέπει να υπάρχουν (αλλιώς θα κατέληγαν σε PendingItem με άκυρο id)
    await assertConfigIds(config);

    const { sheets } = await readWorkbook(await file.arrayBuffer(), file.name);
    const sheet = sheets.find((s) => s.name === sheetName);
    if (!sheet) throw new UserError("Το φύλλο δεν βρέθηκε στο αρχείο.");
    const headers = sheet.matrix[headerRow] ?? [];
    let mappingId = String(form.get("mappingId") ?? "") || null;
    const saveAs = String(form.get("saveAs") ?? "").trim();
    if (saveAs.length > 80) throw new UserError("Το όνομα της αντιστοίχισης έχει έως 80 χαρακτήρες.");
    // Πώς βγαίνει η τιμή (βήμα 3): λάθος ή απουσία → οι προεπιλογές, όπως πριν (κόστος × κανόνας, χωρίς ΦΠΑ στο αρχείο)
    let price: unknown = null;
    try { price = JSON.parse(String(form.get("opts") ?? "null")); } catch { price = null; }
    // Η αντιστοίχιση και οι επιλογές τιμής αποθηκεύονται πάντα· αρχείο χωρίς κείμενα επικεφαλίδας δεν μπλοκάρει την προεπισκόπηση
    try { mappingId = (await autosaveMapping(saveAs, file.name, headers, config, session.user.id, parsePrice(price))).id; }
    catch (e) { if (saveAs || !(e instanceof UserError)) throw e; }
    await ensureFreshSpecGroups();
    const pm = (price as { priceMode?: unknown } | null)?.priceMode;
    // «Συμπλήρωση από Icecat και EPREL» (JSON `{icecat, eprel}`): απουσία = και τα δύο
    const opts = { policy: normPolicy(price), priceMode: pm === "retail" ? ("retail" as const) : ("cost" as const), enrich: parseEnrich(form.get("enrich")), webExcluded: parseWebExcluded(rawJson(form.get("webExcluded"))), noCreate: form.get("noCreate") === "1" };
    // Προαιρετικό δεύτερο αρχείο μόνο με φωτογραφίες / βίντεο: δένει με τις γραμμές από τον κωδικό, το barcode ή το MTRL
    const mediaFile = form.get("mediaFile");
    let extraMedia: ReturnType<typeof mediaRows> | undefined;
    if (mediaFile instanceof File) {
      extraMedia = mediaRows((await readWorkbook(await mediaFile.arrayBuffer(), mediaFile.name)).sheets.map((s) => s.matrix));
      if (!extraMedia.length) throw new UserError(`Στο «${mediaFile.name}» δεν βρήκα φωτογραφίες: χρειάζεται στήλη-κλειδί (κωδικός, barcode ή MTRL) και στήλες με διευθύνσεις φωτογραφιών / βίντεο (π.χ. «Φωτογραφία 1»).`);
    }
    const plan = await planForeign({ fileName: file.name, sheet: sheet.matrix, headerRow, config, mappingId, opts, extraMedia }, session.user.id);
    // Στην προεπισκόπηση ο χρήστης έχει ήδη δει το βήμα 3: οι τιμές κατηγορίας που αντιστοίχισε γίνονται μνήμη (μία φορά, μη μηδενικές)
    await rememberCategories(Object.fromEntries(Object.entries(config.categoryMap ?? {}).filter(([, v]) => v)));
    return NextResponse.json({ ...plan, mappingId });
  } catch (e) {
    // Μόνο τα δικά μας ελληνικά μηνύματα φτάνουν στον χρήστη· τα υπόλοιπα (βάση, βιβλιοθήκες) μένουν στο log
    if (e instanceof UserError) return NextResponse.json({ error: e.message }, { status: 422 });
    console.error("[foreign-import/plan]", e);
    return NextResponse.json({ error: "Κάτι πήγε στραβά στην προεπισκόπηση του αρχείου." }, { status: 500 });
  }
}
