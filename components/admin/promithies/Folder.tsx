"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import { AlertTriangle, Check, FileSpreadsheet, Loader2, Send, Upload } from "lucide-react";
import { folderAgain, saveManyAction, saveRowAction, sendReadyAction, uploadDelivery } from "@/app/admin/(shell)/promithies/promitheutes/[id]/actions";
import { focusRing } from "@/components/synergaton/ui";
import { NEED_LABEL, type Need } from "@/lib/suppliers/folder-core";
import type { FolderData, FolderRowDTO, Mark } from "@/lib/suppliers/folder";

/**
 * **Ο φάκελος του προμηθευτή σε τρεις στήλες:** τι μας έστειλε | τα προϊόντα του | η γραμμή που διορθώνεις.
 *
 * Η λίστα δεν σβήνεται ποτέ, οπότε ο χειριστής δεν ξαναρχίζει: ρίχνει το επόμενο αρχείο αριστερά, βλέπει δεξιά τι
 * λείπει, το συμπληρώνει εκεί και πατά **ένα** κουμπί. Ό,τι δεν είναι έτοιμο τον περιμένει εδώ.
 */

const num = "tabular-nums";
const btn = `inline-flex items-center justify-center gap-1.5 rounded-lg px-3 min-h-8 font-semibold text-[length:var(--fs-12)] transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${focusRing}`;
const primary = `${btn} bg-eu-navy text-white hover:bg-eu-blue`;
const ghost = `${btn} border border-eu-line bg-white text-eu-ink-2 hover:bg-eu-surface`;
const panel = "grid content-start rounded-xl border border-eu-line bg-white min-w-0";
const head = "flex items-center justify-between gap-2 border-b border-eu-line-2 px-3 py-2";
const h2 = "m-0 font-semibold text-eu-ink text-[length:var(--fs-12)]";
const hint = "text-eu-muted text-[length:var(--fs-10)]";
const label = "m-0 text-eu-muted text-[length:var(--fs-10)]";
const input = `w-full rounded-lg border border-eu-line bg-white px-2 min-h-8 text-eu-ink text-[length:var(--fs-12)] ${focusRing}`;
const el = (d: Date | string) => new Date(d).toLocaleDateString("el-GR", { day: "2-digit", month: "2-digit", timeZone: "Europe/Athens" });
const TONE = { good: "bg-[#e8f4ec] text-eu-green", bad: "bg-[#fdecea] text-[#b3261e]", warn: "bg-[#fdf3e1] text-[#8a5a0f]", mute: "bg-eu-surface-2 text-eu-ink-2" };

/** Κουκκίδα + λέξη: το χρώμα δεν στέκει ποτέ μόνο του. Το «—» δεν είναι λάθος, είναι «δεν έγινε ακόμη». */
function Cell({ m }: { m: Mark }) {
  return (
    <span className="grid justify-items-center gap-0.5">
      <span aria-hidden className={`size-2 rounded-full ${m.ok ? "bg-eu-green" : m.text === "—" ? "bg-eu-line" : "bg-[#b3261e]"}`} />
      <span className={`${num} text-eu-muted text-[length:var(--fs-10)]`}>{m.text}</span>
    </span>
  );
}

