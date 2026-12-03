import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { can } from "@/lib/rbac/permissions";
import { audit } from "@/lib/rbac/audit";
import ExcelJS from "exceljs";
import { ensureFreshSpecGroups, parseWorkbook, cellText, type SheetMeta } from "@/lib/catalog/supplier-sheet";
import { parseMediaWorkbook, planMedia, applyMedia } from "@/lib/catalog/supplier-media";
import { planImport, applyImport, toPreview, type ImportOptions, type Plan } from "@/lib/catalog/supplier-import";
import { parseWebExcluded } from "@/lib/catalog/foreign-import/ui-core";
import { parseSeen, seenChanged, SEEN_REQUIRED } from "@/lib/data-import";
import { itemWriteEnabled } from "@/lib/softone/item-write";
import { parseEnrich } from "@/lib/catalog/import-hub/enrich-sources";
import { resetCatalogCache } from "@/lib/data/db-catalog";
import { runIdOf } from "@/lib/catalog/import-hub/history";

export const runtime = "nodejs";
export const maxDuration = 300;

/**
 * Εισαγωγή από template προμηθευτή — multipart: `file` (.xlsx), `brandId`, `toSoftone`, `activate`, προαιρετικά `enrich`
 * (JSON `{icecat, eprel}` — «Συμπλήρωση από Icecat και EPREL», απουσία = και τα δύο), `onlyBlank` («Μόνο τα κενά»),
 * `webExcluded` (JSON `{file: keep|hide|show}` — «Εξαίρεση Web» υπαρχόντων), και:
 *   χωρίς `keys`  → σχέδιο: τι θα γίνει σε κάθε γραμμή, ΧΩΡΙΣ καμία εγγραφή
 *   με `keys` (JSON) → εκτελεί αυτές τις γραμμές (η οθόνη στέλνει μικρές παρτίδες για να δείχνει πρόοδο)· με `seen` (JSON
 *   κλειδί → `seenSig`) όποια γραμμή βγαίνει τώρα διαφορετική από την προεπισκόπηση δεν εκτελείται
 */
