"use client";

import { useCallback, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Check, Plus, Trash2, Download, ShieldAlert, RefreshCw, Link2, Search, Printer, Pin, Pencil, Building2, GitBranch } from "lucide-react";
import { CustomerActions, ToastBar, type Toast } from "./CustomerActions";
import { CustomerOverviewTab } from "./CustomerOverview";
import { OrderStatusBadge } from "@/components/admin/orders/ui";
import { FULFILMENT, type Fulfilment } from "@/lib/orders/model";
import { SoftonePanel } from "@/components/admin/orders/chain/OrderTabs";
import { regeocodeAddress, sendPasswordReset, saveCustomer, saveAddress, deleteAddress, setConsent, addNote, addLoyalty, saveDevice, updateTicket, createTicket, erpPush, erpPull, erpSearch, erpLink, gdprExport, gdprAnonymise, purchaseChainAction, type CustomerInput, type AddressInput } from "@/app/admin/(shell)/customers/actions";
import { B2bPanel, type B2bInfo } from "./B2bPanel";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;
const TABS = [["overview", "Επισκόπηση"], ["profile", "Προφίλ"], ["addresses", "Διευθύνσεις"], ["orders", "Παραγγελίες"], ["devices", "Συσκευές & εγγυήσεις"], ["service", "Service"], ["consents", "Συναινέσεις"], ["logins", "Συνδέσεις"], ["loyalty", "Πόντοι"], ["wishlist", "Αγαπημένα"], ["notes", "Σημειώσεις"], ["erp", "SoftOne"], ["gdpr", "GDPR"]] as const;
/** Οι 13 ενότητες σε 9 περιοχές· όσες έχουν πάνω από μία σελίδα δείχνουν δεύτερη σειρά. */
const GROUPS: { k: string; t: string; tabs: string[] }[] = [
  { k: "overview", t: "Επισκόπηση", tabs: ["overview"] },
  { k: "data", t: "Στοιχεία", tabs: ["profile", "addresses"] },
  { k: "orders", t: "Αγορές", tabs: ["orders"] },
  { k: "devices", t: "Συσκευές & εγγυήσεις", tabs: ["devices"] },
  { k: "service", t: "Service", tabs: ["service"] },
  { k: "comms", t: "Επικοινωνία", tabs: ["consents", "notes", "logins"] },
  { k: "loyalty", t: "Πόντοι & αγαπημένα", tabs: ["loyalty", "wishlist"] },
  { k: "erp", t: "SoftOne", tabs: ["erp"] },
  { k: "gdpr", t: "GDPR", tabs: ["gdpr"] },
];
const CONSENT_TOPICS: { topic: string; label: string; channels: string[] }[] = [
  { topic: "newsletter", label: "Newsletter", channels: ["email"] },
  { topic: "offers", label: "Προσφορές & ειδοποιήσεις", channels: ["email", "sms", "viber", "push"] },
  { topic: "price-drop", label: "Πτώση τιμής", channels: ["email", "push"] },
  { topic: "back-in-stock", label: "Διαθεσιμότητα", channels: ["email", "sms"] },
  { topic: "service", label: "Service & εγγυήσεις", channels: ["email", "sms"] },
  { topic: "profiling", label: "Προσωποποίηση (profiling)", channels: ["web"] },
];
// Η διαχείριση είναι μόνο desktop: τα πεδία πέφτουν στα 36px από τα 44 του καταστήματος (ποντίκι, όχι δάχτυλο).
const field = "rounded-lg border border-eu-line px-3 min-h-11 md:min-h-9 text-[length:var(--fs-14)] font-normal outline-none focus:border-eu-blue bg-white w-full disabled:bg-eu-surface";
const label = "grid gap-0.5 font-bold text-eu-ink-2 text-[length:var(--fs-13)]";
const btn = "inline-flex items-center gap-2 rounded-full bg-eu-navy text-white font-extrabold text-[length:var(--fs-14)] px-4 min-h-11 hover:bg-eu-blue disabled:opacity-50";
const btn2 = "inline-flex items-center gap-1.5 rounded-full border-2 border-eu-line px-3 min-h-10 font-bold text-eu-ink text-[length:var(--fs-14)] hover:border-eu-navy disabled:opacity-50";
const dt = (s?: string | null) => (s ? new Date(s).toLocaleString("el-GR") : "—");
const d = (s?: string | null) => (s ? new Date(s).toLocaleDateString("el-GR") : "—");
/** Η περιγραφή χωρίς τη μάρκα και το μοντέλο — τα δεδομένα τα επαναλαμβάνουν («MIDEA MIDEA MF200… Πλυντήριο»). */
const deviceRest = (dev: Any) => [dev.brand, dev.model].filter(Boolean).reduce((s: string, p: string) => s.split(p).join(" "), String(dev.title ?? "")).replace(/\s+/g, " ").trim();
const warrantyStatus = (dev: Any) => { const until = dev.extendedUntil ?? dev.warrantyUntil; if (!until) return { t: "—", cls: "text-eu-muted" }; const days = Math.ceil((new Date(until).getTime() - Date.now()) / 86400000); return days < 0 ? { t: `Έληξε ${d(until)}`, cls: "text-eu-red" } : days < 90 ? { t: `Λήγει σε ${days} ημ.`, cls: "text-eu-amber" } : { t: `Σε εγγύηση έως ${d(until)}`, cls: "text-eu-green" }; };
const Card = ({ title, children, right, sub }: { title: string; children: React.ReactNode; right?: React.ReactNode; sub?: React.ReactNode }) => (
  <section className="rounded-xl bg-white border border-eu-line p-4 grid gap-3"><div className="flex flex-wrap items-center justify-between gap-2"><div className="flex flex-wrap items-center gap-2"><h3 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-16)]">{title}</h3>{sub}</div>{right}</div>{children}</section>
);

