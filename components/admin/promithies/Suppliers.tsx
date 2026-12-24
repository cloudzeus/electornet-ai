"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { ChevronDown, Circle, CircleAlert, CircleCheck, Clock, Eye, FileQuestionMark, FolderOpen, History, Inbox, Loader2, MailX, RefreshCw, Search, Trash2, TrendingDown, TrendingUp, type LucideIcon } from "lucide-react";
import { fileDelete, recheck, tabProducts } from "@/app/admin/(shell)/promithies/actions";
import { focusRing, Meter } from "@/components/synergaton/ui";
import { sx } from "@/components/ui/sx";
import type { Via } from "@/lib/suppliers/board";
import type { ItemLine } from "@/lib/suppliers/core";
import type { FileRow, OverviewRow } from "@/lib/suppliers/overview";
import type { Kind, Stage } from "@/lib/suppliers/overview-core";
import { Contacts } from "./Contacts";
import { FileDialog, SourcePreview, type FileView } from "./FileDialog";
import { AskPreview } from "./AskPreview";
import { LinkSupplier, type PickOne } from "./LinkSupplier";
import { SupplierProducts } from "./SupplierProducts";
import { Tag, VIA } from "./ui";

/** Η λίστα «Προμηθευτές»: μία γραμμή ο καθένας· με ένα κλικ, πού κολλάει η εισαγωγή του και ποια προβλήματα έχει. */
const SHOWN = 120;
const plain = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const num = (n: number) => n.toLocaleString("el-GR");
const NEO = "/admin/promithies/neo?gia=";
const tiny = "text-eu-ink-3 text-[length:var(--fs-10)]";
const label = "m-0 mb-1 font-bold text-eu-ink-3 text-[length:var(--fs-10)]";
const pill = `inline-flex min-h-7 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-eu-blue bg-white px-3 font-semibold text-eu-blue text-[length:var(--fs-11)] transition-colors duration-150 hover:bg-eu-chip ${focusRing}`;
const chip = `inline-flex min-h-7 items-center gap-1.5 rounded-lg border px-2.5 font-semibold text-[length:var(--fs-10)] transition-colors duration-150 ${focusRing}`;
const cols = "grid grid-cols-[1.75rem_minmax(0,1fr)_minmax(0,1.15fr)_5.5rem_6.5rem_10rem] items-center gap-x-2.5 px-3";
const STATE = {
  us: { title: "Θέλουν κάτι από εμάς", sub: "ένα βήμα δικό μας σε καθέναν", fill: "bg-[#c9861a]" },
  them: { title: "Περιμένουμε αυτούς", sub: "έχουν αίτημα, θυμίζουμε μόνοι μας", fill: "bg-[#6b83b5]" },
  ok: { title: "Όλα καλά", sub: "δεν χρειάζεται κάτι", fill: "bg-[#3f9a5e]" },
} as const;
type State = keyof typeof STATE;
const NOW: Record<string, [LucideIcon, string, string]> = {
  us: [Inbox, "text-[#c9861a]", "text-eu-ink"], them: [Clock, "text-[#6b83b5]", "text-eu-ink"], ok: [CircleCheck, "text-eu-green", "text-eu-ink"],
  late: [CircleAlert, "text-[#c9861a]", "text-[#8a5a0f]"], bad: [MailX, "text-[#b3261e]", "text-[#b3261e]"],
};
const KIND: Record<Kind, { icon: LucideIcon; box: string; ink: string; fill: string; mark: string }> = {
  done: { icon: CircleCheck, box: "border-eu-line bg-white", ink: "text-eu-green", fill: "bg-[#3f9a5e]", mark: "" },
  now: { icon: Clock, box: "border-[#6b83b5] bg-white", ink: "text-[#4f6696]", fill: "bg-[#6b83b5]", mark: "ΕΙΝΑΙ ΕΔΩ" },
  stuck: { icon: CircleAlert, box: "border-[#b3261e] bg-[#fdecea]", ink: "text-[#b3261e]", fill: "bg-[#b3261e]", mark: "ΚΟΛΛΑΕΙ ΕΔΩ" },
  todo: { icon: Circle, box: "border-eu-line bg-white", ink: "text-eu-muted", fill: "bg-eu-surface-2", mark: "" },
};

/** Μπάρα σε κομμάτια ανάλογα με τα πλήθη (το CSP δεν δέχεται style: κάθε κομμάτι παίρνει δική του κλάση). */
function Split({ parts, text, thick }: { parts: [number, string][]; text: string; thick?: boolean }) {
  return <div role="img" aria-label={text} className={`flex gap-0.5 ${thick ? "h-2" : "h-1.5"}`}>{parts.filter(([n]) => n > 0).map(([n, fill], i) => { const s = sx({ flexGrow: n }); return <span key={i} className={`min-w-1 basis-0 rounded-[3px] ${fill} ${s.className}`}>{s.node}</span>; })}</div>;
}