export function Folder({ data, canWrite }: { data: FolderData; canWrite: boolean }) {
  const [d, setD] = useState(data);
  const [pick, setPick] = useState<string | null>(d.rows.find((r) => !r.ready)?.id ?? null);
  const [msg, setMsg] = useState<{ tone: "good" | "bad"; text: string } | null>(null);
  const [busy, start] = useTransition();
  const file = useRef<HTMLInputElement>(null);

  const row = d.rows.find((r) => r.id === pick) ?? null;
  const feed = d.feeds.find((f) => f.id === row?.feedId) ?? null;
  const todo = useMemo(() => d.rows.filter((r) => !r.ready), [d.rows]);
  const waiting = Math.max(0, d.counts.open - d.counts.ready);
  // Με άδεια λίστα αναμονής δεν έχει νόημα να ανοίγει σε κενή οθόνη.
  const [view, setView] = useState<"wait" | "ready" | "all">(d.counts.open > d.counts.ready ? "wait" : "all");
  const shown = view === "all" ? d.rows : view === "ready" ? d.rows.filter((r) => r.ready) : todo;

  const reload = async () => { const r = await folderAgain(d.supplier.id); if (!("error" in r)) setD(r); };
  const run = (what: () => Promise<{ error: string } | { text: string }>) => start(async () => {
    setMsg(null);
    const r = await what().catch(() => ({ error: "Η σύνδεση διακόπηκε — ξαναδοκίμασε." }));
    if ("error" in r) { setMsg({ tone: "bad", text: r.error }); return; }
    setMsg({ tone: "good", text: r.text });
    await reload();
  });

  const upload = (f: File) => run(async () => {
    const form = new FormData();
    form.set("file", f);
    const r = await uploadDelivery(d.supplier.id, form);
    if ("error" in r) return r;
    if (r.needsMapping) return { text: `Το ${r.fileName} ανέβηκε με ${r.products} προϊόντα, αλλά οι στήλες του είναι καινούργιες: κάνε μία φορά την αντιστοίχιση στον οδηγό XML και μετά δεν θα ξαναρωτηθείς.` };
    const c = r.run;
    return { text: `${r.fileName}: ${r.products} προϊόντα${c ? ` · ${c.counts.new} νέα, ${c.counts.changed} με αλλαγές, ${c.counts.same} ίδια` : ""}.` };
  });

  const send = () => run(async () => {
    const r = await sendReadyAction(d.supplier.id);
    if ("error" in r) return r;
    return { text: `Μπήκαν στην ουρά ${r.queued} προϊόντα.${r.notChosen ? ` ${r.notChosen} νέα είδη περιμένουν έγκριση στα «Νέα είδη» και δεν μπήκαν.` : ""} Τα υπόλοιπα σε περιμένουν εδώ.` };
  });

  return (
    <div className="grid min-w-0 gap-3 xl:grid-cols-[15rem_minmax(0,1fr)_20rem]">
      {/* ---------- αριστερά: τι μας έστειλε ---------- */}
      <section className={panel} data-help="folder.deliveries">
        <div className={head}><h3 className={h2}>Παραδόσεις</h3><span className={hint}>{d.deliveries.length ? `${d.deliveries.length} αρχεία` : "καμία ακόμη"}</span></div>
        <ul className="m-0 grid list-none gap-0 p-0">
          {d.deliveries.map((x) => (
            <li key={`${x.fileName}-${x.at}`} className="grid gap-0.5 border-b border-eu-line-3 px-3 py-2">
              <span className="truncate font-medium text-eu-ink-2 text-[length:var(--fs-11)]" title={x.fileName}>{x.fileName}</span>
              <span className={`${num} ${hint}`}>{el(x.at)}{x.products ? ` · ${x.products} προϊόντα` : ""}{x.brought.length ? ` · ${x.brought.join(", ")}` : ""}{x.current ? " · τρέχον" : ""}</span>
            </li>
          ))}
          {d.feeds.filter((f) => f.format !== "file").map((f) => (
            <li key={f.id} className="grid gap-0.5 border-b border-eu-line-3 px-3 py-2">
              <span className="font-medium text-eu-ink-2 text-[length:var(--fs-11)]">{f.label}</span>
              <span className={`${num} ${hint}`}>{f.lastRunAt ? `τελευταίο διάβασμα ${el(f.lastRunAt)}` : "δεν έχει τρέξει ακόμη"}</span>
            </li>
          ))}
        </ul>
        {canWrite && (
          <div className="p-3">
            <input ref={file} type="file" accept=".xlsx,.xls,.csv,.txt" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) upload(f); }} />
            <button type="button" className={`${ghost} w-full`} disabled={busy} onClick={() => file.current?.click()}>
              {busy ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Upload className="size-3.5" aria-hidden />}Ανέβασε το επόμενο αρχείο
            </button>
            <p className="m-0 mt-2 text-eu-muted text-[length:var(--fs-10)]">Excel ή CSV. Τις στήλες αυτού του προμηθευτή τις ξέρουμε ήδη — δεν ξαναρωτάμε.</p>
          </div>
        )}
      </section>

      {/* ---------- μέση: τα προϊόντα ---------- */}
      <section className={panel} data-help="folder.list">
        <div className="grid gap-2 border-b border-eu-line-2 px-3 py-2" data-help="folder.send">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="m-0 max-w-[70ch] text-eu-ink-2 text-[length:var(--fs-12)]">
              {d.counts.ready > 0
                ? <><b className={num}>{d.counts.ready.toLocaleString("el-GR")} προϊόντα</b> δεν περιμένουν τίποτα — στείλ&apos; τα τώρα.{waiting ? ` Τα άλλα ${waiting.toLocaleString("el-GR")} θέλουν κάτι από σένα.` : ""}</>
                : d.counts.open === 0 ? "Ο φάκελος είναι καθαρός — τίποτα δεν περιμένει." : d.counts.top ? d.counts.top.text : "Τίποτα δεν είναι έτοιμο για αποστολή."}
            </p>
            {canWrite && d.counts.ready > 0 && <button type="button" className={primary} disabled={busy} onClick={send}>{busy ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Send className="size-3.5" aria-hidden />}Στείλε τα έτοιμα ({d.counts.ready.toLocaleString("el-GR")})</button>}
          </div>
          <div className="flex flex-wrap items-center gap-1">
            {([["wait", `Με περιμένουν (${waiting.toLocaleString("el-GR")})`], ["ready", `Έτοιμα (${d.counts.ready.toLocaleString("el-GR")})`], ["all", "Όλα"]] as const).map(([k, t]) => (
              <button key={k} type="button" onClick={() => setView(k)} className={`rounded-full px-2 py-0.5 text-[length:var(--fs-11)] ${focusRing} ${view === k ? "bg-eu-navy text-white" : "border border-eu-line bg-white text-eu-ink-2 hover:bg-eu-surface"}`}>{t}</button>
            ))}
            <span className={`ml-auto ${num} ${hint}`}>{d.counts.sent.toLocaleString("el-GR")} στάλθηκαν{d.counts.problems ? ` · ${d.counts.problems} με πρόβλημα` : ""}</span>
          </div>
        </div>
        {msg && <p className={`m-0 flex items-start gap-1.5 border-b border-eu-line-3 px-3 py-2 text-[length:var(--fs-11)] ${msg.tone === "bad" ? "text-[#b3261e]" : "text-eu-green"}`}>{msg.tone === "bad" ? <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden /> : <Check className="mt-0.5 size-3.5 shrink-0" aria-hidden />}{msg.text}</p>}
        {shown.length ? (
          <div className="min-w-0 overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr className="border-b border-eu-line-2 text-left text-eu-muted text-[length:var(--fs-10)]">
                  <th scope="col" className="px-2 py-1.5 font-medium">Προϊόν</th>
                  {(["price", "category", "specs", "photos"] as const).map((k) => <th key={k} scope="col" className="w-16 px-2 py-1.5 text-center font-medium">{k === "price" ? "Τιμή" : k === "category" ? "Κατηγορία" : k === "specs" ? "Χαρακτ." : "Φωτο"}</th>)}
                  <th scope="col" className="w-16 px-2 py-1.5 text-center font-medium">SoftOne</th>
                  <th scope="col" className="w-40 px-2 py-1.5 font-medium">Κατάσταση</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.id} onClick={() => setPick(r.id)} className={`cursor-pointer border-b border-eu-line-3 ${r.id === pick ? "bg-eu-chip" : "hover:bg-eu-surface"}`}>
                    <td className="px-2 py-1.5 align-top">
                      <span className="block font-medium text-eu-ink-2 text-[length:var(--fs-12)] leading-tight">{r.name}</span>
                      <span className={`block ${num} ${hint}`}>{r.sku}{r.barcode ? ` · ${r.barcode}` : ""}</span>
                    </td>
                    <td className="px-2 py-1.5 align-top"><Cell m={r.price} /></td>
                    <td className="px-2 py-1.5 align-top"><Cell m={r.category} /></td>
                    <td className="px-2 py-1.5 align-top"><Cell m={r.specs} /></td>
                    <td className="px-2 py-1.5 align-top"><Cell m={r.photos} /></td>
                    <td className="px-2 py-1.5 align-top"><Cell m={r.softone} /></td>
                    <td className="px-2 py-1.5 align-top"><span className={`inline-flex rounded-full px-2 py-0.5 font-semibold text-[length:var(--fs-11)] ${TONE[r.state.tone]}`}>{r.state.label}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="m-0 px-3 py-6 text-center text-eu-ink-3 text-[length:var(--fs-12)]">{view === "wait" && d.counts.ready ? "Τίποτα δεν σε περιμένει — όλα είναι έτοιμα για αποστολή." : view === "ready" ? "Κανένα έτοιμο ακόμη σε αυτή τη λίστα." : d.counts.sent ? "Όλα όσα μας έστειλε έχουν σταλεί. Ρίξε το επόμενο αρχείο αριστερά." : "Ο φάκελος είναι άδειος — ρίξε το πρώτο αρχείο αριστερά."}</p>
        )}
        {d.rows.length < d.counts.open && <p className="m-0 border-t border-eu-line-2 px-3 py-2 text-eu-ink-3 text-[length:var(--fs-11)]">Η λίστα δείχνει τα πρώτα {d.rows.length} από {d.counts.open.toLocaleString("el-GR")} — πρώτα όσα σε περιμένουν. Τα υπόλοιπα φεύγουν με το κουμπί, δεν χρειάζεται να τα δεις ένα-ένα.</p>}
      </section>

      {/* ---------- δεξιά: η γραμμή που διορθώνεις ---------- */}
      {row && feed
        ? <Fix key={row.id} supplierId={d.supplier.id} row={row} others={todo.filter((x) => x.feedId === row.feedId && x.id !== row.id)} choices={feed.categoryChoices} cols={feed.cols} position={`${todo.findIndex((x) => x.id === row.id) + 1 || 1} από ${todo.length || 1}`} canWrite={canWrite} onSaved={async () => { await reload(); setPick(todo.find((x) => x.id !== row.id)?.id ?? null); }} />
        : <section className={panel} data-help="folder.fix"><div className={head}><h3 className={h2}>Διόρθωση</h3></div><p className="m-0 px-3 py-6 text-center text-eu-ink-3 text-[length:var(--fs-12)]">Διάλεξε ένα προϊόν από τη λίστα.</p></section>}
    </div>
  );
}