export async function POST(req: Request) {
  const startedAt = Date.now();
  const session = await auth();
  if (!session?.user || !can(session.user.permissions, "catalog.products.write")) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "Δεν ήρθε αρχείο." }, { status: 400 });
  if (!/\.xlsx$/i.test(file.name)) return NextResponse.json({ error: "Δεκτά μόνο αρχεία .xlsx (τα templates που κατεβάζεις από εδώ)." }, { status: 415 });
  if (file.size > 20 * 1024 * 1024) return NextResponse.json({ error: "Μέγιστο μέγεθος 20 MB." }, { status: 413 });
  const opts: ImportOptions = { brandId: String(form.get("brandId") ?? "") || undefined, toSoftone: form.get("toSoftone") === "1", activate: form.get("activate") === "1", enrich: parseEnrich(form.get("enrich")), noCreate: form.get("noCreate") === "1", onlyBlank: form.get("onlyBlank") === "1" };
  const wx = form.get("webExcluded");
  if (wx) { try { opts.webExcluded = parseWebExcluded(JSON.parse(String(wx))); } catch { return NextResponse.json({ error: "Μη έγκυρη επιλογή «Εξαίρεσης Web»." }, { status: 400 }); } }
  if (form.has("seen")) { opts.seen = parseSeen(form.get("seen")); if (!opts.seen) return NextResponse.json({ error: "Μη έγκυρη προεπισκόπηση — ξανακάνε έλεγχο." }, { status: 400 }); }
  if (opts.toSoftone) {
    if (!can(session.user.permissions, "catalog.sync.run")) return NextResponse.json({ error: "Για εγγραφή στο SoftOne χρειάζεται και το δικαίωμα «Εκτέλεση συγχρονισμού ERP»." }, { status: 403 });
    if (!(await itemWriteEnabled())) return NextResponse.json({ error: "Η εγγραφή στο SoftOne είναι κλειστή (Ρυθμίσεις → SoftOne → Αλλαγές προϊόντων προς SoftOne)." }, { status: 409 });
  }
  try {
    const keysRaw = form.get("keys");
    const buf = await file.arrayBuffer();
    // Αρχείο φωτογραφιών / βίντεο: δικός του έλεγχος και εκτέλεση (δεν αγγίζει στοιχεία ούτε το SoftOne)
    const wb = new ExcelJS.Workbook(); await wb.xlsx.load(buf);
    let meta: SheetMeta | null = null;
    try { meta = JSON.parse(cellText(wb.getWorksheet("_meta")?.getCell("A1").value ?? null) || "null"); } catch { meta = null; }
    if (meta?.kind === "media") {
      const replace = form.get("replace") === "1";
      const m = await parseMediaWorkbook(wb, meta);
      if (!m.rows.length) return NextResponse.json({ error: "Το αρχείο δεν έχει καμία διεύθυνση φωτογραφίας ή βίντεο." }, { status: 422 });
      if (!keysRaw) { const p = await planMedia(m.rows, m.warnings, meta, replace); return NextResponse.json({ ...p, preview: toPreview(p, false) }); }
      // όπως τα στοιχεία: εκτέλεση μόνο πάνω σε προεπισκόπηση που είδε ο χρήστης (η «Αντικατάσταση» κρύβει ό,τι λείπει από το αρχείο)
      const seen = opts.seen;
      if (!seen) return NextResponse.json({ error: SEEN_REQUIRED }, { status: 400 });
      const keys = (JSON.parse(String(keysRaw)) as string[]).slice(0, 3);
      const results = await applyMedia(m.rows, keys, replace, session.user.id, (r) => seenChanged(seen, r.key, toPreview({ kind: "media", rows: [r] } as Plan, false)[0]));
      resetCatalogCache();
      await audit(session.user.id, "catalog.import.media", "Brand", meta.brandId, null, { file: file.name, replace, results: results.map((r) => ({ key: r.key, ok: r.ok, productId: r.productId })) });
      return NextResponse.json({ results });
    }
    if (!keysRaw) await ensureFreshSpecGroups();
    const parsed = await parseWorkbook(buf);
    if (!parsed.rows.length) return NextResponse.json({ error: "Το αρχείο δεν έχει καμία συμπληρωμένη γραμμή σε φύλλο κατηγορίας." }, { status: 422 });
    if (!keysRaw) { const p = await planImport(parsed, opts); return NextResponse.json({ ...p, preview: toPreview(p, opts.toSoftone) }); }
    // εκτέλεση μόνο πάνω σε προεπισκόπηση που είδε ο χρήστης (παλιά σελίδα ή απευθείας POST → άρνηση)
    if (!opts.seen) return NextResponse.json({ error: SEEN_REQUIRED }, { status: 400 });
    const keys = (JSON.parse(String(keysRaw)) as string[]).slice(0, 25);
    // ιστορικό / αναίρεση: οι παρτίδες του ίδιου αρχείου από τον ίδιο χρήστη την ίδια μέρα = μία εκτέλεση
    const results = await applyImport(parsed, { ...opts, startedAt, run: { jobId: runIdOf("tpl", session.user.id, file.name), staffId: session.user.id, fileName: file.name } }, keys);
    resetCatalogCache();
    await audit(session.user.id, "catalog.import.apply", "Brand", parsed.meta?.brandId ?? opts.brandId ?? null, null, { file: file.name, toSoftone: opts.toSoftone, activate: opts.activate, onlyBlank: !!opts.onlyBlank, webExcluded: opts.webExcluded?.file ?? "keep", results: results.map((r) => ({ key: r.key, ok: r.ok, mtrl: r.mtrl, productId: r.productId })) });
    return NextResponse.json({ results });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Η εισαγωγή απέτυχε." }, { status: 500 });
  }
}