export function Suppliers({ rows, loose, all, canWrite, canImport, find, dueDay, nonce }: { rows: OverviewRow[]; loose: FileRow[]; all: { id: string; name: string; code: string }[]; canWrite: boolean; canImport: boolean; find: string; /** η προεπιλεγμένη προθεσμία του αιτήματος, για την προεπισκόπηση */ dueDay: string; nonce?: string }) {
  const count = (k: State) => rows.filter((r) => r.state === k).length;
  const [state, setState] = useState<State | "all">(find || !count("us") ? "all" : "us");
  const [via, setVia] = useState<Via | "all">("all");
  const [only, setOnly] = useState(false);
  const [q, setQ] = useState(find);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const toggle = (id: string) => setOpen((was) => { const next = new Set(was); if (!next.delete(id)) next.add(id); return next; });
  const shown = useMemo(() => { const k = plain(q.trim()); return rows.filter((r) => (k ? plain(`${r.name} ${r.brands.join(" ")} ${r.files.map((f) => f.name).join(" ")}`).includes(k) : state === "all" || r.state === state) && (via === "all" || r.via === via) && (!only || r.problems > 0)); }, [rows, q, state, via, only]);
  // αρχεία που δεν δέθηκαν με προμηθευτή: δική μας δουλειά, άρα φαίνονται στο «Θέλουν κάτι από εμάς» και στο «Όλοι»
  const stray = useMemo(() => { const k = plain(q.trim()); return loose.filter((f) => (k ? plain(f.name).includes(k) : state === "all" || state === "us") && (via === "all" || via === "xlsx") && (!only || f.kind === "stuck")); }, [loose, q, state, via, only]);
  const stuck = stray.filter((f) => f.kind === "stuck").length;
  const types = (Object.keys(VIA) as Via[]).filter((v) => rows.some((r) => r.via === v));
  // για το παράθυρο σύνδεσης: κάθε προμηθευτής με τις μάρκες του, όπου τις ξέρουμε
  const pickList = useMemo(() => all.map((s) => ({ ...s, brands: rows.find((r) => r.id === s.id)?.brands ?? [] })), [all, rows]);

  return (
    <>
      <section data-help="suppliers.summary" aria-label="Πού βρισκόμαστε" className="grid gap-2.5 rounded-2xl border border-eu-line bg-white p-3">
        <Split thick parts={(Object.keys(STATE) as State[]).map((k) => [count(k), STATE[k].fill])} text={(Object.keys(STATE) as State[]).map((k) => `${STATE[k].title}: ${count(k)}`).join(", ")} />
        <div className="grid gap-2 @3xl:grid-cols-[repeat(3,minmax(0,1fr))_auto]">
          {(Object.keys(STATE) as State[]).map((k) => (
            <button key={k} type="button" aria-pressed={!q && state === k} onClick={() => { setQ(""); setState(k); }} className={`grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-2.5 rounded-[10px] border px-3 py-1.5 text-left transition-colors duration-150 ${focusRing} ${!q && state === k ? "border-eu-blue bg-eu-chip shadow-[inset_0_0_0_1px_var(--color-eu-blue)]" : "border-eu-line bg-white hover:border-[#b9c4e0]"}`}>
              <span className="row-span-2 flex items-center gap-2 font-bold tabular-nums leading-tight text-eu-ink text-[length:var(--fs-22)]"><span aria-hidden className={`size-2 rounded-[2px] ${STATE[k].fill}`} />{count(k)}</span>
              <span className="font-semibold text-eu-ink text-[length:var(--fs-12)]">{STATE[k].title}</span>
              <span className={tiny}>{STATE[k].sub}</span>
            </button>
          ))}
          <button type="button" aria-pressed={!q && state === "all"} onClick={() => { setQ(""); setState("all"); }} className={`rounded-[10px] border px-3.5 py-1.5 font-semibold text-eu-blue text-[length:var(--fs-11)] transition-colors duration-150 ${focusRing} ${!q && state === "all" ? "border-eu-blue bg-eu-chip" : "border-eu-line bg-white hover:border-[#b9c4e0]"}`}>Όλοι · {rows.length}</button>
        </div>
      </section>

      <section aria-label="Λίστα προμηθευτών" className="rounded-2xl border border-eu-line bg-white">
        <div data-help="suppliers.filter" className="flex flex-wrap items-center justify-between gap-2.5 border-b border-eu-line px-3 py-2.5">
          <h3 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-15)]">{q.trim() ? "Όσοι ταιριάζουν με αυτό που έγραψες" : state === "all" ? "Όλοι οι προμηθευτές" : STATE[state].title}</h3>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" aria-pressed={only} onClick={() => setOnly(!only)} className={`${chip} ${only ? "border-[#b3261e] bg-[#fdecea] text-[#b3261e]" : "border-eu-line bg-white text-eu-ink-3 hover:border-[#b9c4e0]"}`}><CircleAlert className="size-3.5 text-[#b3261e]" aria-hidden />Μόνο με προβλήματα</button>
            {types.length > 1 && (
              <div role="group" aria-label="Πώς μας στέλνει" className="flex overflow-hidden rounded-lg border border-eu-line">
                {(["all", ...types] as const).map((v) => <button key={v} type="button" aria-pressed={via === v} onClick={() => setVia(v)} className={`min-h-7 border-l border-eu-line px-2.5 font-semibold text-[length:var(--fs-10)] first:border-l-0 ${focusRing} ${via === v ? "bg-eu-chip text-eu-blue" : "bg-white text-eu-ink-3 hover:bg-eu-surface"}`}>{v === "all" ? "Όλοι" : VIA[v].tag}</button>)}
              </div>
            )}
            <label className="relative block w-52">
              <span className="sr-only">Αναζήτηση προμηθευτή ή αρχείου</span>
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-eu-muted" aria-hidden />
              <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Όνομα, μάρκα ή αρχείο" autoComplete="off" className={`min-h-7 w-full rounded-lg border border-eu-line bg-white pl-8 pr-2.5 text-eu-ink text-[length:var(--fs-12)] ${focusRing}`} />
            </label>
          </div>
        </div>
        <div aria-hidden className={`${cols} border-b border-eu-line bg-eu-surface py-1.5 font-semibold text-eu-ink-3 text-[length:var(--fs-10)]`}><span /><span>Προμηθευτής</span><span>Τι γίνεται τώρα</span><span>Προβλήματα</span><span>Προϊόντα με κενά</span><span className="justify-self-end">Επόμενο βήμα</span></div>
        {stray.length > 0 && (
          <div data-help="suppliers.loose" className="border-b border-eu-line">
            <div className={`${cols} transition-colors duration-150 ${open.has("loose") ? "bg-eu-surface" : "bg-white hover:bg-eu-surface"}`}>
              <button type="button" aria-expanded={open.has("loose")} onClick={() => toggle("loose")} className={`col-span-5 grid min-h-10 grid-cols-subgrid items-center py-1 text-left ${focusRing}`}>
                <FileQuestionMark className="size-4 text-[#c9861a]" aria-hidden />
                <span className="grid min-w-0"><span className="font-semibold text-eu-ink text-[length:var(--fs-12)]">Αρχεία εισαγωγής χωρίς προμηθευτή</span><span className={`truncate ${tiny}`}>{stray.slice(0, 3).map((f) => f.name).join(", ")}{stray.length > 3 ? "…" : ""}</span></span>
                <span className="flex min-w-0 items-center gap-1.5 text-eu-ink text-[length:var(--fs-11)]"><Inbox className="size-3.5 shrink-0 text-[#c9861a]" aria-hidden /><span className="line-clamp-2 leading-tight">{num(stray.length)} {stray.length === 1 ? "αρχείο ανέβηκε" : "αρχεία ανέβηκαν"} στο Κέντρο εισαγωγής και δεν ξέρουμε ποιανού {stray.length === 1 ? "είναι" : "είναι"}</span></span>
                {stuck > 0 ? <span className="inline-flex items-center gap-1 justify-self-start rounded-full bg-[#fdecea] py-0.5 pl-1.5 pr-2 font-bold tabular-nums text-[#b3261e] text-[length:var(--fs-10)]"><CircleAlert className="size-3" aria-hidden />{num(stuck)}</span> : <span className={tiny}>Κανένα</span>}
                <span />
              </button>
              <span className="justify-self-end"><button type="button" onClick={() => toggle("loose")} className={pill}>Δες τα αρχεία<ChevronDown className={`size-3.5 transition-transform duration-150 motion-reduce:transition-none ${open.has("loose") ? "rotate-180" : ""}`} aria-hidden /></button></span>
            </div>
            {open.has("loose") && (
              <div className="grid gap-1.5 border-t border-eu-line bg-eu-surface py-3 pl-[3.125rem] pr-3">
                <Files files={stray} canImport={canImport} link={canWrite ? pickList : undefined} />
                <p className={`m-0 ${tiny}`}>Μόλις ένα αρχείο φτάσει στην προεπισκόπηση, το σύστημα βλέπει τα είδη του και το βάζει μόνο του στον προμηθευτή του.</p>
              </div>
            )}
          </div>
        )}
        <ul data-help="suppliers.list" className="m-0 list-none p-0">
          {shown.slice(0, SHOWN).map((r) => { const on = open.has(r.id); return (
            <li key={r.id} className="border-t border-eu-line first:border-t-0">
              <div className={`${cols} transition-colors duration-150 ${on ? "bg-eu-surface" : "bg-white hover:bg-eu-surface"}`}>
                <button type="button" aria-expanded={on} onClick={() => toggle(r.id)} className={`col-span-5 grid min-h-10 grid-cols-subgrid items-center py-1 text-left ${focusRing}`}>
                  <Tag via={r.via} />
                  <span className="grid min-w-0">
                    <span className={on ? "break-words" : "truncate"} title={r.name}><span className="font-semibold text-eu-ink text-[length:var(--fs-12)]">{r.name}</span>{r.brands.length > 0 && <span className={tiny}> {r.brands.slice(0, 3).join(", ")}{r.brands.length > 3 ? "…" : ""}</span>}</span>
                    {r.under && <span className={`${on ? "break-words" : "truncate"} tabular-nums ${tiny}`} title={r.under}>{r.under}</span>}
                  </span>
                  <Now row={r} />
                  {r.problems > 0 ? <span className="inline-flex items-center gap-1 justify-self-start rounded-full bg-[#fdecea] py-0.5 pl-1.5 pr-2 font-bold tabular-nums text-[#b3261e] text-[length:var(--fs-10)]"><CircleAlert className="size-3" aria-hidden />{num(r.problems)}</span> : <span className={tiny}>Κανένα</span>}
                  {r.gap == null ? <span className={tiny}>{r.hasFeed ? "Κανένα στο site" : "Χωρίς προϊόντα"}</span> : r.gap === 0 ? <span className={tiny}>Πλήρη και τα {num(r.total)}</span> : <span className="grid gap-1"><span className={`tabular-nums ${tiny}`}><b className="text-eu-ink">{num(r.gap)}</b> από {num(r.total)}</span><Meter size="sm" tone="warn" value={r.gap} max={r.total} label={`${r.gap} από ${r.total} προϊόντα έχουν κενά`} /></span>}
                </button>
                <span className="justify-self-end">
                  {!r.act ? <span className={`inline-flex items-center gap-1 ${tiny}`}><CircleCheck className="size-3.5 text-eu-green" aria-hidden />Τίποτα να κάνεις</span>
                    : r.act.href ? <Act href={r.act.href} label={r.act.label} supplier={r.name} dueDay={dueDay} nonce={nonce} className={pill} />
                    : <button type="button" onClick={() => setOpen((was) => new Set(was).add(r.id))} className={pill}>{r.act.label}<ChevronDown className="size-3.5" aria-hidden /></button>}
                </span>
              </div>
              {on && <Detail row={r} canWrite={canWrite} canImport={canImport} dueDay={dueDay} nonce={nonce} />}
            </li>
          ); })}
          {!shown.length && !stray.length && <li className="px-3 py-4 text-eu-ink-3 text-[length:var(--fs-12)]">Κανένας προμηθευτής εδώ με αυτά τα φίλτρα.</li>}
        </ul>
        <p className={`m-0 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-eu-line px-3 py-2 ${tiny}`}>
          {types.map((v) => <span key={v} className="inline-flex items-center gap-1.5"><Tag via={v} />{VIA[v].text}</span>)}
          {shown.length > SHOWN && <span>Βλέπεις τους πρώτους {SHOWN} από {shown.length}. Γράψε όνομα στην αναζήτηση.</span>}
        </p>
      </section>
    </>
  );
}