export function CustomerWorkspace({ customer, stores, perms, erpConfigured, initialTab }: { customer: Any | null; stores: { id: string; name: string; city: string }[]; perms: { write: boolean; export: boolean; service: boolean }; erpConfigured: boolean; initialTab?: string }) {
  const router = useRouter();
  const [tab, setTabState] = useState<(typeof TABS)[number][0]>(() => (customer ? TABS.find(([k]) => k === initialTab)?.[0] ?? "overview" : "profile"));
  const setTab = (k: string) => { const t = TABS.find(([x]) => x === k)?.[0]; if (!t) return; setTabState(t); const u = new URL(location.href); u.searchParams.set("tab", t); history.replaceState(null, "", u); };
  const [toast, setToast] = useState<Toast>(null);
  const closeToast = useCallback(() => setToast(null), []);
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const c = customer;
  const run = (fn: () => Promise<{ ok: boolean; error?: string } & Record<string, unknown>>, okMsg = "Αποθηκεύτηκε.") => start(async () => { const r = await fn(); setMsg(r.ok ? okMsg : (r.error as string) ?? "Σφάλμα"); if (r.ok) router.refresh(); });
  const name = c ? (c.type === "business" && c.company ? c.company : `${c.lastName} ${c.firstName}`) : "Νέος πελάτης";
  const count = (k: string) => (!c ? 0 : k === "addresses" ? c.addresses.length : k === "orders" ? c.orders.length + (c.purchases?.length ?? 0) : k === "devices" ? c.devices.length : k === "service" ? c.tickets.length : k === "consents" ? c.consents.length : k === "logins" ? c.logins.length : k === "loyalty" ? c.loyalty.length : k === "wishlist" ? c.wishlists.reduce((a: number, l: Any) => a + l.items.length, 0) : k === "notes" ? c.customerNotes.length : k === "gdpr" ? c.gdprRequests.length : 0);
  const group = GROUPS.find((g) => g.tabs.includes(tab)) ?? GROUPS[0];
  // Οι υπο-καρτέλες ταξιδεύουν ως `sub` στην κεφαλίδα της κάρτας — καμία τρίτη μπάντα πάνω από το περιεχόμενο.
  const subTabs = c && group.tabs.length > 1 ? (
    <div className="flex flex-wrap gap-1">{group.tabs.map((k) => <button key={k} type="button" aria-current={tab === k ? "page" : undefined} onClick={() => setTab(k)} className={`inline-flex items-center gap-1.5 rounded-full px-3 min-h-7 font-bold text-[length:var(--fs-13)] ${tab === k ? "bg-eu-navy text-white" : "bg-eu-surface text-eu-ink-2 hover:bg-eu-chip"}`}>{TABS.find(([x]) => x === k)?.[1] ?? k}{count(k) > 0 && <span className={`tabular-nums text-[length:var(--fs-12)] ${tab === k ? "text-white/80" : "text-eu-muted"}`}>{count(k)}</span>}</button>)}</div>
  ) : null;

  return (
    <div className="eu-container grid gap-4">
      <header data-help="customer.header" className="@md:sticky top-0 z-30 -mx-4 @md:-mx-6 -mt-4 @md:-mt-6 px-4 @md:px-6 py-2 bg-eu-surface/95 backdrop-blur border-b border-eu-line flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="min-w-0 flex flex-wrap items-center gap-x-3 gap-y-1">
          <Link href="/admin/customers" className="basis-full @md:basis-auto inline-flex items-center gap-1 text-eu-blue font-bold text-[length:var(--fs-13)] min-h-11 md:min-h-8 hover:underline shrink-0"><ArrowLeft className="size-4" aria-hidden /> Πελάτες</Link>
          {c && <span className={`hidden @md:grid size-8 shrink-0 place-items-center rounded-full font-extrabold text-[length:var(--fs-13)] ${c.type === "business" ? "bg-eu-blue/10 text-eu-blue" : "bg-eu-chip text-eu-navy"}`} aria-hidden>{c.type === "business" ? <Building2 className="size-4" /> : name.split(/\s+/).filter(Boolean).slice(0, 2).map((w: string) => w[0]).join("")}</span>}
          <div className="min-w-0 flex-1">
            {/* όνομα και σήματα στην ίδια γραμμή: η κορυφή της καρτέλας μένει δύο μπάντες, όχι τρεις */}
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <h2 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-18)] leading-tight">{name}</h2>
              {c && (
                <div className="flex flex-wrap gap-1 text-[length:var(--fs-12)] font-bold">
                  <span className={`rounded-full px-2.5 py-0.5 ${c.status === "active" ? "bg-eu-green/10 text-eu-green" : c.status === "blocked" ? "bg-eu-red/10 text-eu-red" : "bg-eu-surface text-eu-muted"}`}>{c.status === "active" ? "Ενεργός" : c.status === "blocked" ? "Μπλοκαρισμένος" : "Ανωνυμοποιημένος"}</span>
                  <span className={`rounded-full px-2.5 py-0.5 ${c.erpSyncStatus === "failed" ? "bg-eu-red/10 text-eu-red" : c.erpTrdr ? "bg-eu-navy/10 text-eu-navy" : "bg-eu-surface text-eu-muted"}`}>{c.erpTrdr ? `SoftOne ${c.erpCode ?? c.erpTrdr}${c.erpSyncStatus === "failed" ? " · αποτυχία sync" : ""}` : "Χωρίς SoftOne"}</span>
                  <span className="rounded-full px-2.5 py-0.5 bg-eu-yellow/40 text-eu-navy">{c.loyaltyPoints.toLocaleString("el-GR")} πόντοι{c.loyaltyTier ? ` · ${c.loyaltyTier}` : ""}</span>
                  {c.newsletter && <span className="rounded-full px-2.5 py-0.5 bg-eu-chip text-eu-blue">newsletter</span>}
                </div>
              )}
            </div>
            {c ? (
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-eu-ink-3 text-[length:var(--fs-13)]">
                <span>#{c.number} · {c.type === "business" ? `εταιρεία${c.vatNumber ? ` · ΑΦΜ ${c.vatNumber}` : ""}` : "ιδιώτης"}</span>
                {(c.email || c.mobile || c.phone) && <span className="min-w-0 break-all">· {[c.email, c.mobile ?? c.phone].filter(Boolean).join(" · ")}</span>}
                <span>· {c.source === "softone-history" ? `από το ιστορικό SoftOne${c.firstPurchaseAt ? ` · πρώτη αγορά ${d(c.firstPurchaseAt)}` : ""}` : `μέλος από ${d(c.createdAt)}`}{c.lastLoginAt ? ` · τελευταία σύνδεση ${dt(c.lastLoginAt)}` : ""}</span>
              </div>
            ) : <p className="m-0 text-eu-ink-3 text-[length:var(--fs-14)]">Συμπλήρωσε τα στοιχεία και αποθήκευσε.</p>}
          </div>
        </div>
        {c && <div data-help="customer.actions" className="flex items-center gap-2"><span className="text-eu-ink-3 font-bold text-[length:var(--fs-13)]">Ενέργειες</span><CustomerActions c={{ id: c.id, name, email: c.email, phone: c.mobile ?? c.phone ?? null, vat: c.vatNumber, erpLinked: !!c.erpTrdr, canWrite: perms.write, erpOn: erpConfigured }} onToast={setToast} onChanged={() => router.refresh()} /></div>}
      </header>
      {msg && <p role="status" className="m-0 rounded-xl bg-eu-yellow/30 text-eu-navy font-bold text-[length:var(--fs-14)] px-3 py-2">{msg}</p>}
      {c && (
        <nav data-help="customer.tabs" aria-label="Ενότητες πελάτη">
          <ul className="m-0 p-0 list-none flex flex-wrap gap-x-1 border-b border-eu-line">
            {GROUPS.map((g) => { const on = g.k === group.k; const n = g.tabs.reduce((a, k) => a + count(k), 0); const alert = (g.k === "erp" && c.erpSyncStatus === "failed") || (g.k === "service" && c.tickets.some((t: Any) => !["done", "cancelled"].includes(t.status))) || (g.k === "gdpr" && c.gdprRequests.some((r: Any) => !["done", "rejected"].includes(r.status))); return (
              <li key={g.k}><button type="button" aria-current={on ? "page" : undefined} onClick={() => setTab(g.tabs[0])} className={`relative inline-flex items-center gap-1.5 px-3 min-h-10 -mb-px border-b-[3px] font-bold text-[length:var(--fs-14)] ${on ? "border-eu-navy text-eu-navy" : "border-transparent text-eu-ink-3 hover:text-eu-blue"}`}>{g.t}{n > 0 && g.k !== "overview" && <span className="rounded-full bg-eu-surface px-1.5 text-eu-ink-3 text-[length:var(--fs-12)] tabular-nums">{n}</span>}{alert && <span className="size-2 rounded-full bg-eu-red" aria-label="θέλει προσοχή" />}</button></li>
            ); })}
          </ul>
        </nav>
      )}

      {c?.b2bStatus && (
        <B2bPanel
          customerId={c.id}
          canWrite={perms.write}
          info={{
            status: c.b2bStatus, appliedAt: c.b2bAppliedAt ?? null, erpTrdr: c.erpTrdr ?? null, erpSyncStatus: c.erpSyncStatus ?? null, hasPassword: !!c.passwordHash,
            application: (c.events as { kind: string; meta: B2bInfo["application"] }[] | undefined)?.find((e) => e.kind === "b2b-applied")?.meta ?? null,
          }}
        />
      )}
      {c && tab === "overview" && <CustomerOverviewTab id={c.id} go={setTab} />}
      {(tab === "profile" || !c) && <ProfileTab c={c} stores={stores} canWrite={perms.write} run={run} pending={pending} sub={subTabs} />}
      {c && tab === "addresses" && <AddressesTab c={c} canWrite={perms.write} run={run} pending={pending} sub={subTabs} />}
      {c && tab === "orders" && <OrdersTab c={c} />}
      {c && tab === "devices" && <DevicesTab c={c} canWrite={perms.write} run={run} pending={pending} />}
      {c && tab === "service" && <ServiceTab c={c} stores={stores} canWrite={perms.service} run={run} pending={pending} />}
      {c && tab === "consents" && <ConsentsTab c={c} canWrite={perms.write} run={run} pending={pending} sub={subTabs} />}
      {c && tab === "logins" && <Card title="Ιστορικό συνδέσεων" sub={subTabs} right={<span className="text-eu-muted text-[length:var(--fs-13)]">Πραγματική IP, λειτουργικό, browser, συσκευή — ανά προσπάθεια</span>}>{c.logins.length ? <div className="overflow-x-auto"><table className="w-full text-[length:var(--fs-14)]"><thead><tr className="text-left text-eu-muted"><th className="py-1">Πότε</th><th>Αποτέλεσμα</th><th>Μέθοδος</th><th>IP</th><th>Συσκευή</th><th>User agent</th></tr></thead><tbody>{c.logins.map((l: Any) => <tr key={l.id} className="border-t border-eu-line-2 align-top"><td className="py-2 tabular-nums whitespace-nowrap">{dt(l.at)}</td><td className={l.success ? "text-eu-green font-bold" : "text-eu-red font-bold"}>{l.success ? "Επιτυχία" : `Αποτυχία (${l.reason ?? "—"})`}</td><td>{l.method}</td><td className="font-mono text-[length:var(--fs-13)]">{l.ip ?? "—"}</td><td>{[l.os, l.browser, l.device].filter(Boolean).join(" · ") || "—"}</td><td className="text-eu-muted text-[length:var(--fs-13)] max-w-[280px] truncate" title={l.userAgent ?? ""}>{l.userAgent ?? "—"}</td></tr>)}</tbody></table></div> : <p className="m-0 text-eu-muted">Καμία σύνδεση ακόμη — καταγράφονται αυτόματα με τη σύνδεση πελατών στο site (και οι αποτυχημένες).</p>}</Card>}
      {c && tab === "loyalty" && <LoyaltyTab c={c} canWrite={perms.write} run={run} pending={pending} sub={subTabs} />}
      {c && tab === "wishlist" && <Card title="Αγαπημένα (λίστες)" sub={subTabs}>{c.wishlists.length ? c.wishlists.map((l: Any) => <div key={l.id} className="grid gap-1 text-[length:var(--fs-14)]"><div className="font-bold text-eu-ink">{l.name} <span className="text-eu-muted font-normal">· {l.items.length} προϊόντα · {l.visibility === "link" ? "κοινόχρηστη" : "ιδιωτική"}</span></div><ul className="m-0 p-0 list-none grid gap-0.5">{l.items.map((i: Any) => <li key={i.id} className="grid grid-cols-[minmax(0,1fr)_110px_120px] gap-2 border-t border-eu-line-2 py-1"><span className="font-mono truncate">{i.productId}{i.note ? <span className="text-eu-muted font-sans"> — {i.note}</span> : null}</span><span className="tabular-nums text-eu-ink-2">{i.priceAtAdd ? `${Number(i.priceAtAdd).toLocaleString("el-GR")} €` : "—"}</span><span className="text-eu-muted">{dt(i.addedAt)}</span></li>)}</ul></div>) : <p className="m-0 text-eu-muted">Καμία λίστα.</p>}</Card>}
      {c && tab === "notes" && <NotesTab c={c} canWrite={perms.write} run={run} pending={pending} sub={subTabs} />}
      {c && tab === "erp" && <ErpTab c={c} canWrite={perms.write} erpConfigured={erpConfigured} run={run} pending={pending} />}
      {c && tab === "gdpr" && <GdprTab c={c} perms={perms} run={run} pending={pending} />}
      <ToastBar t={toast} onClose={closeToast} />
    </div>
  );
}

