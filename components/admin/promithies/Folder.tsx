"use client";

import { Fragment, useMemo, useRef, useState, useTransition } from "react";
import { AlertTriangle, Check, Download, FileSpreadsheet, Loader2, Send, Sparkles, Upload } from "lucide-react";
import { folderAgain, mapCategoriesAction, pullFeedsAction, mapCategoryAction, suggestCatsAction, saveManyAction, saveRowAction, sendReadyAction, uploadDelivery } from "@/app/admin/(shell)/promithies/promitheutes/[id]/actions";
import { focusRing } from "@/components/synergaton/ui";
import { NEED_LABEL, PILE, type Need, type Pile } from "@/lib/suppliers/folder-core";
import type { FolderData, FolderRowDTO, Mark, StuckCat } from "@/lib/suppliers/folder";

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
/** Σύγκριση διαδρομών χωρίς τόνους, κεφαλαία και κενά γύρω από το «>». */
const norm = (s: string) => s.toLocaleLowerCase("el").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s*>\s*/g, ">").replace(/\s+/g, " ").trim();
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
  // Η οθόνη ανοίγει στον μεγαλύτερο σωρό που ζητά κάτι — εκεί είναι η δουλειά.
  const order = useMemo(() => (Object.entries(d.counts.piles) as [Pile, number][]).filter(([, n]) => n > 0).sort((a, b) => (a[0] === "ready" ? -1 : b[0] === "ready" ? 1 : b[1] - a[1])), [d.counts.piles]);
  const [view, setView] = useState<Pile | "all" | "cats">(order.find(([k]) => k !== "ready" && k !== "busy")?.[0] ?? "all");
  const links = useMemo(() => d.feeds.filter((f) => f.format !== "file"), [d.feeds]);
  const stuck = d.cats.reduce((n, c) => n + c.items, 0);
  const [picks, setPicks] = useState<Record<string, string>>({});
  // Πολλοί προμηθευτές γράφουν ήδη τις δικές μας διαδρομές («Σερβίρισμα > Ποτήρια»): αυτές ταιριάζουν χωρίς ερώτηση.
  const same = useMemo(() => {
    const byPath = new Map(d.catOptions.map((o) => [norm(o.path), o.id]));
    return d.cats.flatMap((c) => { const id = byPath.get(norm(c.value)); return id ? [{ feedId: c.feedId, value: c.value, categoryId: id, items: c.items }] : []; });
  }, [d.cats, d.catOptions]);
  const shown = view === "all" ? d.rows : view === "cats" ? [] : d.rows.filter((r) => r.pile === view);

  const reload = async () => { const r = await folderAgain(d.supplier.id); if (!("error" in r)) setD(r); };
  const run = (what: () => Promise<{ error: string } | { text: string; keep?: boolean }>) => start(async () => {
    setMsg(null);
    const r = await what().catch(() => ({ error: "Η σύνδεση διακόπηκε — ξαναδοκίμασε." }));
    if ("error" in r) { setMsg({ tone: "bad", text: r.error }); return; }
    setMsg({ tone: "good", text: r.text });
    if (!r.keep) await reload();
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

  const small = `${ghost} min-h-7 shrink-0`;
  // Η μία κίνηση κάθε σωρού. Όσοι δεν έχουν κουμπί (τιμή, ουρά) δουλεύονται γραμμή-γραμμή στη δεξιά στήλη.
  const act: Partial<Record<Pile, React.ReactNode>> = {
    ready: <button type="button" data-help="folder.send" className={`${primary} shrink-0`} disabled={busy} onClick={send}>{busy ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Send className="size-3.5" aria-hidden />}Στείλ&apos; τα τώρα</button>,
    category: d.cats.length > 0 ? <button type="button" data-help="folder.cats" className={small} onClick={() => setView(view === "cats" ? "category" : "cats")}>{view === "cats" ? "Πίσω στη λίστα" : `Αντιστοίχισε ${d.cats.length} κατηγορίες`}</button> : undefined,
    new: <a href="/admin/catalog/templates/xml" className={small}>Άνοιξε τα νέα είδη</a>,
    problem: <a href="/admin/catalog/templates/xml" className={small}>Δες τον έλεγχο</a>,
  };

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
          {links.map((f) => (
            <li key={f.id} className="grid gap-0.5 border-b border-eu-line-3 px-3 py-2">
              <span className="font-medium text-eu-ink-2 text-[length:var(--fs-11)]">{f.label}</span>
              <span className={`${num} ${hint}`}>{f.lastRunAt ? `τελευταίο διάβασμα ${el(f.lastRunAt)}` : "δεν έχει τρέξει ακόμη"}</span>
            </li>
          ))}
        </ul>
        {canWrite && (
          <div className="grid gap-2 p-3">
            {links.length > 0 && (
              <button type="button" data-help="folder.pull" className={ghost} disabled={busy} onClick={() => run(async () => {
                const r = await pullFeedsAction(d.supplier.id);
                return "error" in r ? r : { text: r.lines.join(" · ") };
              })}>{busy ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Download className="size-3.5" aria-hidden />}Τράβα τα νέα από {links.length === 1 ? links[0].label : "τις συνδέσεις"}</button>
            )}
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
        <div className="grid gap-2 border-b border-eu-line-2 px-3 py-2" data-help="folder.piles">
          <p className="m-0 max-w-[70ch] text-eu-ink-2 text-[length:var(--fs-12)]">
            {d.counts.open === 0 ? "Ο φάκελος είναι καθαρός — τίποτα δεν περιμένει." : <>Τα <b className={num}>{d.counts.open.toLocaleString("el-GR")}</b> προϊόντα του φακέλου χωρίζονται σε {order.length === 1 ? "έναν σωρό" : `${order.length} σωρούς`}. Κάθε σωρός θέλει μία κίνηση.</>}
          </p>
          <ul className="m-0 grid list-none gap-1 p-0">
            {order.map(([k, n]) => {
              const on = view === k;
              return (
                <li key={k}>
                  <div className={`flex flex-wrap items-center gap-2 rounded-lg border px-2 py-1.5 ${on ? "border-eu-navy bg-eu-chip" : "border-eu-line bg-white"}`}>
                    <button type="button" onClick={() => setView(on ? "all" : k)} className={`flex min-w-0 flex-1 items-baseline gap-2 text-left ${focusRing}`} aria-pressed={on}>
                      <b className={`${num} text-eu-ink text-[length:var(--fs-14)]`}>{n.toLocaleString("el-GR")}</b>
                      <span className="min-w-0">
                        <span className="block font-semibold text-eu-ink-2 text-[length:var(--fs-12)] leading-tight">{PILE[k].title}</span>
                        <span className="block text-eu-muted text-[length:var(--fs-10)]">{PILE[k].what}</span>
                      </span>
                    </button>
                    {canWrite && act[k]}
                  </div>
                </li>
              );
            })}
          </ul>
          <p className={`m-0 ${num} ${hint}`}>{d.counts.sent.toLocaleString("el-GR")} στάλθηκαν ως τώρα{d.counts.problems ? ` · ${d.counts.problems} με πρόβλημα αρχείου` : ""}</p>
        </div>
        {msg && <p className={`m-0 flex items-start gap-1.5 border-b border-eu-line-3 px-3 py-2 text-[length:var(--fs-11)] ${msg.tone === "bad" ? "text-[#b3261e]" : "text-eu-green"}`}>{msg.tone === "bad" ? <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden /> : <Check className="mt-0.5 size-3.5 shrink-0" aria-hidden />}{msg.text}</p>}
        {view === "cats" ? (
          <>
            {canWrite && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-eu-line-3 px-3 py-2">
                <p className="m-0 max-w-[60ch] text-eu-ink-3 text-[length:var(--fs-11)]">{same.length ? <><b className={num}>{same.length}</b> από αυτές είναι γραμμένες ακριβώς όπως δικές μας κατηγορίες — μπαίνουν με ένα κουμπί.</> : "Διάλεξε για καθεμία την πιο κοντινή δική μας κατηγορία — ή άσε το AI να προτείνει και κράτα όσες σε βρίσκουν σύμφωνο. Όποια δεν έχει σωστή αντιστοιχία, άφησέ τη: τα προϊόντα της μένουν εδώ και δεν στέλνονται."}</p>
                <div className="flex flex-wrap gap-2">
                  {same.length > 0 && (
                    <button type="button" className={primary} disabled={busy} onClick={() => run(async () => {
                      const r = await mapCategoriesAction(d.supplier.id, same.map(({ feedId, value, categoryId }) => ({ feedId, value, categoryId })));
                      if ("error" in r) return r;
                      return { text: `Μπήκαν ${r.done} κατηγορίες και ξεκόλλησαν ${same.reduce((n, c) => n + c.items, 0).toLocaleString("el-GR")} προϊόντα.` };
                    })}>{busy ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Check className="size-3.5" aria-hidden />}Ταίριαξε τις {same.length} ίδιες</button>
                  )}
                <button type="button" className={ghost} disabled={busy} onClick={() => run(async () => {
                  const r = await suggestCatsAction(d.supplier.id, d.cats.map((c) => ({ value: c.value, sample: c.sample })));
                  if ("error" in r) return r;
                  setPicks(r.picks);
                  return { text: `Το AI πρότεινε ${Object.keys(r.picks).length} από ${d.cats.length} κατηγορίες (${r.sure} με σιγουριά). Κοίταξέ τες και πάτα «Ξεκόλλα» σε όσες συμφωνείς.`, keep: true };
                })}>{busy ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Sparkles className="size-3.5" aria-hidden />}Πρότεινε με AI και τις {d.cats.length}</button>
                </div>
              </div>
            )}
            <ul className="m-0 grid list-none gap-0 p-0">
              {d.cats.map((c) => <CatRow key={`${c.feedId}|${c.value}`} supplierId={d.supplier.id} cat={c} options={d.catOptions} suggested={picks[c.value] ?? ""} canWrite={canWrite} onDone={reload} />)}
            </ul>
          </>
        ) : shown.length ? (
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
          /* Αρχείο ανεβασμένο χωρίς αντιστοίχιση στηλών δεν δίνει γραμμές: χωρίς αυτό, ο φάκελος έλεγε «άδειος» ενώ το αρχείο ήταν αριστερά. */
          d.counts.open || d.counts.sent || !d.deliveries.length
            ? <p className="m-0 px-3 py-6 text-center text-eu-ink-3 text-[length:var(--fs-12)]">{d.counts.open ? "Αυτός ο σωρός άδειασε — διάλεξε άλλον από πάνω." : d.counts.sent ? "Όλα όσα μας έστειλε έχουν σταλεί. Ρίξε το επόμενο αρχείο αριστερά." : "Ο φάκελος είναι άδειος — ρίξε το πρώτο αρχείο αριστερά."}</p>
            : <div className="grid justify-items-center gap-2 px-3 py-6 text-center">
                <p className="m-0 text-eu-ink text-[length:var(--fs-12)]">Το αρχείο «{d.deliveries[0].fileName}» ανέβηκε, αλλά δεν έχουμε πει ακόμη τι είναι η κάθε στήλη του.</p>
                <p className="m-0 text-eu-ink-3 text-[length:var(--fs-11)]">Γίνεται μία φορά για κάθε προμηθευτή. Μόλις γίνει, τα προϊόντα του εμφανίζονται εδώ και τα επόμενα αρχεία του περνούν χωρίς ερώτηση.</p>
                <a href="/admin/catalog/templates/xml" className={`rounded-lg border border-eu-line bg-white px-2 py-1 font-semibold text-eu-navy text-[length:var(--fs-11)] ${focusRing}`}>Πες τι είναι οι στήλες του →</a>
              </div>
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

/** Μία γραμμή του πίνακα αντιστοίχισης: η κατηγορία του προμηθευτή, πόσα προϊόντα κρατά, και πού τη στέλνουμε. */
function CatRow({ supplierId, cat, options, suggested, canWrite, onDone }: { supplierId: string; cat: StuckCat; options: { id: string; path: string }[]; suggested: string; canWrite: boolean; onDone: () => Promise<void> }) {
  const [own, setPick] = useState("");
  const pick = own || suggested;
  const [err, setErr] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const save = () => start(async () => {
    setErr(null);
    const r = await mapCategoryAction(supplierId, cat.feedId, cat.value, pick).catch(() => ({ error: "Η σύνδεση διακόπηκε — ξαναδοκίμασε." }));
    if ("error" in r) { setErr(r.error); return; }
    await onDone();
  });
  return (
    <li className="grid gap-1 border-b border-eu-line-3 px-3 py-2 md:grid-cols-[minmax(0,1fr)_minmax(0,22rem)_auto] md:items-center">
      <div className="min-w-0">
        <p className="m-0 font-medium text-eu-ink-2 text-[length:var(--fs-12)]">{cat.value}</p>
        <p className={`m-0 ${num} ${hint}`}>{cat.items.toLocaleString("el-GR")} προϊόντα{cat.sample.length ? ` · π.χ. ${cat.sample[0]}` : ""}</p>
      </div>
      <select className={`${input} ${!own && suggested ? "border-eu-navy" : ""}`} value={pick} onChange={(e) => setPick(e.target.value)} disabled={!canWrite || busy}>
        <option value="">Διάλεξε δική μας κατηγορία…</option>
        {options.map((o) => <option key={o.id} value={o.id}>{o.path}</option>)}
      </select>
      <button type="button" className={primary} disabled={!canWrite || busy || !pick} onClick={save}>{busy ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Check className="size-3.5" aria-hidden />}Ξεκόλλα τα {cat.items.toLocaleString("el-GR")}</button>
      {err && <p className="m-0 text-[#b3261e] text-[length:var(--fs-11)] md:col-span-3">{err}</p>}
    </li>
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
  const specList = cols.specs.map((h) => [h, row.values[h] ?? ""] as const).filter(([, v]) => v);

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
          <p className="m-0 text-eu-ink-3 text-[length:var(--fs-11)]">{row.why || (row.s1 === "problem" ? "Δεν φεύγει με το κουμπί. Ο έλεγχος της πηγής λέει τι φταίει." : "Τα νέα είδη εγκρίνονται μία φορά, στην ίδια οθόνη, και μετά φεύγουν κανονικά.")}</p>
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

      {row.images.length > 0 && (
        <div className="grid gap-1 border-b border-eu-line-3 px-3 py-2">
          <p className={label}>Φωτογραφίες ({row.images.length})</p>
          <div className="flex flex-wrap gap-1">
            {row.images.slice(0, 6).map((u) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={u} src={u} alt="" className="size-12 rounded border border-eu-line object-contain" loading="lazy" />
            ))}
          </div>
        </div>
      )}

      {specList.length > 0 && (
        <div className="grid gap-1 border-b border-eu-line-3 px-3 py-2">
          <p className={label}>Χαρακτηριστικά από το αρχείο ({specList.length})</p>
          <dl className="m-0 grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-x-2 gap-y-0.5">
            {specList.slice(0, 10).map(([h, v]) => (
              <Fragment key={h}>
                <dt className="truncate text-eu-muted text-[length:var(--fs-10)]" title={h}>{h}</dt>
                <dd className="m-0 truncate text-eu-ink-2 text-[length:var(--fs-11)]" title={v}>{v}</dd>
              </Fragment>
            ))}
          </dl>
        </div>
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