function Now({ row }: { row: OverviewRow }) {
  const [Icon, icon, ink] = NOW[row.tone ?? row.state];
  return <span className={`flex min-w-0 items-center gap-1.5 text-[length:var(--fs-11)] ${ink}`}><Icon className={`size-3.5 shrink-0 ${icon}`} aria-hidden /><span className="line-clamp-2 leading-tight">{row.now}</span></span>;
}

function Stages({ flow }: { flow: Stage[] }) {
  return (
    <ol className="m-0 grid list-none auto-cols-fr grid-flow-col gap-1.5 p-0">
      {flow.map((s) => { const k = KIND[s.kind], Icon = k.icon; return (
        <li key={s.label} className={`grid content-start gap-px rounded-lg border px-2.5 py-1.5 ${k.box}`}>
          <span className={`flex items-center gap-1 font-semibold text-[length:var(--fs-10)] ${s.kind === "stuck" ? k.ink : "text-eu-ink-3"}`}><Icon className={`size-3 shrink-0 ${k.ink}`} aria-hidden />{s.label}</span>
          <b className={`tabular-nums text-[length:var(--fs-13)] ${s.kind === "stuck" ? k.ink : s.kind === "todo" ? "font-medium text-eu-muted" : "text-eu-ink"}`}>{s.value || "—"}</b>
          {k.mark && <span className={`font-bold tracking-wide text-[length:var(--fs-8)] ${k.ink}`}>{k.mark}</span>}
        </li>
      ); })}
    </ol>
  );
}