const eur = (v: unknown) => v == null ? "—" : Number(v).toLocaleString("el-GR", { style: "currency", currency: "EUR" });
const KIND: Record<string, string> = { order: "Παραγγελία", receipt: "Απόδειξη", invoice: "Τιμολόγιο", credit: "Πιστωτικό" };
const STATUS: Record<string, { l: string; cls: string }> = { paid: { l: "Πληρωμένη", cls: "bg-eu-green/12 text-eu-ink" }, unpaid: { l: "Απλήρωτη", cls: "bg-eu-yellow/30 text-eu-ink" }, cancelled: { l: "Ακυρωμένη", cls: "bg-eu-red/10 text-eu-red" }, pending: { l: "Σε εκκρεμότητα", cls: "bg-eu-surface text-eu-ink-3" }, phone: { l: "Τηλεφωνική", cls: "bg-eu-chip text-eu-navy" }, issued: { l: "Εκδόθηκε", cls: "bg-eu-surface text-eu-ink-3" } };

/** Παραγγελίες του νέου eshop και αγορές από το ιστορικό του SoftOne (σημερινό eshop), με γραμμές και παραστατικά. */
function OrdersTab({ c }: { c: Any }) {
  const purchases: Any[] = c.purchases ?? [];
  return (
    <div className="grid gap-4">
      <Card title="Παραγγελίες νέου eshop" right={c.orders.length ? <Link href={`/admin/orders?q=${encodeURIComponent(c.email ?? c.lastName ?? "")}`} className="text-eu-blue font-bold text-[length:var(--fs-12)] hover:underline">Όλες στις Παραγγελίες →</Link> : undefined}>{c.orders.length ? <ul className="m-0 p-0 list-none divide-y divide-eu-line rounded-xl border border-eu-line">{c.orders.map((o: Any) => <li key={o.id}><Link href={`/admin/orders/${encodeURIComponent(o.number)}`} className="grid grid-cols-[minmax(0,1fr)_auto] @3xl:grid-cols-[9rem_7rem_minmax(0,1fr)_auto] gap-x-3 gap-y-0.5 items-center px-2.5 py-1.5 min-h-11 md:min-h-9 text-[length:var(--fs-13)] hover:bg-eu-surface"><span className="font-bold text-eu-blue font-mono">{o.number}</span><span className="text-eu-ink-3 tabular-nums">{d(o.createdAt)}</span><span className="col-span-2 @3xl:col-span-1 flex flex-wrap items-center gap-1.5 min-w-0"><OrderStatusBadge status={o.status} /><span className="text-eu-muted truncate">{FULFILMENT[o.fulfilment as Fulfilment] ?? o.fulfilment}</span></span><span className={`row-start-1 col-start-2 @3xl:row-start-auto @3xl:col-start-auto text-right tabular-nums font-bold ${o.status === "cancelled" ? "line-through text-eu-muted" : ""}`}>{eur(o.total)}</span></Link></li>)}</ul> : <p className="m-0 text-eu-muted">Καμία παραγγελία στο νέο eshop.</p>}</Card>
      <Card title="Αγορές από το SoftOne" right={<span className="text-eu-muted text-[length:var(--fs-13)]">Παραγγελίες του σημερινού eshop και τα παραστατικά τους</span>}>
        {purchases.length ? <ul className="m-0 p-0 list-none grid gap-3">{purchases.map((p: Any) => { const st = STATUS[p.status] ?? null; const r = p.recipient ?? {}; return (
          <li key={p.id} className="rounded-xl border border-eu-line p-3 grid gap-2 min-w-0">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className="font-bold text-eu-ink">{KIND[p.kind] ?? p.kind} {p.docNo ?? ""}</span>
              <span className="text-eu-muted text-[length:var(--fs-13)]">{d(p.date)} · {p.seriesName ?? p.seriesCode ?? ""}</span>
              {st && <span className={`rounded-full px-2 py-0.5 font-bold text-[length:var(--fs-12)] ${st.cls}`}>{st.l}</span>}
              <span className="ml-auto tabular-nums font-bold">{eur(p.total)}</span>
            </div>
            {p.lines.length > 0 && <ul className="m-0 p-0 list-none grid gap-0.5 text-[length:var(--fs-13)]">{p.lines.map((l: Any) => <li key={l.id} className="flex gap-2 min-w-0"><span className="tabular-nums text-eu-muted shrink-0">{Number(l.qty)}×</span><span className="min-w-0 break-words flex-1">{l.productId ? <a href={`/admin/catalog/${l.productId}`} className="text-eu-blue hover:underline">{l.title}</a> : l.title}</span><span className="tabular-nums shrink-0">{eur(l.lineTotal)}</span></li>)}</ul>}
            {(r.name || r.address) && <p className="m-0 text-eu-muted text-[length:var(--fs-12)] break-words">Παραλήπτης: {[r.name, r.phone, r.address].filter(Boolean).join(" · ")}</p>}
            {p.docs?.length > 0 && <p className="m-0 text-[length:var(--fs-12)] text-eu-ink-3">Παραστατικά: {p.docs.map((x: Any) => `${KIND[x.kind] ?? x.kind} ${x.docNo ?? ""} (${d(x.date)}, ${eur(x.total)})`).join(" · ")}</p>}
            {p.s1Findoc && <PurchaseChain id={p.id} number={p.docNo ?? String(p.s1Findoc)} />}
          </li>
        ); })}</ul> : <p className="m-0 text-eu-muted">Καμία αγορά από το SoftOne. Συμπληρώνονται από τον συγχρονισμό (SoftOne → Πελάτες ERP).</p>}
      </Card>
    </div>
  );
}

/** «Πορεία στο SoftOne» μιας παλιάς αγοράς: ανοίγει το ίδιο διάγραμμα με τη σελίδα της παραγγελίας. */
function PurchaseChain({ id, number }: { id: string; number: string }) {
  const [open, setOpen] = useState(false);
  const load = useCallback(() => purchaseChainAction(id), [id]);
  return (
    <div className="grid gap-2 min-w-0">
      <button type="button" data-help="customers.orders.chain" aria-expanded={open} onClick={() => setOpen((v) => !v)} className={`${btn2} justify-self-start`}><GitBranch className="size-4" aria-hidden /> {open ? "Κλείσιμο πορείας" : "Πορεία στο SoftOne"}</button>
      {open && <SoftonePanel load={load} number={number} />}
    </div>
  );
}