/** Μία ερώτηση τη φορά: τι λείπει από αυτό το προϊόν, συμπληρώνεται εδώ και η γραμμή φεύγει από τα εκκρεμή. */
function Fix({ supplierId, row, others, choices, cols, position, canWrite, onSaved }: {
  supplierId: string; row: FolderRowDTO; others: FolderRowDTO[]; choices: string[]; cols: { category: string[]; price: string[]; specs: string[] }; position: string; canWrite: boolean; onSaved: () => Promise<void>;
}) {
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [all, setAll] = useState(false);
  const [photos, setPhotos] = useState(row.images.join("\n"));
  const [err, setErr] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const val = (h: string) => draft[h] ?? row.values[h] ?? "";
  const set = (h: string, v: string) => setDraft((p) => ({ ...p, [h]: v }));

  // Ερωτήσεις μόνο για ό,τι εμποδίζει πραγματικά. Χαρακτηριστικά και φωτογραφίες είναι προαιρετικά, μαζεμένα πιο κάτω.
  const block = row.missing.filter((m) => m === "category" || m === "price");
  const soft = row.missing.filter((m) => m === "specs" || m === "photos");
  const ask: { need: Need; header: string }[] = block.flatMap((need) =>
    (cols[need] ?? []).filter((h) => !row.values[h]).slice(0, 2).map((header) => ({ need, header })));
  const extra = soft.includes("specs") ? cols.specs.filter((h) => !row.values[h]).slice(0, 6) : [];

  // Οι γραμμές που λείπει το ίδιο και θα πάρουν την ίδια απάντηση — χωρίς να πατηθούν μία-μία.
  const filled = Object.entries(draft).filter(([, v]) => v.trim());
  const same = filled.length ? others.filter((o) => filled.some(([h]) => !o.values[h])) : [];

  const save = () => start(async () => {
    setErr(null);
    const edits = { ...row.edits };
    for (const [h, v] of filled) edits[h] = v.trim();
    const images = photos.split(/\s*\n\s*/).map((s) => s.trim()).filter(Boolean);
    const r = await saveRowAction(supplierId, row.id, edits, images).catch(() => ({ error: "Η σύνδεση διακόπηκε — ξαναδοκίμασε." }));
    if ("error" in r) { setErr(r.error); return; }
    if (all && same.length) {
      const rows = same.map((o) => ({ id: o.id, images: o.images, edits: { ...o.edits, ...Object.fromEntries(filled.filter(([h]) => !o.values[h]).map(([h, v]) => [h, v.trim()])) } }));
      const m = await saveManyAction(supplierId, rows).catch(() => ({ error: "Οι υπόλοιπες γραμμές δεν σώθηκαν — ξαναδοκίμασε." }));
      if ("error" in m) { setErr(m.error); return; }
    }
    await onSaved();
  });

  return (
    <section className={panel} data-help="folder.fix">
      <div className={head}><h3 className={`${h2} truncate`} title={row.name}>{row.name}</h3><span className={hint}>{position}</span></div>

      {row.s1 && (
        <div className="grid gap-1 border-b border-eu-line-3 bg-eu-surface px-3 py-2">
          <p className="m-0 font-semibold text-eu-ink-2 text-[length:var(--fs-12)]">{row.s1 === "problem" ? "Ο έλεγχος SoftOne δεν το περνά" : "Νέο είδος — θέλει έγκριση"}</p>
          <p className="m-0 text-eu-muted text-[length:var(--fs-10)]">{row.s1 === "problem" ? "Δεν φεύγει με το κουμπί. Ο έλεγχος της πηγής λέει τι φταίει." : "Τα νέα είδη εγκρίνονται μία φορά, στην ίδια οθόνη, και μετά φεύγουν κανονικά."}</p>
          <a href="/admin/catalog/templates/xml" className={`justify-self-start rounded-lg border border-eu-line bg-white px-2 py-1 font-semibold text-eu-navy text-[length:var(--fs-11)] ${focusRing}`}>Άνοιξε τον έλεγχο της πηγής</a>
        </div>
      )}
      <div className="grid gap-1 border-b border-eu-line-3 px-3 py-2">
        <p className={label}>Τι λείπει</p>
        <p className="m-0 text-eu-ink-2 text-[length:var(--fs-12)]">{block.length ? block.map((m) => NEED_LABEL[m]).join(", ") : "τίποτα — μπορεί να φύγει έτσι"}</p>
        {soft.length > 0 && <p className="m-0 text-eu-muted text-[length:var(--fs-10)]">Λείπουν {soft.map((m) => NEED_LABEL[m]).join(" και ")} — δεν εμποδίζουν την αποστολή, μπαίνουν όποτε βρεθούν.</p>}
      </div>

      {row.missing.includes("category") && choices.length > 0 && (
        <div className="grid gap-1 border-b border-eu-line-3 px-3 py-2">
          <p className={label}>Πού πήγαν τα προηγούμενα του ίδιου προμηθευτή</p>
          <div className="flex flex-wrap gap-1">
            {choices.slice(0, 12).map((c) => (
              <button key={c} type="button" onClick={() => cols.category[0] && set(cols.category[0], c)} className={`rounded-full border px-2 py-0.5 text-[length:var(--fs-11)] ${focusRing} ${val(cols.category[0] ?? "") === c ? "border-eu-navy bg-eu-navy text-white" : "border-eu-line bg-white text-eu-ink-2 hover:bg-eu-surface"}`}>{c}</button>
            ))}
          </div>
        </div>
      )}

      {ask.map(({ need, header }) => (
        <label key={header} className="grid gap-1 border-b border-eu-line-3 px-3 py-2">
          <span className={label}>{header} <span className="text-eu-muted">({NEED_LABEL[need]})</span></span>
          <input className={input} value={val(header)} onChange={(e) => set(header, e.target.value)} disabled={!canWrite || busy} />
        </label>
      ))}

      {soft.length > 0 && (
        <details className="border-b border-eu-line-3 px-3 py-2">
          <summary className={`cursor-pointer text-eu-ink-3 text-[length:var(--fs-11)] ${focusRing}`}>Θέλω να συμπληρώσω και τα προαιρετικά</summary>
          <div className="grid gap-2 pt-2">
            {soft.includes("photos") && (
              <label className="grid gap-1">
                <span className={label}>Διευθύνσεις φωτογραφιών — μία ανά γραμμή</span>
                <textarea rows={3} className={`${input} py-1.5`} value={photos} onChange={(e) => setPhotos(e.target.value)} disabled={!canWrite || busy} />
              </label>
            )}
            {extra.map((header) => (
              <label key={header} className="grid gap-1">
                <span className={label}>{header}</span>
                <input className={input} value={val(header)} onChange={(e) => set(header, e.target.value)} disabled={!canWrite || busy} />
              </label>
            ))}
          </div>
        </details>
      )}

      {(["price", "category", "specs"] as const).filter((n) => !row.missing.includes(n)).map((n) => (
        <div key={n} className="grid gap-0.5 border-b border-eu-line-3 px-3 py-2">
          <p className={label}>{NEED_LABEL[n]}</p>
          <p className={`m-0 ${num} text-eu-ink-2 text-[length:var(--fs-12)]`}>{n === "price" ? row.price.text : n === "category" ? (cols.category.map((h) => row.values[h]).find(Boolean) ?? "✓") : `${row.specs.text} τιμές`}</p>
          <p className={`m-0 ${hint}`}>{row.from[n] ? `από ${row.from[n]!.file}, ${el(row.from[n]!.at)}` : "δική σου τιμή ή από τον κατάλογο"}</p>
        </div>
      ))}

      {err && <p className="m-0 flex items-start gap-1.5 px-3 pt-2 text-[#b3261e] text-[length:var(--fs-11)]"><AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />{err}</p>}
      {canWrite && (
        <div className="grid gap-2 p-3">
          {same.length > 0 && (
            <label className="flex items-start gap-2 text-eu-ink-2 text-[length:var(--fs-11)]">
              <input type="checkbox" className="mt-0.5" checked={all} onChange={(e) => setAll(e.target.checked)} disabled={busy} />
              <span>Βάλε την ίδια απάντηση και στα υπόλοιπα <b className={num}>{same.length}</b> που τους λείπει το ίδιο.</span>
            </label>
          )}
          <button type="button" className={primary} disabled={busy} onClick={save}>{busy ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <FileSpreadsheet className="size-3.5" aria-hidden />}{block.length ? "Αποθήκευσε και επόμενο" : "Εντάξει, επόμενο"}</button>
        </div>
      )}
    </section>
  );
}