type Tab = "now" | "items" | "files";
type Items = { lines: (ItemLine & { id: string })[]; total: number };

function Detail({ row, canWrite, canImport, dueDay, nonce }: { row: OverviewRow; canWrite: boolean; canImport: boolean; dueDay: string; nonce?: string }) {
  const [seen, setSeen] = useState<Set<string>>(new Set());
  // οι δύο νέες καρτέλες φορτώνουν στο κλικ: η λίστα έχει δεκάδες προμηθευτές και ο κατάλογος του καθενός είναι δικό του ερώτημα
  const [tab, setTab] = useState<Tab>("now");
  const [items, setItems] = useState<Items | null>(null);
  const [, load] = useTransition();
  const open = (t: Tab) => {
    setTab(t);
    if (t === "items" && !items) load(async () => setItems(await tabProducts(row.id).catch(() => ({ lines: [], total: 0 }))));
  };
  const tabBtn = (t: Tab, text: string, n?: number) => (
    <button type="button" role="tab" aria-selected={tab === t} onClick={() => open(t)}
      className={`-mb-px inline-flex min-h-7 items-center gap-1.5 border-b-2 px-2.5 font-bold text-[length:var(--fs-11)] ${focusRing} ${tab === t ? "border-eu-navy text-eu-navy" : "border-transparent text-eu-ink-3 hover:text-eu-ink"}`}>
      {text}{n != null && n > 0 && <span className="inline-grid min-w-4 place-items-center rounded-full bg-eu-surface-2 px-1 font-bold text-eu-ink-2 text-[length:var(--fs-10)]">{num(n)}</span>}
    </button>
  );
  return (
    <div className="grid gap-3 border-t border-eu-line bg-eu-surface py-3 pl-[3.125rem] pr-3">
      <div className="flex flex-wrap items-end justify-between gap-2 border-b border-eu-line">
        <div role="tablist" aria-label="Τι βλέπεις για τον προμηθευτή" className="flex flex-wrap gap-1">
          {tabBtn("now", "Τι γίνεται τώρα")}
          {tabBtn("items", "Προϊόντα", row.gap ?? 0)}
          {tabBtn("files", "Αρχεία", row.files.length)}
        </div>
        {/* Ο φάκελός του: ό,τι μας στέλνει σε μία λίστα που δεν σβήνεται, με ένα κουμπί αποστολής. */}
        <Link href={`/admin/promithies/promitheutes/${row.id}`} data-help="suppliers.folder" className={`${pill} mb-1 min-h-7 border-eu-navy font-semibold text-eu-navy`}><FolderOpen className="size-3.5" aria-hidden />Ο φάκελός του</Link>
      </div>
      {tab === "items" && <div data-help="suppliers.tab-items"><SupplierProducts data={items} canImport={canImport} /></div>}
      {tab === "files" && (
        <div data-help="suppliers.tab-files" className="grid gap-2">
          {row.files.length > 0 ? <Files files={row.files} canImport={canImport} requestId={row.requestId} /> : <p className={`m-0 ${tiny}`}>Δεν έχουμε αρχείο του στο Κέντρο εισαγωγής.</p>}
          <div className="flex flex-wrap items-center gap-2">
            {canImport && <Link href="/admin/catalog/templates/import" className={`${pill} min-h-7`}>Ανέβασε αρχείο στο Κέντρο εισαγωγής</Link>}
            {row.requestId && <Link href={`/admin/promithies/${row.requestId}`} className={`${pill} min-h-7 border-eu-line text-eu-ink-2`}>Αρχείο που μας έστειλε → στο αίτημά του</Link>}
          </div>
          <p className={`m-0 ${tiny}`}>Το «Συνέχισε» κάθε αρχείου ανοίγει το Κέντρο εισαγωγής εκεί που σταμάτησε — δεν ξαναρχίζει από την αρχή. Το Κέντρο προτείνει μόνο του στήλες, κατηγορίες και χαρακτηριστικά με AI.</p>
        </div>
      )}
      <div hidden={tab !== "now"} className="grid gap-3">
      <div data-help="suppliers.stages">
        <p className={label}>Πού κολλάει η εισαγωγή</p>
        {row.split && row.split.length > 0 && <div className="mb-1.5"><Split parts={row.split.map(([n, k]) => [n, KIND[k].fill])} text={row.flow.map((s) => `${s.label} ${s.value}`).join(", ")} /></div>}
        <Stages flow={row.flow} />
      </div>
      <div className="grid items-start gap-4 @4xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div data-help="suppliers.problems">
          <p className={label}>Προβλήματα{row.problems > 0 && ` · ${num(row.problems)}`}</p>
          <ul className="m-0 list-none overflow-hidden rounded-lg border border-eu-line bg-white p-0">
            {row.probs.map((p) => { const on = seen.has(p.key); return (
              <li key={p.key} className="border-t border-eu-line first:border-t-0">
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 pr-2">
                  <button type="button" aria-expanded={on} disabled={!p.rows.length} onClick={() => setSeen((was) => { const next = new Set(was); if (!next.delete(p.key)) next.add(p.key); return next; })} className={`grid min-h-8 grid-cols-[2.75rem_minmax(0,1fr)_auto] items-center gap-2 py-1 pl-2.5 text-left text-[length:var(--fs-11)] enabled:hover:bg-eu-surface ${focusRing}`}>
                    <b className="tabular-nums text-[#b3261e] text-[length:var(--fs-13)]">{num(p.n)}</b><span className="text-eu-ink">{p.text}</span>{p.rows.length > 0 && <ChevronDown className={`size-3.5 text-eu-muted transition-transform duration-150 motion-reduce:transition-none ${on ? "rotate-180" : ""}`} aria-hidden />}
                  </button>
                  {p.act?.href && <Act href={p.act.href} label={p.act.label} supplier={row.name} dueDay={dueDay} nonce={nonce} className={`${pill} min-h-6 px-2.5 text-[length:var(--fs-10)]`} />}
                </div>
                {on && (
                  <ul className="m-0 grid list-none gap-0.5 pb-2 pl-[3.875rem] pr-2.5">
                    {p.rows.map((x, i) => <li key={i} className={`grid grid-cols-[6.5rem_minmax(0,1fr)] gap-2 ${tiny}`}><span className="truncate tabular-nums text-eu-ink">{x[0]}</span><span>{[x[1], x[2]].filter(Boolean).join(" · ")}</span></li>)}
                    {p.n > p.rows.length && p.act?.href && <li className={tiny}>Τα πρώτα {p.rows.length} από {num(p.n)}. <Link href={p.act.href} className={`font-semibold text-eu-blue underline underline-offset-2 ${focusRing}`}>Δες και τα υπόλοιπα</Link></li>}
                  </ul>
                )}
              </li>
            ); })}
            {!row.probs.length && <li className="flex items-center gap-1.5 px-2.5 py-2 text-eu-ink-3 text-[length:var(--fs-11)]"><CircleCheck className="size-3.5 text-eu-green" aria-hidden />Κανένα πρόβλημα.</li>}
          </ul>
          <Recheck row={row} canWrite={canWrite} canImport={canImport} />
        </div>
        <div className="grid gap-2.5">
          <div data-help="suppliers.contacts"><p className={label}>Επαφές{row.phone ? ` · ${row.phone}` : ""}</p><Contacts supplierId={row.id} contacts={row.contacts} canWrite={canWrite} /></div>
          <div><p className={label}>Πώς μας στέλνει</p><p className="m-0 text-eu-ink text-[length:var(--fs-11)]">{row.link}</p>{row.feedId && <SourceEye feedId={row.feedId} via={row.via} name={row.name} />}</div>
          <div><p className={label}>Ιστορικό</p><p className="m-0 text-eu-ink text-[length:var(--fs-11)]">{row.requestId ? <Link href={`/admin/promithies/${row.requestId}`} className={`font-semibold text-eu-blue underline underline-offset-2 ${focusRing}`}>{row.history}</Link> : row.history}</p></div>
        </div>
      </div>
      </div>
    </div>
  );
}