function ProfileTab({ c, stores, canWrite, run, pending, sub }: { c: Any; stores: { id: string; name: string; city: string }[]; canWrite: boolean; run: Any; pending: boolean; sub?: React.ReactNode }) {
  const router = useRouter();
  const [f, setF] = useState<CustomerInput>({ type: c?.type ?? "individual", email: c?.email ?? "", firstName: c?.firstName ?? "", lastName: c?.lastName ?? "", company: c?.company ?? "", vatNumber: c?.vatNumber ?? "", doy: c?.doy ?? "", profession: c?.profession ?? "", phone: c?.phone ?? "", mobile: c?.mobile ?? "", birthday: c?.birthday ? c.birthday.slice(0, 10) : "", gender: c?.gender ?? "", status: c?.status === "blocked" ? "blocked" : "active", newsletter: c?.newsletter ?? false, tags: c?.tags ?? [], preferredStoreId: c?.preferredStoreId ?? "", loyaltyTier: c?.loyaltyTier ?? "", loyaltyCard: c?.loyaltyCard ?? "", notes: c?.notes ?? "" });
  const set = <K extends keyof CustomerInput>(k: K, v: CustomerInput[K]) => setF((s) => ({ ...s, [k]: v }));
  const dis = !canWrite || c?.status === "anonymised";
  const [initial, setInitial] = useState(() => JSON.stringify(f));
  const dirty = JSON.stringify(f) !== initial;
  const save = () => run(async () => { const r = await saveCustomer(c?.id ?? null, f); if (r.ok) setInitial(JSON.stringify(f)); if (r.ok && !c) router.replace(`/admin/customers/${r.id}`); return r; });
  // χωρίς κουτί μέσα σε κουτί: μόνο η λεπτή γραμμή του fieldset με τον τίτλο πάνω της
  const sec = "m-0 p-0 pt-2 border-0 border-t border-eu-line-2 grid gap-x-3 gap-y-2 grid-cols-1 @2xl:grid-cols-2 @5xl:grid-cols-3 min-w-0";
  const leg = "px-1.5 ml-1 font-extrabold text-eu-navy text-[length:var(--fs-13)]";
  return (
    <Card title="Στοιχεία" sub={sub} right={canWrite && <button type="button" disabled={pending || dis || (!!c && !dirty)} onClick={save} className={btn}><Check className="size-4" aria-hidden /> {c ? "Αποθήκευση" : "Δημιουργία πελάτη"}</button>}>
      <fieldset className={sec}><legend className={leg}>Ταυτότητα</legend>
        <label className={label}>Τύπος<select value={f.type} onChange={(e) => set("type", e.target.value as CustomerInput["type"])} disabled={dis} className={field}><option value="individual">Ιδιώτης</option><option value="business">Εταιρεία / επαγγελματίας</option></select></label>
        {f.type === "business" && <label className={`${label} @5xl:col-span-2`}>Επωνυμία εταιρείας *<input value={f.company} onChange={(e) => set("company", e.target.value)} disabled={dis} className={field} /></label>}
        <label className={label}>Όνομα *<input value={f.firstName} onChange={(e) => set("firstName", e.target.value)} disabled={dis} className={field} /></label>
        <label className={label}>Επώνυμο *<input value={f.lastName} onChange={(e) => set("lastName", e.target.value)} disabled={dis} className={field} /></label>
        <label className={label}>Κατάσταση<select value={f.status} onChange={(e) => set("status", e.target.value as CustomerInput["status"])} disabled={dis} className={field}><option value="active">Ενεργός</option><option value="blocked">Μπλοκαρισμένος (περιορισμός επεξεργασίας)</option></select></label>
        <label className={label}>Γενέθλια<input type="date" value={f.birthday} onChange={(e) => set("birthday", e.target.value)} disabled={dis} className={field} /></label>
        <label className={label}>Φύλο<select value={f.gender} onChange={(e) => set("gender", e.target.value)} disabled={dis} className={field}><option value="">—</option><option value="f">Γυναίκα</option><option value="m">Άνδρας</option><option value="other">Άλλο</option></select></label>
      </fieldset>
      <fieldset className={sec}><legend className={leg}>Επικοινωνία</legend>
        <label className={label}>Email *<input type="email" inputMode="email" value={f.email} onChange={(e) => set("email", e.target.value)} disabled={dis} className={field} /></label>
        <label className={label}>Κινητό<input type="tel" inputMode="tel" value={f.mobile} onChange={(e) => set("mobile", e.target.value)} disabled={dis} className={field} /></label>
        <label className={label}>Σταθερό<input type="tel" inputMode="tel" value={f.phone} onChange={(e) => set("phone", e.target.value)} disabled={dis} className={field} /></label>
        <label className="inline-flex items-center gap-2 font-bold text-eu-ink text-[length:var(--fs-14)] min-h-11 @2xl:col-span-2 @5xl:col-span-3"><input type="checkbox" checked={f.newsletter} onChange={(e) => set("newsletter", e.target.checked)} disabled={dis} className="size-5 accent-eu-navy" /> Newsletter <span className="font-normal text-eu-muted text-[length:var(--fs-13)]">(η αλλαγή καταγράφεται ως συναίνεση από τη διαχείριση)</span></label>
      </fieldset>
      <fieldset className={sec}><legend className={leg}>Φορολογικά <span className="font-normal text-eu-muted">— «Ενέργειες → Επικαιροποίηση από ΑΑΔΕ» τα συμπληρώνει από το μητρώο</span></legend>
        <label className={label}>ΑΦΜ<input value={f.vatNumber} onChange={(e) => set("vatNumber", e.target.value.replace(/\D/g, ""))} maxLength={9} disabled={dis} className={`${field} font-mono`} inputMode="numeric" /></label>
        <label className={label}>Δ.Ο.Υ.<input value={f.doy} onChange={(e) => set("doy", e.target.value)} disabled={dis} className={field} /></label>
        <label className={label}>Επάγγελμα / ΚΑΔ<input value={f.profession} onChange={(e) => set("profession", e.target.value)} disabled={dis} className={field} /></label>
      </fieldset>
      <fieldset className={sec}><legend className={leg}>Λιανική & πιστότητα</legend>
        <label className={label}>Κατάστημα προτίμησης<select value={f.preferredStoreId} onChange={(e) => set("preferredStoreId", e.target.value)} disabled={dis} className={field}><option value="">—</option>{stores.map((s) => <option key={s.id} value={s.id}>{s.city} — {s.name}</option>)}</select></label>
        <label className={label}>Επίπεδο loyalty<select value={f.loyaltyTier} onChange={(e) => set("loyaltyTier", e.target.value)} disabled={dis} className={field}><option value="">—</option><option value="bronze">Bronze</option><option value="silver">Silver</option><option value="gold">Gold</option></select></label>
        <label className={label}>Κάρτα loyalty<input value={f.loyaltyCard} onChange={(e) => set("loyaltyCard", e.target.value)} disabled={dis} className={`${field} font-mono`} /></label>
        <label className={label}>Ετικέτες<input placeholder="με κόμμα, π.χ. vip, b2b" value={f.tags.join(", ")} onChange={(e) => set("tags", e.target.value.split(",").map((t) => t.trim()).filter(Boolean))} disabled={dis} className={field} /></label>
        <label className={`${label} @2xl:col-span-2`}>Εσωτερικές σημειώσεις προφίλ<textarea rows={2} value={f.notes} onChange={(e) => set("notes", e.target.value)} disabled={dis} className={`${field} py-2`} /></label>
      </fieldset>
      {c?.social?.length > 0 && <p className="m-0 text-eu-muted text-[length:var(--fs-14)]">Social login: {c.social.map((s: Any) => s.provider).join(", ")}</p>}
      {c && canWrite && c.status === "active" && <div className="flex flex-wrap items-center gap-2 border-t border-eu-line-2 pt-3"><button type="button" disabled={pending} onClick={() => run(() => sendPasswordReset(c.id), "Στάλθηκε email με κωδικό OTP επαναφοράς στον πελάτη.")} className={btn2}>Αποστολή κωδικού επαναφοράς (OTP)</button><span className="text-eu-muted text-[length:var(--fs-13)]">Ο πελάτης λαμβάνει 6ψήφιο κωδικό στο email του· το προσωπικό δεν βλέπει ποτέ κωδικούς.</span></div>}
      {canWrite && c && dirty && (
        <div className="sticky bottom-3 z-20 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-eu-navy text-white px-4 py-2.5 shadow-[var(--shadow-raised)]">
          <span className="font-bold text-[length:var(--fs-14)]">Μη αποθηκευμένες αλλαγές στα στοιχεία</span>
          <span className="flex gap-2"><button type="button" onClick={() => setF(JSON.parse(initial))} className="rounded-full px-4 min-h-11 font-bold text-[length:var(--fs-14)] hover:bg-white/10">Αναίρεση</button><button type="button" disabled={pending} onClick={save} className="inline-flex items-center gap-1.5 rounded-full bg-eu-yellow text-eu-navy px-5 min-h-11 font-extrabold text-[length:var(--fs-14)] disabled:opacity-50"><Check className="size-4" aria-hidden /> Αποθήκευση</button></span>
        </div>
      )}
    </Card>
  );
}

function AddressesTab({ c, canWrite, run, pending, sub }: { c: Any; canWrite: boolean; run: Any; pending: boolean; sub?: React.ReactNode }) {
  const empty: AddressInput = { label: "", kind: "shipping", recipient: "", street: "", number: "", floor: "", doorbell: "", city: "", zip: "", region: "", phone: "", notes: "", isDefault: c.addresses.length === 0, isBilling: false };
  const [edit, setEdit] = useState<{ id: string | null; a: AddressInput } | null>(null);
  const set = <K extends keyof AddressInput>(k: K, v: AddressInput[K]) => setEdit((e) => (e ? { ...e, a: { ...e.a, [k]: v } } : e));
  return (
    <Card title="Διευθύνσεις" sub={sub} right={canWrite && <button type="button" onClick={() => setEdit({ id: null, a: empty })} className={btn}><Plus className="size-4" aria-hidden /> Νέα διεύθυνση</button>}>
      <ul className="m-0 p-0 list-none grid grid-cols-1 @2xl:grid-cols-2 gap-3">
        {c.addresses.map((a: Any) => (
          <li key={a.id} className="rounded-xl border border-eu-line p-3 text-[length:var(--fs-14)]">
            <div className="flex items-center gap-2 font-bold text-eu-ink">{a.label ?? "Διεύθυνση"}{a.isDefault && <span className="rounded-full bg-eu-navy text-white px-2 text-[length:var(--fs-13)]">προεπιλογή</span>}{a.isBilling && <span className="rounded-full bg-eu-yellow/50 text-eu-navy px-2 text-[length:var(--fs-13)]">τιμολόγηση</span>}{a.erpBranch != null && <span className="text-eu-muted text-[length:var(--fs-13)]">CUSBRANCH #{a.erpBranch}</span>}</div>
            <div className="text-eu-ink-2">{a.recipient && <div>{a.recipient}</div>}{a.street} {a.number}{a.floor ? `, ${a.floor}` : ""}{a.doorbell ? ` (κουδούνι ${a.doorbell})` : ""}<br />{a.zip} {a.city}, {a.region}{a.phone ? ` · ${a.phone}` : ""}</div>
            {a.notes && <div className="text-eu-muted text-[length:var(--fs-13)] mt-1">{a.notes}</div>}
            <div className="mt-1 text-[length:var(--fs-13)]">{a.lat ? <span className="text-eu-green font-bold">📍 {a.lat.toFixed(5)}, {a.lng.toFixed(5)}{a.nearestKm != null ? ` · κοντινότερο κατάστημα ${a.nearestKm} km` : ""} <span className="text-eu-muted font-normal">({a.geoSource ?? "—"})</span></span> : <span className="text-eu-muted">χωρίς συντεταγμένες</span>}{canWrite && <button type="button" disabled={pending} onClick={() => run(() => regeocodeAddress(c.id, a.id), "Οι συντεταγμένες ενημερώθηκαν.")} className="ml-2 font-bold text-eu-blue hover:underline">γεωκωδικοποίηση</button>}</div>
            {canWrite && <div className="flex gap-2 mt-2"><button type="button" onClick={() => setEdit({ id: a.id, a: { label: a.label ?? "", kind: a.kind, recipient: a.recipient ?? "", street: a.street, number: a.number ?? "", floor: a.floor ?? "", doorbell: a.doorbell ?? "", city: a.city, zip: a.zip, region: a.region, phone: a.phone ?? "", notes: a.notes ?? "", isDefault: a.isDefault, isBilling: a.isBilling } })} className={btn2}>Επεξεργασία</button><button type="button" disabled={pending} onClick={() => confirm("Διαγραφή διεύθυνσης;") && run(() => deleteAddress(c.id, a.id), "Διαγράφηκε.")} className={`${btn2} text-eu-red border-eu-red/30`}><Trash2 className="size-4" aria-hidden /></button></div>}
          </li>
        ))}
        {!c.addresses.length && <li className="text-eu-muted">Καμία διεύθυνση.</li>}
      </ul>
      {edit && (
        <div className="rounded-xl bg-eu-surface/60 border border-eu-line p-4 grid gap-3">
          <div className="grid grid-cols-1 @2xl:grid-cols-3 gap-3">
            <label className={label}>Ετικέτα<input value={edit.a.label} onChange={(e) => set("label", e.target.value)} placeholder="Σπίτι, Γραφείο…" className={field} /></label>
            <label className={label}>Παραλήπτης<input value={edit.a.recipient} onChange={(e) => set("recipient", e.target.value)} className={field} /></label>
            <label className={label}>Τηλέφωνο<input value={edit.a.phone} onChange={(e) => set("phone", e.target.value)} className={field} /></label>
            <label className={`${label} @2xl:col-span-2`}>Οδός<input value={edit.a.street} onChange={(e) => set("street", e.target.value)} className={field} /></label>
            <label className={label}>Αριθμός<input value={edit.a.number} onChange={(e) => set("number", e.target.value)} className={field} /></label>
            <label className={label}>Όροφος<input value={edit.a.floor} onChange={(e) => set("floor", e.target.value)} className={field} /></label>
            <label className={label}>Κουδούνι<input value={edit.a.doorbell} onChange={(e) => set("doorbell", e.target.value)} className={field} /></label>
            <label className={label}>ΤΚ<input value={edit.a.zip} onChange={(e) => set("zip", e.target.value)} className={field} /></label>
            <label className={label}>Πόλη<input value={edit.a.city} onChange={(e) => set("city", e.target.value)} className={field} /></label>
            <label className={label}>Νομός<input value={edit.a.region} onChange={(e) => set("region", e.target.value)} className={field} /></label>
            <label className={label}>Σημειώσεις παράδοσης<input value={edit.a.notes} onChange={(e) => set("notes", e.target.value)} className={field} /></label>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-[length:var(--fs-14)] font-bold"><label className="inline-flex items-center gap-2"><input type="checkbox" checked={edit.a.isDefault} onChange={(e) => set("isDefault", e.target.checked)} className="size-4 accent-eu-navy" /> Προεπιλογή αποστολής</label><label className="inline-flex items-center gap-2"><input type="checkbox" checked={edit.a.isBilling} onChange={(e) => set("isBilling", e.target.checked)} className="size-4 accent-eu-navy" /> Διεύθυνση τιμολόγησης</label></div>
          <div className="flex gap-2"><button type="button" disabled={pending} onClick={() => run(async () => { const r = await saveAddress(c.id, edit.id, edit.a); if (r.ok) setEdit(null); return r; })} className={btn}><Check className="size-4" aria-hidden /> Αποθήκευση</button><button type="button" onClick={() => setEdit(null)} className={btn2}>Άκυρο</button></div>
        </div>
      )}
    </Card>
  );
}

function DevicesTab({ c, canWrite, run, pending }: { c: Any; canWrite: boolean; run: Any; pending: boolean }) {
  const empty = { brand: "", title: "", model: "", serial: "", purchasedAt: "", warrantyMonths: 24, extendedUntil: "", extendedPlan: "", invoiceNo: "", notes: "" };
  const [edit, setEdit] = useState<{ id: string | null; d: typeof empty } | null>(null);
  const [now] = useState(() => Date.now());
  const set = (k: keyof typeof empty, v: string | number) => setEdit((e) => (e ? { ...e, d: { ...e.d, [k]: v } } : e));
  return (
    <Card title="Συσκευές & εγγυήσεις" right={canWrite && <button type="button" onClick={() => setEdit({ id: null, d: empty })} className={btn}><Plus className="size-4" aria-hidden /> Καταχώρηση συσκευής</button>}>
      {c.devices.length > 0 && (() => {
        const left = (dev: Any) => { const u = dev.extendedUntil ?? dev.warrantyUntil; return u ? (new Date(u).getTime() - now) / 86400000 : null; };
        const inW = c.devices.filter((x: Any) => (left(x) ?? -1) > 60).length, soon = c.devices.filter((x: Any) => { const l = left(x); return l != null && l >= 0 && l <= 60; }).length, gone = c.devices.filter((x: Any) => (left(x) ?? 0) < 0).length, ext = c.devices.filter((x: Any) => x.extendedUntil).length;
        return (
          <div className="grid gap-2">
            <div className="flex flex-wrap gap-1.5 text-[length:var(--fs-13)] font-bold">
              <span className="rounded-full bg-eu-green/12 text-eu-green px-2.5 py-1">{inW} σε εγγύηση</span>
              <span className="rounded-full bg-eu-amber/15 text-eu-amber px-2.5 py-1">{soon} λήγουν σε ≤ 60 ημέρες</span>
              <span className="rounded-full bg-eu-surface text-eu-muted px-2.5 py-1">{gone} έληξαν</span>
              <span className="rounded-full bg-eu-chip text-eu-blue px-2.5 py-1">{ext} με επέκταση</span>
            </div>
            <p className="m-0 text-eu-muted text-[length:var(--fs-12)]">Από SoftOne: μία συσκευή ανά είδος ≥ 50 € των παραγγελιών· εγγύηση κατασκευαστή από τα χαρακτηριστικά του προϊόντος (αλλιώς 24 μήνες)· επέκταση στη συσκευή που αντιστοιχεί στη γραμμή «Επέκταση εγγύησης» του παραστατικού.</p>
          </div>
        );
      })()}
      {/* πίνακας σαν τις Αγορές: ημερομηνίες και εγγυήσεις σε στήλες, μία γραμμή ανά συσκευή */}
      {c.devices.length ? (
        <div className="overflow-x-auto">
          <table className="w-full text-[length:var(--fs-14)]">
            <thead><tr className="text-left text-eu-muted text-[length:var(--fs-13)]"><th className="font-bold py-1">Συσκευή</th><th className="font-bold">Σειριακός</th><th className="font-bold">Αγορά</th><th className="font-bold">Εγγύηση</th><th className="font-bold">Προέλευση</th><th className="w-10"><span className="sr-only">Ενέργειες</span></th></tr></thead>
            <tbody>
              {c.devices.map((dev: Any) => { const s = warrantyStatus(dev); const rest = deviceRest(dev); return (
                <tr key={dev.id} className="border-t border-eu-line-2 align-top">
                  <td className="py-1.5 pr-2"><span className="font-bold text-eu-ink">{dev.brand} {dev.model || dev.title}</span>{rest ? <span className="block text-eu-muted text-[length:var(--fs-13)]">{rest}</span> : null}</td>
                  <td className="pr-2 font-mono text-[length:var(--fs-13)]">{dev.serial || "—"}</td>
                  <td className="pr-2 tabular-nums whitespace-nowrap">{d(dev.purchasedAt)}</td>
                  <td className="pr-2 whitespace-nowrap"><span className={`font-bold ${s.cls}`}>{s.t}</span><span className="block text-eu-muted text-[length:var(--fs-13)]">{dev.warrantyMonths} μήνες{dev.extendedUntil ? ` + επέκταση έως ${d(dev.extendedUntil)}` : ""}</span></td>
                  <td className="pr-2 text-eu-muted text-[length:var(--fs-13)]">{({ order: "παραγγελία e-shop", erp: "SoftOne", manual: "χειροκίνητα", staff: "προσωπικό" } as Record<string, string>)[dev.registeredBy] ?? dev.registeredBy}{dev.invoiceNo ? ` · ${dev.invoiceNo}` : ""}</td>
                  <td className="text-right">{canWrite && <button type="button" title="Επεξεργασία" aria-label={`Επεξεργασία: ${dev.brand} ${dev.model || dev.title}`} onClick={() => setEdit({ id: dev.id, d: { brand: dev.brand, title: dev.title, model: dev.model ?? "", serial: dev.serial ?? "", purchasedAt: dev.purchasedAt?.slice(0, 10) ?? "", warrantyMonths: dev.warrantyMonths, extendedUntil: dev.extendedUntil?.slice(0, 10) ?? "", extendedPlan: dev.extendedPlan ?? "", invoiceNo: dev.invoiceNo ?? "", notes: dev.notes ?? "" } })} className="grid size-8 place-items-center rounded-lg text-eu-ink-3 hover:bg-eu-surface hover:text-eu-navy"><Pencil className="size-4" aria-hidden /></button>}</td>
                </tr>
              ); })}
            </tbody>
          </table>
        </div>
      ) : <p className="m-0 text-eu-muted">Καμία συσκευή. Συμπληρώνονται από παραγγελίες, από αγορές καταστήματος (SoftOne) ή χειροκίνητα.</p>}
      {edit && (
        <div className="rounded-xl bg-eu-surface/60 border border-eu-line p-4 grid gap-3">
          <div className="grid grid-cols-1 @2xl:grid-cols-3 gap-3">
            <label className={label}>Μάρκα<input value={edit.d.brand} onChange={(e) => set("brand", e.target.value)} className={field} /></label>
            <label className={`${label} @2xl:col-span-2`}>Περιγραφή<input value={edit.d.title} onChange={(e) => set("title", e.target.value)} className={field} /></label>
            <label className={label}>Μοντέλο<input value={edit.d.model} onChange={(e) => set("model", e.target.value)} className={field} /></label>
            <label className={label}>Serial<input value={edit.d.serial} onChange={(e) => set("serial", e.target.value)} className={`${field} font-mono`} /></label>
            <label className={label}>Ημ. αγοράς<input type="date" value={edit.d.purchasedAt} onChange={(e) => set("purchasedAt", e.target.value)} className={field} /></label>
            <label className={label}>Εγγύηση (μήνες)<input type="number" value={edit.d.warrantyMonths} onChange={(e) => set("warrantyMonths", Number(e.target.value))} className={field} /></label>
            <label className={label}>Επέκταση έως<input type="date" value={edit.d.extendedUntil} onChange={(e) => set("extendedUntil", e.target.value)} className={field} /></label>
            <label className={label}>Πρόγραμμα επέκτασης<input value={edit.d.extendedPlan} onChange={(e) => set("extendedPlan", e.target.value)} className={field} /></label>
            <label className={label}>Παραστατικό (ERP)<input value={edit.d.invoiceNo} onChange={(e) => set("invoiceNo", e.target.value)} className={field} /></label>
            <label className={`${label} @2xl:col-span-2`}>Σημειώσεις<input value={edit.d.notes} onChange={(e) => set("notes", e.target.value)} className={field} /></label>
          </div>
          <div className="flex gap-2"><button type="button" disabled={pending} onClick={() => run(async () => { const r = await saveDevice(c.id, edit.id, edit.d); if (r.ok) setEdit(null); return r; })} className={btn}><Check className="size-4" aria-hidden /> Αποθήκευση</button><button type="button" onClick={() => setEdit(null)} className={btn2}>Άκυρο</button></div>
        </div>
      )}
    </Card>
  );
}

function ServiceTab({ c, stores, canWrite, run, pending }: { c: Any; stores: { id: string; name: string; city: string }[]; canWrite: boolean; run: Any; pending: boolean }) {
  const [nt, setNt] = useState<{ kind: string; description: string; deviceId: string; mode: string; scheduledAt: string; slot: string; storeId: string } | null>(null);
  const [upd, setUpd] = useState<Record<string, { status: string; note: string; scheduledAt: string; technician: string; erpJob: string; notify: boolean }>>({});
  // datetime-local: τοπική ώρα του browser ↔ ISO (ο server δεν ξέρει τη ζώνη ώρας)
  const toLocal = (iso: string | null) => { if (!iso) return ""; const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
  const toIso = (v: string) => (v ? new Date(v).toISOString() : "");
  const STATUS = [["new", "Νέο"], ["scheduled", "Προγραμματισμένο"], ["in-progress", "Σε εξέλιξη"], ["waiting-parts", "Αναμονή ανταλλακτικών"], ["done", "Ολοκληρώθηκε"], ["cancelled", "Ακυρώθηκε"]];
  return (
    <Card title="Service & ραντεβού" right={canWrite && <button type="button" onClick={() => setNt({ kind: "repair", description: "", deviceId: "", mode: "visit", scheduledAt: "", slot: "", storeId: c.preferredStoreId ?? "" })} className={btn}><Plus className="size-4" aria-hidden /> Νέο αίτημα</button>}>
      {nt && (
        <div className="rounded-xl bg-eu-surface/60 border border-eu-line p-4 grid gap-3">
          <div className="grid grid-cols-1 @2xl:grid-cols-3 gap-3">
            <label className={label}>Είδος<select value={nt.kind} onChange={(e) => setNt({ ...nt, kind: e.target.value })} className={field}><option value="repair">Επισκευή</option><option value="installation">Εγκατάσταση</option><option value="delivery">Παράδοση</option><option value="pickup">Παραλαβή</option><option value="warranty-claim">Αξίωση εγγύησης</option><option value="appointment">Ραντεβού</option></select></label>
            <label className={label}>Συσκευή<select value={nt.deviceId} onChange={(e) => setNt({ ...nt, deviceId: e.target.value })} className={field}><option value="">—</option>{c.devices.map((dv: Any) => <option key={dv.id} value={dv.id}>{dv.brand} {dv.title}</option>)}</select></label>
            <label className={label}>Τρόπος<select value={nt.mode} onChange={(e) => setNt({ ...nt, mode: e.target.value })} className={field}><option value="visit">Επίσκεψη τεχνικού</option><option value="pickup">Παραλαβή από το σπίτι</option><option value="store">Στο κατάστημα</option></select></label>
            <label className={label}>Ημερομηνία<input type="datetime-local" value={nt.scheduledAt} onChange={(e) => setNt({ ...nt, scheduledAt: e.target.value })} className={field} /></label>
            <label className={label}>Ζώνη<input value={nt.slot} onChange={(e) => setNt({ ...nt, slot: e.target.value })} placeholder="Πρωί 9–13" className={field} /></label>
            <label className={label}>Κατάστημα<select value={nt.storeId} onChange={(e) => setNt({ ...nt, storeId: e.target.value })} className={field}><option value="">—</option>{stores.map((s) => <option key={s.id} value={s.id}>{s.city} — {s.name}</option>)}</select></label>
          </div>
          <label className={label}>Περιγραφή<textarea rows={2} value={nt.description} onChange={(e) => setNt({ ...nt, description: e.target.value })} className={`${field} py-2`} /></label>
          <div className="flex gap-2"><button type="button" disabled={pending} onClick={() => run(async () => { const r = await createTicket(c.id, { ...nt, scheduledAt: toIso(nt.scheduledAt) }); if (r.ok) setNt(null); return r; }, "Το αίτημα καταχωρήθηκε.")} className={btn}><Check className="size-4" aria-hidden /> Καταχώρηση</button><button type="button" onClick={() => setNt(null)} className={btn2}>Άκυρο</button></div>
        </div>
      )}
      <ul className="m-0 p-0 list-none grid gap-3">
        {c.tickets.map((t: Any) => { const u = upd[t.id] ?? { status: t.status, note: "", scheduledAt: toLocal(t.scheduledAt), technician: t.technician ?? "", erpJob: t.erpJob ?? "", notify: true }; return (
          <li key={t.id} className="rounded-xl border border-eu-line p-3 text-[length:var(--fs-14)] grid gap-2">
            <div className="flex flex-wrap items-center gap-2"><a href={`/admin/service/${t.id}`} className="font-bold text-eu-blue underline">{t.number}</a><span className="rounded-full bg-eu-surface px-2 text-[length:var(--fs-13)] font-bold">{t.kind}</span><span className={`rounded-full px-2 text-[length:var(--fs-13)] font-bold ${t.status === "done" ? "bg-eu-green/10 text-eu-green" : t.status === "cancelled" ? "bg-eu-surface text-eu-muted" : "bg-eu-yellow/40 text-eu-navy"}`}>{STATUS.find((s) => s[0] === t.status)?.[1] ?? t.status}</span>{t.inWarranty && <span className="text-eu-green text-[length:var(--fs-13)] font-bold">εντός εγγύησης</span>}<span className="ml-auto text-eu-muted text-[length:var(--fs-13)]">{dt(t.createdAt)}</span></div>
            <div className="text-eu-ink-2">{t.description}</div>
            <div className="text-eu-muted text-[length:var(--fs-13)]">{t.device ? `${t.device.brand} ${t.device.title} · ` : ""}{t.mode ?? ""}{t.scheduledAt ? ` · ${dt(t.scheduledAt)}${t.slot ? ` (${t.slot})` : ""}` : ""}{t.technician ? ` · τεχνικός ${t.technician}` : ""}{t.erpJob ? ` · SoftOne ${t.erpJob}` : ""}</div>
            {Array.isArray(t.timeline) && t.timeline.length > 0 && <ul className="m-0 p-0 list-none text-[length:var(--fs-13)] text-eu-muted">{t.timeline.map((x: Any, i: number) => <li key={i}>{dt(x.at)} · {x.status}{x.note ? ` — ${x.note}` : ""}{x.by ? ` (${x.by})` : ""}</li>)}</ul>}
            {canWrite && t.status !== "cancelled" && (
              <div className="grid grid-cols-1 @2xl:grid-cols-[160px_180px_minmax(0,1fr)_120px_140px_auto] gap-2 items-end">
                <label className={label}>Κατάσταση<select value={u.status} onChange={(e) => setUpd({ ...upd, [t.id]: { ...u, status: e.target.value } })} className={field}>{STATUS.map((s) => <option key={s[0]} value={s[0]}>{s[1]}</option>)}</select></label>
                <label className={label}>Ραντεβού<input type="datetime-local" value={u.scheduledAt} onChange={(e) => setUpd({ ...upd, [t.id]: { ...u, scheduledAt: e.target.value } })} className={field} /></label>
                <label className={label}>Σημείωση<input value={u.note} onChange={(e) => setUpd({ ...upd, [t.id]: { ...u, note: e.target.value } })} className={field} /></label>
                <label className={label}>Τεχνικός<input value={u.technician} onChange={(e) => setUpd({ ...upd, [t.id]: { ...u, technician: e.target.value } })} className={field} /></label>
                <label className={label}>SoftOne job<input value={u.erpJob} onChange={(e) => setUpd({ ...upd, [t.id]: { ...u, erpJob: e.target.value } })} className={`${field} font-mono`} /></label>
                <button type="button" disabled={pending} onClick={() => run(() => updateTicket(c.id, t.id, { ...u, scheduledAt: toIso(u.scheduledAt) }), "Ενημερώθηκε.")} className={btn}><Check className="size-4" aria-hidden /> Ενημέρωση</button>
                <label className="@2xl:col-span-6 inline-flex items-center gap-2 text-[length:var(--fs-13)] font-semibold text-eu-ink-2"><input type="checkbox" checked={u.notify} onChange={(e) => setUpd({ ...upd, [t.id]: { ...u, notify: e.target.checked } })} className="size-4" /> Email στον πελάτη σε νέο ραντεβού, ολοκλήρωση ή ακύρωση · <a href={`/admin/service/${t.id}`} className="text-eu-blue underline">πλήρης καρτέλα αιτήματος</a></label>
              </div>
            )}
          </li>
        ); })}
        {!c.tickets.length && <li className="text-eu-muted">Κανένα αίτημα service.</li>}
      </ul>
    </Card>
  );
}

function ConsentsTab({ c, canWrite, run, pending, sub }: { c: Any; canWrite: boolean; run: Any; pending: boolean; sub?: React.ReactNode }) {
  const latest = (topic: string, channel: string) => c.consents.find((x: Any) => x.topic === topic && x.channel === channel);
  return (
    <>
      <Card title="Τρέχουσες συγκαταθέσεις" sub={sub} right={<Link href={`/admin/customers/${c.id}/consent-proof`} target="_blank" className={btn2}><Printer className="size-4" aria-hidden /> Απόδειξη συναίνεσης (εκτύπωση)</Link>}>
        <div className="overflow-x-auto"><table className="w-full text-[length:var(--fs-14)]"><thead><tr className="text-left text-eu-muted"><th className="py-1">Θέμα</th><th>Κανάλι</th><th>Κατάσταση</th><th>Από</th><th>Αποδεικτικά</th>{canWrite && <th />}</tr></thead><tbody>
          {CONSENT_TOPICS.flatMap((t) => t.channels.map((ch) => { const l = latest(t.topic, ch); return (
            <tr key={`${t.topic}-${ch}`} className="border-t border-eu-line-2">
              <td className="py-2 font-bold">{t.label}</td><td>{ch}</td>
              <td className={l ? (l.granted ? "text-eu-green font-bold" : "text-eu-red font-bold") : "text-eu-muted"}>{l ? (l.granted ? "Ναι" : "Όχι") : "Δεν ρωτήθηκε"}</td>
              <td className="tabular-nums text-eu-ink-2">{l ? `${dt(l.at)} · ${l.source} · ${l.method}` : "—"}</td>
              <td className="text-eu-muted text-[length:var(--fs-13)]">{l ? [l.ip, l.os, l.browser, l.textVersion ? `κείμενο v${l.textVersion}` : null].filter(Boolean).join(" · ") : "—"}</td>
              {canWrite && <td className="text-right"><button type="button" disabled={pending || c.status === "anonymised"} onClick={() => run(() => setConsent(c.id, t.topic, ch, !(l?.granted ?? false)), "Καταγράφηκε.")} className={btn2}>{l?.granted ? "Ανάκληση" : "Καταγραφή συναίνεσης"}</button></td>}
            </tr>
          ); }))}
        </tbody></table></div>
        <p className="m-0 text-eu-muted text-[length:var(--fs-13)]">Κάθε αλλαγή προσθέτει νέα γραμμή στο ledger με IP, λειτουργικό, browser, συσκευή, URL και hash του κειμένου που δόθηκε. Οι αλλαγές από τη διαχείριση καταγράφονται με τον χρήστη που τις έκανε.</p>
      </Card>
      <Card title={`Ledger συναινέσεων (${c.consents.length})`}>
        <div className="overflow-x-auto"><table className="w-full text-[length:var(--fs-13)]"><thead><tr className="text-left text-eu-muted"><th className="py-1">Πότε</th><th>Θέμα / κανάλι</th><th>Απόφαση</th><th>Μέθοδος · πηγή</th><th>Κείμενο</th><th>IP</th><th>Συσκευή</th><th>URL</th></tr></thead><tbody>
          {c.consents.map((x: Any) => <tr key={x.id} className="border-t border-eu-line-2 align-top"><td className="py-1.5 tabular-nums whitespace-nowrap">{dt(x.at)}</td><td>{x.topic} · {x.channel}</td><td className={x.granted ? "text-eu-green font-bold" : "text-eu-red font-bold"}>{x.granted ? "Συναίνεση" : "Ανάκληση"}{x.confirmedAt ? " (επιβεβαιωμένη)" : ""}</td><td>{x.method} · {x.source}{x.staffId ? " · staff" : ""}</td><td className="font-mono" title={x.textHash ?? ""}>{x.textKey ?? "—"} {x.textVersion ?? ""}{x.textHash ? ` #${x.textHash.slice(0, 8)}` : ""}</td><td className="font-mono">{x.ip ?? "—"}</td><td>{[x.os, x.browser, x.device].filter(Boolean).join(" · ") || "—"}</td><td className="max-w-[200px] truncate" title={x.url ?? ""}>{x.url ?? "—"}</td></tr>)}
        </tbody></table></div>
      </Card>
    </>
  );
}

function LoyaltyTab({ c, canWrite, run, pending, sub }: { c: Any; canWrite: boolean; run: Any; pending: boolean; sub?: React.ReactNode }) {
  const [f, setF] = useState({ points: 0, reason: "manual", note: "" });
  return (
    <Card sub={sub} title={`Πόντοι · υπόλοιπο ${c.loyaltyPoints.toLocaleString("el-GR")}`}>
      {canWrite && <div className="grid grid-cols-1 @2xl:grid-cols-[140px_180px_minmax(0,1fr)_auto] gap-2 items-end"><label className={label}>Πόντοι (+/−)<input type="number" value={f.points} onChange={(e) => setF({ ...f, points: Number(e.target.value) })} className={field} /></label><label className={label}>Λόγος<select value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} className={field}><option value="manual">Χειροκίνητα</option><option value="order">Παραγγελία</option><option value="review">Αξιολόγηση</option><option value="referral">Σύσταση</option><option value="birthday">Γενέθλια</option><option value="redeem">Εξαργύρωση</option><option value="expire">Λήξη</option><option value="erp">SoftOne</option></select></label><label className={label}>Σημείωση<input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} className={field} /></label><button type="button" disabled={pending} onClick={() => run(() => addLoyalty(c.id, f.points, f.reason, f.note), "Καταχωρήθηκε.")} className={btn}><Plus className="size-4" aria-hidden /> Καταχώρηση</button></div>}
      <table className="w-full text-[length:var(--fs-14)]"><thead><tr className="text-left text-eu-muted"><th className="py-1">Πότε</th><th>Λόγος</th><th>Σημείωση</th><th className="text-right">Πόντοι</th></tr></thead><tbody>{c.loyalty.map((l: Any) => <tr key={l.id} className="border-t border-eu-line-2"><td className="py-1.5 tabular-nums">{dt(l.at)}</td><td>{l.reason}</td><td className="text-eu-ink-2">{l.note ?? ""}</td><td className={`text-right tabular-nums font-bold ${l.points < 0 ? "text-eu-red" : "text-eu-green"}`}>{l.points > 0 ? "+" : ""}{l.points}</td></tr>)}</tbody></table>
    </Card>
  );
}