/** «Δες τι μας στέλνει»: η ίδια η πηγή ενός προμηθευτή που στέλνει μόνος του, χωρίς να χρειαστεί να ανοίξει ο οδηγός. */
function SourceEye({ feedId, via, name }: { feedId: string; via: Via; name: string }) {
  const [open, setOpen] = useState(false);
  const what = via === "pim" ? "Keyvoto PIM" : "XML feed";
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={`mt-1 inline-flex items-center gap-1 font-semibold text-eu-blue text-[length:var(--fs-11)] underline-offset-2 hover:underline ${focusRing}`}><Eye className="size-3.5" aria-hidden />Δες τι μας στέλνει</button>
      {open && <SourcePreview feedId={feedId} title={`${what} · ${name}`} sub="Η πηγή όπως τη διαβάζουμε, χωρίς τίποτα δικό μας πάνω της" onClose={() => setOpen(false)} />}
    </>
  );
}

/**
 * Τα αρχεία του Κέντρου εισαγωγής: ποιο, πότε και από ποιον, σε ποιο από τα έξι βήματα έμεινε και τι το προχωρά.
 * `link`: οι προμηθευτές προς επιλογή· όταν δίνονται, κάθε γραμμή έχει ενέργειες για να δεθεί το αρχείο με έναν.
 */