function NotesTab({ c, canWrite, run, pending, sub }: { c: Any; canWrite: boolean; run: Any; pending: boolean; sub?: React.ReactNode }) {
  const [text, setText] = useState(""); const [pinned, setPinned] = useState(false);
  return (
    <Card title="Εσωτερικές σημειώσεις" sub={sub}>
      {canWrite && <div className="grid gap-2"><textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder="Σημείωση για την ομάδα (δεν τη βλέπει ο πελάτης)" className={`${field} py-2`} /><div className="flex items-center gap-3"><label className="inline-flex items-center gap-2 font-bold text-[length:var(--fs-14)]"><input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} className="size-4 accent-eu-navy" /> Καρφίτσωμα</label><button type="button" disabled={pending || !text.trim()} onClick={() => run(async () => { const r = await addNote(c.id, text, pinned); if (r.ok) { setText(""); setPinned(false); } return r; }, "Προστέθηκε.")} className={btn}><Plus className="size-4" aria-hidden /> Προσθήκη</button></div></div>}
      <ul className="m-0 p-0 list-none grid gap-2">{c.customerNotes.map((n: Any) => <li key={n.id} className={`rounded-xl border p-3 text-[length:var(--fs-14)] ${n.pinned ? "border-eu-yellow bg-eu-yellow/10" : "border-eu-line"}`}><div className="flex items-center gap-2 text-eu-muted text-[length:var(--fs-13)]">{n.pinned && <Pin className="size-3.5 text-eu-navy" aria-hidden />}{n.staffName ?? "staff"} · {dt(n.createdAt)}</div><div className="text-eu-ink whitespace-pre-wrap">{n.text}</div></li>)}{!c.customerNotes.length && <li className="text-eu-muted">Καμία σημείωση.</li>}</ul>
    </Card>
  );
}

function ErpTab({ c, canWrite, erpConfigured, run, pending }: { c: Any; canWrite: boolean; erpConfigured: boolean; run: Any; pending: boolean }) {
  const [q, setQ] = useState({ afm: c.vatNumber ?? "", email: c.email, name: "" });
  const [rows, setRows] = useState<Any[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  return (
    <Card title="SoftOne (CUSTOMER / TRDR)">
      <dl className="m-0 grid grid-cols-[160px_minmax(0,1fr)] gap-x-3 gap-y-1 text-[length:var(--fs-14)]"><dt className="text-eu-muted">Κατάσταση</dt><dd className="m-0 font-bold">{c.erpTrdr ? `Συνδεδεμένος · TRDR ${c.erpTrdr} · CODE ${c.erpCode ?? "—"} · ${c.erpSyncStatus ?? ""}` : "Χωρίς σύνδεση"}</dd><dt className="text-eu-muted">Τελευταίος συγχρονισμός</dt><dd className="m-0">{dt(c.erpSyncedAt)}</dd>{c.erpLastError && <><dt className="text-eu-muted">Σφάλμα</dt><dd className="m-0 text-eu-red">{c.erpLastError}</dd></>}</dl>
      {!erpConfigured && <p className="m-0 rounded-xl bg-eu-yellow/30 text-eu-navy font-bold text-[length:var(--fs-14)] px-3 py-2">Το SoftOne δεν έχει ρυθμιστεί ακόμη (Ρυθμίσεις → SoftOne ERP).</p>}
      {canWrite && (
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={pending || !erpConfigured} onClick={() => run(() => erpPush(c.id), c.erpTrdr ? "Ο πελάτης ενημερώθηκε στο SoftOne." : "Ο πελάτης δημιουργήθηκε στο SoftOne.")} className={btn}><RefreshCw className="size-4" aria-hidden /> {c.erpTrdr ? "Αποστολή αλλαγών στο SoftOne" : "Δημιουργία στο SoftOne"}</button>
          {c.erpTrdr && <button type="button" disabled={pending || !erpConfigured} onClick={() => run(() => erpPull(c.id), "Ενημερώθηκε από το SoftOne.")} className={btn2}><Download className="size-4" aria-hidden /> Ανάκτηση από SoftOne</button>}
        </div>
      )}
      {canWrite && !c.erpTrdr && (
        <div className="rounded-xl bg-eu-surface/60 border border-eu-line p-4 grid gap-3">
          <div className="font-bold text-eu-ink text-[length:var(--fs-14)]">Σύνδεση με υπάρχοντα πελάτη του SoftOne</div>
          <div className="grid grid-cols-1 @2xl:grid-cols-[1fr_1fr_1fr_auto] gap-2 items-end"><label className={label}>ΑΦΜ<input value={q.afm} onChange={(e) => setQ({ ...q, afm: e.target.value })} className={`${field} font-mono`} /></label><label className={label}>Email<input value={q.email} onChange={(e) => setQ({ ...q, email: e.target.value })} className={field} /></label><label className={label}>Επωνυμία<input value={q.name} onChange={(e) => setQ({ ...q, name: e.target.value })} className={field} /></label><button type="button" disabled={pending || !erpConfigured} onClick={() => { setErr(null); erpSearch({ afm: q.afm || undefined, email: q.email || undefined, name: q.name || undefined }).then((r) => (r.ok ? setRows(r.rows) : setErr(r.error))); }} className={btn}><Search className="size-4" aria-hidden /> Αναζήτηση</button></div>
          {err && <p className="m-0 text-eu-red font-bold text-[length:var(--fs-14)]">{err}</p>}
          {rows && (rows.length ? <table className="w-full text-[length:var(--fs-14)]"><thead><tr className="text-left text-eu-muted"><th className="py-1">TRDR</th><th>Κωδικός</th><th>Επωνυμία</th><th>ΑΦΜ</th><th>Email</th><th /></tr></thead><tbody>{rows.map((r) => <tr key={r.TRDR} className="border-t border-eu-line-2"><td className="py-1.5 font-mono">{r.TRDR}</td><td className="font-mono">{r.CODE}</td><td className="font-bold">{r.NAME}</td><td className="font-mono">{r.AFM ?? ""}</td><td>{r.EMAIL ?? ""}</td><td className="text-right"><button type="button" disabled={pending} onClick={() => run(() => erpLink(c.id, String(r.TRDR)), "Συνδέθηκε με το SoftOne.")} className={btn2}><Link2 className="size-4" aria-hidden /> Σύνδεση</button></td></tr>)}</tbody></table> : <p className="m-0 text-eu-muted">Δεν βρέθηκε πελάτης με αυτά τα στοιχεία.</p>)}
        </div>
      )}
      <p className="m-0 text-eu-muted text-[length:var(--fs-13)]">Το e-shop είναι κύριος για συγκαταθέσεις, συσκευές, πόντους, σημειώσεις. Το SoftOne είναι κύριος για ΑΦΜ/ΔΟΥ μετά τη σύνδεση. Αποστολή = read-before-write, επιστροφή και επαλήθευση.</p>
    </Card>
  );
}

function GdprTab({ c, perms, run, pending }: { c: Any; perms: { write: boolean; export: boolean }; run: Any; pending: boolean }) {
  const download = async () => { const r = await gdprExport(c.id); if (!r.ok) return; const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([r.json], { type: "application/json" })); a.download = `gdpr-export-${c.number}.json`; a.click(); };
  return (
    <Card title="Δικαιώματα υποκειμένου (GDPR)">
      <div className="grid grid-cols-1 @2xl:grid-cols-3 gap-3 text-[length:var(--fs-14)]">
        <div className="rounded-xl border border-eu-line p-3 grid gap-2"><b>Πρόσβαση & φορητότητα (άρθρα 15, 20)</b><p className="m-0 text-eu-muted">Πλήρης εξαγωγή των δεδομένων του πελάτη σε JSON: προφίλ, διευθύνσεις, παραγγελίες, συσκευές, service, πόντοι, συναινέσεις με αποδεικτικά, συνδέσεις. Χωρίς εσωτερικές σημειώσεις και κωδικούς.</p>{perms.export && <button type="button" onClick={download} className={btn}><Download className="size-4" aria-hidden /> Εξαγωγή JSON</button>}</div>
        <div className="rounded-xl border border-eu-line p-3 grid gap-2"><b>Διόρθωση & περιορισμός (άρθρα 16, 18)</b><p className="m-0 text-eu-muted">Διόρθωση από την καρτέλα «Προφίλ». Περιορισμός επεξεργασίας = κατάσταση «Μπλοκαρισμένος»: καμία επικοινωνία, καμία επεξεργασία εκτός νομικών υποχρεώσεων.</p></div>
        <div className="rounded-xl border border-eu-red/30 bg-eu-red/5 p-3 grid gap-2"><b className="text-eu-red">Δικαίωμα στη λήθη (άρθρο 17)</b><p className="m-0 text-eu-muted">Ψευδωνυμοποίηση: σβήνονται ονόματα, email, τηλέφωνα, ΑΦΜ, διευθύνσεις, κάρτες, social logins, serial. Διατηρούνται παραγγελίες (φορολογική υποχρέωση), το ledger συναινέσεων και τα logins με hash IP ως αποδεικτικά (έννομο συμφέρον, άρθρο 17.3). Μη αναστρέψιμο.</p>{perms.write && c.status !== "anonymised" && <button type="button" disabled={pending} onClick={() => prompt(`Γράψε ΔΙΑΓΡΑΦΗ για να ανωνυμοποιήσεις τον πελάτη ${c.email}`) === "ΔΙΑΓΡΑΦΗ" && run(() => gdprAnonymise(c.id), "Ο πελάτης ανωνυμοποιήθηκε.")} className={`${btn} bg-eu-red hover:bg-eu-red/90`}><ShieldAlert className="size-4" aria-hidden /> Ανωνυμοποίηση</button>}{c.status === "anonymised" && <span className="font-bold text-eu-muted">Ανωνυμοποιήθηκε {dt(c.anonymisedAt)}</span>}</div>
      </div>
      <div><b className="text-[length:var(--fs-14)]">Αιτήματα</b>{c.gdprRequests.length ? <table className="w-full text-[length:var(--fs-14)] mt-1"><thead><tr className="text-left text-eu-muted"><th className="py-1">Αριθμός</th><th>Είδος</th><th>Κατάσταση</th><th>Υποβολή</th><th>Προθεσμία</th></tr></thead><tbody>{c.gdprRequests.map((g: Any) => <tr key={g.id} className="border-t border-eu-line-2"><td className="py-1.5"><Link href="/admin/gdpr" className="font-bold text-eu-navy hover:underline">{g.number}</Link></td><td>{g.type}</td><td>{g.status}</td><td>{d(g.requestedAt)}</td><td className={new Date(g.dueAt) < new Date() && g.status !== "done" ? "text-eu-red font-bold" : ""}>{d(g.dueAt)}</td></tr>)}</tbody></table> : <p className="m-0 text-eu-muted text-[length:var(--fs-14)]">Κανένα αίτημα. Τα αιτήματα καταχωρούνται στη σελίδα <Link href="/admin/gdpr" className="text-eu-blue underline">GDPR</Link> με προθεσμία 30 ημερών.</p>}</div>
    </Card>
  );
}