function Files({ files, canImport, link, requestId }: { files: FileRow[]; canImport: boolean; link?: PickOne[]; requestId?: string | null }) {
  // το παράθυρο ανοίγει με το όνομα του αρχείου: μετά από «αγνόησε» η λίστα ξαναφορτώνει και το ίδιο αρχείο μένει ανοιχτό
  const router = useRouter();
  const [sel, setSel] = useState<{ name: string; view: FileView } | null>(null), file = sel && files.find((f) => f.name === sel.name);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null), [ask, setAsk] = useState<string | null>(null), [busy, start] = useTransition();
  // η διαγραφή δεν γυρίζει πίσω: ρωτάμε σε πλατιά γραμμή κάτω από τη λίστα· ό,τι έχει ήδη γραφτεί σε είδη το αρνείται ο server
  const drop = (name: string) => start(async () => {
    setAsk(null); setMsg(null);
    const r = await fileDelete(name).catch(() => ({ ok: false as const, error: "Δεν έγινε. Δοκίμασε ξανά." }));
    setMsg(r.ok ? { ok: true, text: r.text } : { ok: false, text: r.error });
    if (r.ok) router.refresh();
  });
  const icon = `grid size-6 shrink-0 place-items-center rounded-full border border-eu-line bg-white text-eu-ink-2 transition-colors duration-150 hover:border-eu-blue hover:text-eu-blue ${focusRing}`;
  return (
    <div className="grid gap-1.5">
    <ul className="m-0 list-none overflow-hidden rounded-lg border border-eu-line bg-white p-0">
      {files.map((f) => { const k = KIND[f.kind], Icon = k.icon; return (
        <li key={f.key} className={`grid min-h-9 items-center gap-3 border-t border-eu-line px-2.5 py-1 first:border-t-0 ${link ? "grid-cols-[minmax(0,1.15fr)_5.5rem_minmax(0,1.5fr)_18.5rem]" : "grid-cols-[minmax(0,1.15fr)_5.5rem_minmax(0,1.5fr)_12rem]"}`}>
          <span className="grid min-w-0">
            <span className="flex min-w-0 items-center gap-1.5"><span className={`inline-grid h-3.5 min-w-7 shrink-0 place-items-center rounded-[3px] px-1 font-bold leading-none tracking-wide text-[length:var(--fs-8)] ${f.ext === "CSV" ? "bg-eu-surface-2 text-eu-ink-2" : VIA.xlsx.color}`}>{f.ext}</span><span className="truncate font-semibold text-eu-ink text-[length:var(--fs-11)]" title={f.name}>{f.name}</span></span>
            <span className={`truncate ${tiny}`} title={f.meta}>{f.meta}</span>
          </span>
          <Split parts={f.bar.map((b) => [1, b === "todo" ? "bg-eu-line" : KIND[b].fill])} text={`Βήμα ${f.bar.filter((b) => b === "done").length} από ${f.bar.length}`} />
          <span className={`flex min-w-0 items-center gap-1.5 text-[length:var(--fs-11)] ${k.ink}`}><Icon className="size-3.5 shrink-0" aria-hidden /><span className="line-clamp-2 leading-tight text-eu-ink">{f.text}</span></span>
          {/* σταθερές στήλες: το μάτι, το «Ιστορικό» και το «Συνέχισε» πέφτουν το ένα κάτω από το άλλο σε όλες τις γραμμές */}
          <span className={`grid items-center justify-end gap-1.5 ${link ? "grid-cols-[1.5rem_auto_4.75rem_auto]" : "grid-cols-[1.5rem_auto_4.75rem]"}`}>
            {f.ref.jobId || f.ref.draftId ? <button type="button" title="Δες το αρχείο όπως μας ήρθε, και ένα προϊόν όπως βγαίνει από αυτό" aria-label={`Δες το αρχείο ${f.name}`} onClick={() => setSel({ name: f.name, view: "raw" })} className={icon}><Eye className="size-3.5" aria-hidden /></button> : <span />}
            <button type="button" onClick={() => setSel({ name: f.name, view: "history" })} className={`${pill} min-h-6 gap-1 border-eu-line px-2 text-eu-ink-2 text-[length:var(--fs-10)]`}><History className="size-3" aria-hidden />Ιστορικό</button>
            {/* ό,τι τελείωσε δεν έχει επόμενο βήμα εδώ: το Κέντρο εισαγωγής ανοίγει από το παράθυρο */}
            {canImport && f.act.href?.includes("/templates/import") ? <Link href={f.act.href} className={`${pill} min-h-6 px-2.5 text-[length:var(--fs-10)]`}>{f.act.label}</Link> : <span />}
            {link && <Actions file={f.name} suppliers={link} canImport={canImport} busy={busy} onDrop={() => { setMsg(null); setAsk(f.name); }} />}
          </span>
        </li>
      ); })}
    </ul>
    {ask && (
      <div role="alertdialog" data-help="suppliers.file-delete" aria-label="Επιβεβαίωση διαγραφής" className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-lg border border-[#b3261e] bg-[#fdecea] px-2.5 py-1.5">
        <p className="m-0 min-w-0 flex-1 text-eu-ink text-[length:var(--fs-11)]"><b className="font-semibold">Να σβηστεί το «{ask}»;</b> Χάνονται το αρχείο και η δουλειά του οδηγού πάνω του, και δεν γυρίζουν πίσω. Κανένα προϊόν δεν αλλάζει.</p>
        <button type="button" autoFocus disabled={busy} onClick={() => drop(ask)} className={`inline-flex min-h-7 items-center gap-1.5 rounded-full bg-[#b3261e] px-3 font-semibold text-white text-[length:var(--fs-11)] hover:bg-[#8f1e18] disabled:opacity-60 ${focusRing}`}>{busy ? <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" aria-hidden /> : <Trash2 className="size-3.5" aria-hidden />}Σβήσε το οριστικά</button>
        <button type="button" disabled={busy} onClick={() => setAsk(null)} className={`${pill} min-h-7`}>Άκυρο</button>
      </div>
    )}
    {msg && <p role="status" className={`m-0 font-semibold text-[length:var(--fs-11)] ${msg.ok ? "text-eu-ink" : "text-[#b3261e]"}`}>{msg.text}</p>}
    {sel && file && <FileDialog key={file.name} file={file} view={sel.view} canImport={canImport} requestId={requestId} onView={(view) => setSel({ name: file.name, view })} onClose={() => setSel(null)} />}
    </div>
  );
}

/** «Έλεγξε ξανά»: ξανατρέχει το XML, τα αρχεία και τις φωτογραφίες του, και δείχνει τα προβλήματα πριν και μετά. */
function Recheck({ row, canWrite, canImport }: { row: OverviewRow; canWrite: boolean; canImport: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [done, setDone] = useState<{ before: number; notes: string[] } | null>(null);
  const name = row.via === "pim" ? "PIM" : "XML", job = canImport ? row.files.find((f) => f.jobId) : undefined, can = row.hasFeed || row.hasFiles || !!job;

  async function go() {
    const before = row.problems, notes = new Set<string>();
    const step = async (text: string, s: Parameters<typeof recheck>[1], jobId?: string) => { setBusy(text); const r = await recheck(row.id, s, jobId).catch(() => ({ text: "Ένα βήμα δεν ολοκληρώθηκε. Δοκίμασε ξανά σε λίγο.", left: 0 })); if (r.text) notes.add(r.text); return r.left; };
    setDone(null);
    if (row.hasFeed) await step(`Διαβάζω ξανά το ${name}…`, "feed");
    if (row.hasFiles) { let left = await step("Ελέγχω ξανά τα αρχεία του…", "files"); for (let i = 0; left > 0 && i < 40; i++) left = await step(`Δοκιμάζω τους συνδέσμους φωτογραφιών, μένουν ${left}…`, "links"); }
    if (job?.jobId) await step(`Υπολογίζω ξανά το «${job.name}»…`, "import", job.jobId);
    await step("Δοκιμάζω αν ανοίγουν οι φωτογραφίες…", "photos");
    router.refresh();
    setBusy(null); setDone({ before, notes: [...notes] });
  }

  const d = done ? row.problems - done.before : 0, max = done ? Math.max(done.before, row.problems, 1) : 1;
  const bar = (n: number, fill: string) => { const s = sx({ transform: `scaleX(${n / max})` }); return <span className="relative block h-1.5 overflow-hidden rounded-full bg-eu-surface-2">{s.node}<span className={`absolute inset-0 origin-left rounded-full ${fill} ${s.className}`} /></span>; };
  return (
    <div data-help="suppliers.recheck" className="mt-2 grid gap-1.5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {canWrite && can && <button type="button" disabled={!!busy} onClick={go} className={`${pill} disabled:cursor-not-allowed disabled:opacity-60`}>{busy ? <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" aria-hidden /> : <RefreshCw className="size-3.5" aria-hidden />}Έλεγξε ξανά</button>}
        <span role="status" className={tiny}>{busy ?? (can ? `Ξανατρέχει ${[row.hasFeed && `το ${name}`, (row.hasFiles || job) && "τα αρχεία του"].filter(Boolean).join(" και ")} και δοκιμάζει τις φωτογραφίες. ${row.checked ? `Τελευταίος έλεγχος ${row.checked}` : "Δεν έχει γίνει ακόμη."}` : "Δεν έχει XML ή αρχεία για έλεγχο ακόμη.")}</span>
      </div>
      {done && !busy && (
        <div className="grid gap-1.5 rounded-lg border border-eu-line bg-white p-2.5">
          <p className={`m-0 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-semibold text-[length:var(--fs-12)] ${d < 0 ? "text-eu-green" : d > 0 ? "text-[#8a5a0f]" : "text-eu-ink"}`}>
            {d < 0 ? <TrendingDown className="size-4" aria-hidden /> : d > 0 ? <TrendingUp className="size-4" aria-hidden /> : <CircleCheck className="size-4 text-eu-green" aria-hidden />}
            {d < 0 ? `${num(-d)} λιγότερα προβλήματα από πριν` : d > 0 ? `Ο έλεγχος βρήκε ${num(d)} ${d === 1 ? "πρόβλημα που δεν φαινόταν" : "προβλήματα που δεν φαίνονταν"} πριν` : row.problems ? "Τα ίδια προβλήματα με πριν" : "Ο έλεγχος δεν βρήκε πρόβλημα"}
          </p>
          <div className={`grid grid-cols-[2.75rem_minmax(0,1fr)_3rem] items-center gap-x-2 gap-y-1 tabular-nums ${tiny}`}>
            <span>Πριν</span>{bar(done.before, "bg-eu-muted")}<b className="text-right text-eu-ink">{num(done.before)}</b>
            <span>Τώρα</span>{bar(row.problems, row.problems > done.before ? "bg-[#c9861a]" : "bg-[#3f9a5e]")}<b className="text-right text-eu-ink">{num(row.problems)}</b>
          </div>
          {done.notes.map((t) => <p key={t} className={`m-0 ${tiny}`}>{t}</p>)}
        </div>
      )}
    </div>
  );
}

/** Οι ενέργειες μιας γραμμής αρχείου, σε λίστα επιλογής: σύνδεση με προμηθευτή και διαγραφή του αρχείου. */
function Actions({ file, suppliers, canImport, onDrop, busy }: { file: string; suppliers: PickOne[]; canImport: boolean; onDrop: () => void; busy: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <select aria-label={`Ενέργειες για το ${file}`} disabled={busy} value="" onChange={(e) => { if (e.target.value === "link") setOpen(true); if (e.target.value === "delete") onDrop(); }} className={`min-h-6 w-[6rem] rounded-lg border border-eu-line bg-white px-1.5 font-semibold text-eu-ink-2 text-[length:var(--fs-10)] disabled:opacity-50 ${focusRing}`}>
        <option value="">Ενέργειες…</option>
        <option value="link">Δώσ’ το σε προμηθευτή…</option>
        {canImport && <option value="delete">Διάγραψε το αρχείο…</option>}
      </select>
      {open && <LinkSupplier file={file} suppliers={suppliers} onClose={() => setOpen(false)} />}
    </>
  );
}

/** Κουμπί επόμενου βήματος: αν είναι αίτημα προς προμηθευτή, δείχνει πρώτα τι θα φύγει· αλλιώς απλός σύνδεσμος. */
function Act({ href, label, supplier, dueDay, nonce, className }: { href: string; label: string; supplier: string; dueDay: string; nonce?: string; className: string }) {
  const id = href.startsWith(NEO) ? href.slice(NEO.length) : null;
  return id ? <AskPreview supplierId={id} supplier={supplier} href={href} label={label} dueDay={dueDay} nonce={nonce} className={className} /> : <Link href={href} className={className}>{label}</Link>;
}
