import "server-only";
import { db } from "@/lib/db";
import { swrMap } from "@/lib/cache/swr";
import type { Tone, TrendLine, WidgetData } from "./catalog";
import { athensHour, athensWeekday, buckets, dayKey, dayStart, parsePeriod, type Period } from "./period";
import { delta, dec, dur, eur, median, num, pct } from "./fmt";

/**
 * Αναλύσεις περιόδου για το dashboard (Πωλήσεις, Λειτουργία, Αποστολές). Ένα ερώτημα παραγγελιών ανά περίοδο και
 * κατάστημα (κρυφή μνήμη 30″) τροφοδοτεί όλες τις κάρτες· κάθε κάρτα συγκρίνει με την προηγούμενη ίδια περίοδο.
 * Τζίρος = σύνολο παραγγελιών που πληρώθηκαν/εκτελούνται/παραδόθηκαν (όχι ακυρωμένες ή απλήρωτες).
 */
const LIVE = new Set(["paid", "processing", "shipped", "ready-for-pickup", "delivered"]);
const EXECUTED = new Set(["shipped", "ready-for-pickup", "delivered"]);
const ONLINE = new Set(["card", "instalments", "iris", "no-card-loan"]);
const FUL: Record<string, string> = { courier: "Courier", freight: "Μεταφορική", "click-collect": "Παραλαβή από κατάστημα", appointment: "Ραντεβού" };
const PAY: Record<string, string> = { paypal: "PayPal", apple: "Apple Pay", google: "Google Pay", card: "Κάρτα", instalments: "Άτοκες δόσεις", iris: "IRIS", "bank-transfer": "Τραπεζική κατάθεση", bank: "Τραπεζική κατάθεση", cod: "Αντικαταβολή", "no-card-loan": "Δάνειο χωρίς κάρτα", store: "Στο κατάστημα" };
const CARRIER: Record<string, { name: string; color: string }> = {
  // σταθερή σειρά χρωμάτων κατά χρήση· το γκρι μένει για τη «προηγούμενη περίοδο», όχι για courier σε χρήση
  geniki: { name: "Γενική Ταχυδρομική", color: "#2F5FB3" }, asap: { name: "ASAP", color: "#2E8B57" }, elta: { name: "ΕΛΤΑ Courier", color: "#C98A00" },
  boxnow: { name: "BOX NOW", color: "#8A6FC9" }, acs: { name: "ACS", color: "#7A8AA8" },
};
const WEEK = ["Δευ", "Τρί", "Τετ", "Πέμ", "Παρ", "Σάβ", "Κυρ"];
const WEEK_FULL = ["Δευτέρα", "Τρίτη", "Τετάρτη", "Πέμπτη", "Παρασκευή", "Σάββατο", "Κυριακή"];
const H3 = ["00–03", "03–06", "06–09", "09–12", "12–15", "15–18", "18–21", "21–24"];
const ordersLink = (p: Period, v: string) => `/admin/orders?v=${v}&from=${p.fromYmd}&to=${p.toYmd}`;
const hoursBetween = (a: Date, b: Date) => (b.getTime() - a.getTime()) / 3_600_000;

/* ---------------- βάση: παραγγελίες της περιόδου + της προηγούμενης ---------------- */
async function fetchBase(p: Period, store: string | null) {
  const from = new Date(Math.min(p.prevFrom.getTime(), dayStart(27).getTime())); // ≥ 28 ημέρες για τον θερμικό χάρτη
  const [orders, audits, ships, cats] = await Promise.all([
    db.order.findMany({
      where: { createdAt: { gte: from, lte: p.to }, ...(store ? { pickupStoreId: store } : {}) },
      select: {
        id: true, status: true, total: true, discountTotal: true, couponCode: true, fulfilment: true, paymentMethod: true, customerId: true, createdAt: true, shipping: true,
        pickupStore: { select: { id: true, name: true } }, customer: { select: { firstPurchaseAt: true } }, payment: { select: { status: true } }, erpSync: { select: { status: true } },
        paymentEvents: { select: { kind: true, at: true } },
        lines: { select: { qty: true, unitPrice: true, lineTotal: true, isGift: true, promotions: true, variant: { select: { product: { select: { id: true, title: true, stock: true, categoryId: true, brand: { select: { name: true } } } } } } } },
      },
    }),
    db.auditLog.findMany({ where: { action: "order.status", entity: "Order", createdAt: { gte: from } }, select: { entityId: true, staffId: true, after: true, createdAt: true } }),
    db.shipment.groupBy({ by: ["orderId"], where: { createdAt: { gte: from } }, _min: { createdAt: true } }),
    db.category.findMany({ select: { id: true, name: true, parentId: true, depth: true } }),
  ]);
  const byAudit = new Map<string, { to: string; at: Date; staff: boolean }[]>();
  for (const a of audits) if (a.entityId) (byAudit.get(a.entityId) ?? byAudit.set(a.entityId, []).get(a.entityId)!).push({ to: String((a.after as { status?: string } | null)?.status ?? ""), at: a.createdAt, staff: !!a.staffId });
  const firstShip = new Map(ships.map((s) => [s.orderId, s._min.createdAt!]));
  const cat = new Map(cats.map((c) => [c.id, c]));
  /** κατηγορία δεύτερου επιπέδου (π.χ. «Ψυγεία» αντί για «Ψυγειοκαταψύκτες 60 εκ.») */
  const group = (id: string) => { let c = cat.get(id); while (c && c.depth > 1 && c.parentId && cat.get(c.parentId)) c = cat.get(c.parentId)!; return c ? { id: c.id, name: c.name } : { id, name: "Χωρίς κατηγορία" }; };
  const rows = orders.map((o) => {
    const ev = o.paymentEvents;
    const paidAt = ev.filter((e) => e.kind === "paid").sort((a, b) => +a.at - +b.at)[0]?.at;
    const au = byAudit.get(o.id) ?? [];
    const execAt = [au.filter((a) => EXECUTED.has(a.to)).map((a) => a.at), firstShip.get(o.id)].flat().filter((d): d is Date => !!d).sort((a, b) => +a - +b)[0];
    const start = paidAt ?? (ONLINE.has(o.paymentMethod ?? "") ? undefined : o.createdAt);
    const sh = (o.shipping ?? {}) as { region?: string; city?: string };
    return {
      ...o, total: Number(o.total), discount: Number(o.discountTotal), live: LIVE.has(o.status), paidAt, execAt,
      execH: start && execAt && execAt >= start ? hoursBetween(start, execAt) : null,
      region: (sh.region || sh.city || "").trim() || null,
      staffCancel: au.some((a) => a.to === "cancelled" && a.staff),
      lines: o.lines.filter((l) => !l.isGift).map((l) => ({ qty: l.qty, value: l.lineTotal != null ? Number(l.lineTotal) : Number(l.unitPrice) * l.qty, product: l.variant.product, group: group(l.variant.product.categoryId), promos: (Array.isArray(l.promotions) ? l.promotions : []) as { promotionId?: string; label?: string; code?: string; amount?: number }[] })),
    };
  });
  return { rows, from };
}
type Base = Awaited<ReturnType<typeof fetchBase>>;
type Row = Base["rows"][number];
const baseCache = swrMap<Base>(30_000, { maxStaleMs: 5 * 60_000, max: 60 });
const base = (p: Period, store: string | null) => baseCache(`${p.id}:${store ?? ""}`, () => fetchBase(p, store));

const inCur = (p: Period) => (o: { createdAt: Date }) => o.createdAt >= p.from && o.createdAt <= p.to;
const inPrev = (p: Period) => (o: { createdAt: Date }) => o.createdAt >= p.prevFrom && o.createdAt < p.prevTo;
const sum = <T,>(a: T[], f: (x: T) => number) => a.reduce((s, x) => s + f(x), 0);

/** Γιατί ακυρώθηκε μια παραγγελία (από τα γεγονότα πληρωμής και το ιστορικό κατάστασης). */
function cancelReason(o: Row) {
  const kinds = new Set(o.paymentEvents.map((e) => e.kind));
  if (kinds.has("paid")) return "Ακυρώθηκε μετά την πληρωμή";
  if (o.staffCancel) return "Ακύρωση από το προσωπικό";
  if (kinds.has("failed")) return "Η πληρωμή απορρίφθηκε";
  if (kinds.has("started")) return "Άνοιξε την πληρωμή και δεν ολοκλήρωσε";
  return ONLINE.has(o.paymentMethod ?? "") ? "Δεν άνοιξε καν τη σελίδα πληρωμής" : "Ακυρώθηκε χωρίς πληρωμή";
}

/** Κατάταξη: τα πρώτα `top` + «Άλλες N» σε μία γραμμή. */
function ranked(cur: Map<string, number>, prev: Map<string, number> | null, show: (v: number) => string, top = 7, otherLabel = (n: number) => `Άλλες ${n}`, upIsGood: boolean | null = true) {
  const total = sum([...cur.values()], (v) => v);
  const list = [...cur.entries()].sort((a, b) => b[1] - a[1]);
  const out: NonNullable<WidgetData["rank"]> = list.slice(0, top).map(([k, v]) => ({ label: k, value: v, display: show(v), share: total ? (v / total) * 100 : 0, delta: prev ? delta(v, prev.get(k) ?? 0, upIsGood) : undefined }));
  const rest = list.slice(top);
  if (rest.length) { const v = sum(rest, (r) => r[1]); out.push({ label: otherLabel(rest.length), value: v, display: show(v), share: total ? (v / total) * 100 : 0, other: true }); }
  return out;
}
const add = (m: Map<string, number>, k: string, v: number) => m.set(k, (m.get(k) ?? 0) + v);

/** Γραμμές τάσης: περίοδος (έως το τώρα) πάνω στην προηγούμενη. */
function trendOf(p: Period, cur: Row[], prev: Row[], val: (o: Row) => number, at: (o: Row) => Date | null | undefined = (o) => o.createdAt) {
  const b = buckets(p);
  const c = Array<number>(b.n).fill(0), pv = Array<number>(b.n).fill(0);
  for (const o of cur) { const t = at(o); if (t && t >= p.from && t <= p.to) { const i = b.index(t); if (i >= 0 && i < b.n) c[i] += val(o); } }
  for (const o of prev) { const t = at(o); if (t && t >= p.prevFrom && t < p.prevTo) { const i = b.index(t, true); if (i >= 0 && i < b.n) pv[i] += val(o); } }
  const last = p.bucket === "hour" ? athensHour(p.to) : b.index(p.to);
  return { b, cur: c.map((v, i) => (i <= last ? v : null)), prev: pv };
}

/* ======================= Πωλήσεις ======================= */
async function computeSales(p: Period, store: string | null): Promise<Record<string, WidgetData>> {
  const { rows } = await base(p, store);
  const all = rows.filter(inCur(p)), allPrev = rows.filter(inPrev(p));
  const cur = all.filter((o) => o.live), prev = allPrev.filter((o) => o.live);
  const rev = sum(cur, (o) => o.total), revPrev = sum(prev, (o) => o.total);
  const n = cur.length, nPrev = prev.length;
  const aov = n ? rev / n : 0, aovPrev = nPrev ? revPrev / nPrev : 0;
  const units = sum(cur, (o) => sum(o.lines, (l) => l.qty)), unitsPrev = sum(prev, (o) => sum(o.lines, (l) => l.qty));
  const cancelled = all.filter((o) => o.status === "cancelled"), cancelledPrev = allPrev.filter((o) => o.status === "cancelled");
  const decided = all.filter((o) => o.status !== "pending"), decidedPrev = allPrev.filter((o) => o.status !== "pending");
  const cRate = decided.length ? (cancelled.length / decided.length) * 100 : 0, cRatePrev = decidedPrev.length ? (cancelledPrev.length / decidedPrev.length) * 100 : 0;
  const pending = all.filter((o) => o.status === "pending").length;
  const disc = sum(cur, (o) => o.discount), discPrev = sum(prev, (o) => o.discount);
  const dRev = delta(rev, revPrev);

  /* κατηγορίες / μάρκες / προϊόντα */
  const catCur = new Map<string, number>(), catPrev = new Map<string, number>(), brandCur = new Map<string, number>(), brandPrev = new Map<string, number>();
  const prod = new Map<string, { id: string; title: string; stock: number; group: string; qty: number; value: number }>();
  for (const o of cur) for (const l of o.lines) {
    add(catCur, l.group.name, l.value); add(brandCur, l.product.brand?.name ?? "—", l.value);
    const e = prod.get(l.product.id) ?? prod.set(l.product.id, { id: l.product.id, title: l.product.title, stock: l.product.stock, group: l.group.name, qty: 0, value: 0 }).get(l.product.id)!;
    e.qty += l.qty; e.value += l.value;
  }
  for (const o of prev) for (const l of o.lines) { add(catPrev, l.group.name, l.value); add(brandPrev, l.product.brand?.name ?? "—", l.value); }
  const topProducts = [...prod.values()].sort((a, b) => b.value - a.value).slice(0, 10);
  const media = topProducts.length ? await db.media.findMany({ where: { productId: { in: topProducts.map((t) => t.id) }, hidden: false, kind: "image" }, orderBy: { sortNo: "asc" }, distinct: ["productId"], select: { productId: true, url: true, thumbUrl: true } }) : [];
  const img = new Map(media.map((m) => [m.productId, m.thumbUrl ?? m.url]));

  /* ακυρώσεις */
  const reasons = new Map<string, number>();
  for (const o of cancelled) add(reasons, cancelReason(o), 1);
  const topReason = [...reasons.entries()].sort((a, b) => b[1] - a[1])[0];

  /* θερμικός χάρτης: ≥ 28 ημέρες για να έχει νόημα */
  const heatFrom = p.to.getTime() - p.from.getTime() >= 27 * 86_400_000 ? p.from : dayStart(27);
  const heat = Array.from({ length: 7 }, () => Array<number>(8).fill(0));
  for (const o of rows) if (o.live && o.createdAt >= heatFrom && o.createdAt <= p.to) heat[athensWeekday(o.createdAt)][Math.floor(athensHour(o.createdAt) / 3)]++;
  let peak = { d: 0, h: 0, v: 0 };
  heat.forEach((r, d) => r.forEach((v, h) => { if (v > peak.v) peak = { d, h, v }; }));

  /* τρόπος παράδοσης / πληρωμής / πελάτες / περιοχές / καταστήματα */
  const ful = new Map<string, number>();
  for (const o of cur) add(ful, FUL[o.fulfilment] ?? o.fulfilment, 1);
  const payAll = new Map<string, { n: number; ok: number; v: number }>();
  for (const o of all) { const k = PAY[o.paymentMethod ?? ""] ?? (o.paymentMethod || "Άγνωστος"); const e = payAll.get(k) ?? payAll.set(k, { n: 0, ok: 0, v: 0 }).get(k)!; e.n++; if (o.live) { e.ok++; e.v += o.total; } }
  const custIds = [...new Set(cur.map((o) => o.customerId).filter((x): x is string => !!x))];
  const before = custIds.length ? await db.order.groupBy({ by: ["customerId"], where: { customerId: { in: custIds }, status: { in: [...LIVE] }, createdAt: { lt: p.from } }, _count: { _all: true } }) : [];
  const returning = new Set(before.map((b) => b.customerId));
  const cust = { fresh: { n: 0, v: 0 }, back: { n: 0, v: 0 }, guest: { n: 0, v: 0 } };
  for (const o of cur) { const k = !o.customerId ? "guest" : returning.has(o.customerId) || (o.customer?.firstPurchaseAt && o.customer.firstPurchaseAt < p.from) ? "back" : "fresh"; cust[k].n++; cust[k].v += o.total; }
  const regCur = new Map<string, number>(), regPrev = new Map<string, number>();
  for (const o of cur) if (o.region && o.fulfilment !== "click-collect") add(regCur, o.region, o.total);
  for (const o of prev) if (o.region && o.fulfilment !== "click-collect") add(regPrev, o.region, o.total);
  const stCur = new Map<string, number>(), stPrev = new Map<string, number>();
  for (const o of cur) if (o.fulfilment === "click-collect" && o.pickupStore) add(stCur, o.pickupStore.name, 1);
  for (const o of prev) if (o.fulfilment === "click-collect" && o.pickupStore) add(stPrev, o.pickupStore.name, 1);

  /* προσφορές & κουπόνια */
  const promo = new Map<string, { amount: number; orders: Set<string> }>();
  for (const o of cur) for (const l of o.lines) for (const pr of l.promos) {
    const k = pr.label || pr.code || "Προσφορά";
    const e = promo.get(k) ?? promo.set(k, { amount: 0, orders: new Set() }).get(k)!;
    e.amount += Number(pr.amount ?? 0); e.orders.add(o.id);
  }
  const withCoupon = cur.filter((o) => o.couponCode);
  const withPromo = cur.filter((o) => o.discount > 0).length;

  /* καλάθια χωρίς παραγγελία (τουλάχιστον 1 ώρα ανενεργά) */
  const cartTo = new Date(Math.min(p.to.getTime(), Date.now() - 3_600_000));
  const [carts, reminded] = await Promise.all([
    store ? Promise.resolve([]) : db.cart.findMany({ where: { updatedAt: { gte: p.from, lte: cartTo }, lines: { some: {} } }, take: 5000, select: { customerId: true, remindedAt: true, lines: { select: { qty: true, variant: { select: { price: true } } } } } }),
    store ? Promise.resolve([]) : db.cart.findMany({ where: { remindedAt: { gte: p.from, lte: p.to }, customerId: { not: null } }, take: 5000, select: { customerId: true, remindedAt: true } }),
  ]);
  const cartValue = sum(carts, (c) => sum(c.lines, (l) => l.qty * Number(l.variant.price)));
  const known = carts.filter((c) => c.customerId);
  const notReminded = known.filter((c) => !c.remindedAt);
  const recovered = reminded.length ? await db.order.findMany({ where: { customerId: { in: reminded.map((r) => r.customerId!) }, createdAt: { gte: p.from }, status: { in: [...LIVE] } }, select: { customerId: true, createdAt: true } }) : [];
  const back = reminded.filter((r) => recovered.some((o) => o.customerId === r.customerId && o.createdAt > r.remindedAt!)).length;

  /* ---- συμπεράσματα ---- */
  const insights: NonNullable<WidgetData["insights"]> = [];
  if (cRate >= 20 && cancelled.length >= 3) insights.push({ tone: "bad", text: `**${num(cancelled.length)} από ${num(decided.length)}** παραγγελίες ακυρώθηκαν (${pct(cRate)}). Συχνότερη αιτία: **${topReason?.[0].toLowerCase()}**.`, href: ordersLink(p, "closed"), cta: "Δες τις ακυρωμένες" });
  if (dRev && revPrev) {
    const diffs = [...new Set([...catCur.keys(), ...catPrev.keys()])].map((k) => [k, (catCur.get(k) ?? 0) - (catPrev.get(k) ?? 0)] as const).sort((a, b) => (dRev.dir === "down" ? a[1] - b[1] : b[1] - a[1]));
    const lead = diffs[0];
    const word = dRev.text.startsWith("×") ? `${dRev.text.replace("×", "")} φορές πάνω` : dRev.dir === "up" ? `ανέβηκε ${dRev.text.replace("+", "")}` : dRev.dir === "down" ? `έπεσε ${dRev.text.replace("-", "")}` : "έμεινε σταθερός";
    insights.push({ tone: dRev.dir === "down" ? "warn" : dRev.dir === "up" ? "ok" : "info", text: `Ο τζίρος **${word}** έναντι ${p.prevLabel}${lead && Math.abs(lead[1]) > 0 && dRev.dir !== "flat" ? ` — κυρίως από **${lead[0]}** (${lead[1] > 0 ? "+" : "−"}${eur(Math.abs(lead[1]))})` : ""}.`, href: undefined });
  }
  const outTop = topProducts.slice(0, 5).find((t) => t.stock <= 0);
  if (outTop) insights.push({ tone: "warn", text: `Το **${outTop.title}** είναι στα 5 προϊόντα με τον μεγαλύτερο τζίρο αλλά **εξαντλήθηκε**.`, href: `/admin/catalog/${outTop.id}`, cta: "Άνοιξε το προϊόν" });
  if (notReminded.length >= 3) insights.push({ tone: "warn", text: `**${num(notReminded.length)} καλάθια** πελατών με λογαριασμό έμειναν χωρίς παραγγελία και χωρίς υπενθύμιση.` });
  if (peak.v >= 3) insights.push({ tone: "info", text: `Οι περισσότερες αγορές γίνονται **${WEEK_FULL[peak.d]} ${H3[peak.h].replace("–", ":00–")}:00** — καλή ώρα για newsletter και νέες προσφορές.` });
  if (!insights.length) insights.push({ tone: "muted", text: n ? "Τίποτα ασυνήθιστο σε αυτή την περίοδο." : "Δεν υπάρχουν ακόμη πωλήσεις σε αυτή την περίοδο." });
  const order: Tone[] = ["bad", "warn", "ok", "info", "muted"];
  insights.sort((a, b) => order.indexOf(a.tone) - order.indexOf(b.tone));

  const tRev = trendOf(p, cur, prev, (o) => o.total), tN = trendOf(p, cur, prev, () => 1);
  const lines = (t: ReturnType<typeof trendOf>): TrendLine[] => [{ label: p.label, values: t.cur, style: "main" }, { label: p.prevLabel, values: t.prev, style: "prev" }];

  return {
    "sx-insights": { insights: insights.slice(0, 4) },
    "sx-kpis": {
      kpis: [
        { label: "Τζίρος", value: eur(rev), delta: dRev, vs: `έναντι ${eur(revPrev)}`, verdict: !n ? "Καμία πώληση ακόμη" : dRev?.dir === "down" ? "Χαμηλότερα από την προηγούμενη περίοδο" : dRev?.dir === "up" ? "Καλύτερα από την προηγούμενη περίοδο" : "Ίδια με την προηγούμενη περίοδο" },
        { label: "Παραγγελίες", value: num(n), delta: delta(n, nPrev), vs: `έναντι ${num(nPrev)}`, verdict: pending ? `και ${num(pending)} περιμένουν πληρωμή` : undefined, href: ordersLink(p, "all") },
        { label: "Μέση παραγγελία", value: eur(aov), delta: delta(aov, aovPrev, null), vs: `έναντι ${eur(aovPrev)}` },
        { label: "Τεμάχια ανά παραγγελία", value: n ? dec(units / n) : "—", delta: delta(n ? units / n : 0, nPrev ? unitsPrev / nPrev : 0, null), vs: nPrev ? `έναντι ${dec(unitsPrev / nPrev)}` : undefined },
        { label: "Ακυρώσεις", value: pct(cRate), delta: delta(cRate, cRatePrev, false, true), vs: `έναντι ${pct(cRatePrev)}`, tone: cRate >= 25 ? "bad" : cRate >= 15 ? "warn" : undefined, verdict: cRate >= 25 ? "Πολύ υψηλό — δες γιατί" : cRate >= 15 ? "Υψηλότερο από το συνηθισμένο" : "Σε φυσιολογικά επίπεδα", href: ordersLink(p, "closed") },
        { label: "Έκπτωση που δόθηκε", value: eur(disc), delta: delta(disc, discPrev, null), vs: rev ? `${pct((disc / (rev + disc)) * 100, 1)} της αξίας` : undefined },
      ],
    },
    "sx-trend": {
      trend: { labels: tRev.b.labels, full: tRev.b.full, partial: true, metrics: [{ key: "rev", label: "Τζίρος", money: true, lines: lines(tRev) }, { key: "n", label: "Παραγγελίες", lines: lines(tN) }] },
      empty: n || nPrev ? undefined : "Καμία παραγγελία σε αυτή ή στην προηγούμενη περίοδο.",
    },
    "sx-categories": { rank: ranked(catCur, catPrev, (v) => eur(v), 7, (k) => `Άλλες ${k} κατηγορίες`), empty: catCur.size ? undefined : "Καμία πώληση στην περίοδο." },
    "sx-brands": { rank: ranked(brandCur, brandPrev, (v) => eur(v), 7, (k) => `Άλλες ${k} μάρκες`), empty: brandCur.size ? undefined : "Καμία πώληση στην περίοδο." },
    "sx-products": {
      table: { head: ["Προϊόν", "Τεμ.", "Τζίρος", "Απόθεμα"], rows: topProducts.map((t) => ({ title: t.title, sub: t.group, img: img.get(t.id), cells: [num(t.qty), eur(t.value), t.stock > 0 ? num(t.stock) : "0"], badge: t.stock <= 0 ? "εξαντλήθηκε" : t.stock <= 3 ? "λίγα" : undefined, tone: t.stock <= 0 ? "bad" : t.stock <= 3 ? "warn" : undefined, href: `/admin/catalog/${t.id}` })) },
      empty: topProducts.length ? undefined : "Καμία πώληση στην περίοδο.",
    },
    "sx-cancel": {
      verdict: cancelled.length ? { tone: cRate >= 25 ? "bad" : cRate >= 15 ? "warn" : "ok", text: `${num(cancelled.length)} ακυρώσεις (${pct(cRate)} των παραγγελιών)${topReason ? ` — οι περισσότερες: ${topReason[0].toLowerCase()}` : ""}.` } : undefined,
      rank: ranked(reasons, null, (v) => `${num(v)}`, 6, (k) => `Άλλες ${k}`),
      stats: cancelled.length ? [{ label: "Αξία ακυρωμένων", value: eur(sum(cancelled, (o) => o.total)) }, { label: "Περιμένουν πληρωμή τώρα", value: num(pending), tone: pending ? "warn" : "ok", href: ordersLink(p, "new") }] : undefined,
      href: ordersLink(p, "closed"), hrefLabel: "Ακυρωμένες παραγγελίες",
      empty: cancelled.length ? undefined : "Καμία ακύρωση στην περίοδο.",
    },
    "sx-hours": {
      heat: { rows: WEEK, cols: H3, values: heat, unit: "παραγγελίες" },
      note: heatFrom === p.from ? undefined : "Από τις τελευταίες 28 ημέρες, για να φαίνεται το μοτίβο.",
      empty: peak.v ? undefined : "Δεν υπάρχουν ακόμη αρκετές παραγγελίες.",
    },
    "sx-fulfilment": { mix: [...ful.entries()].sort((a, b) => b[1] - a[1]).map(([label, value]) => ({ label, value, display: `${num(value)} παραγγ.` })), empty: n ? undefined : "Καμία παραγγελία στην περίοδο." },
    "sx-payment": {
      rank: [...payAll.entries()].sort((a, b) => b[1].ok - a[1].ok).map(([label, e]) => ({ label, value: e.ok, display: `${num(e.ok)}`, share: n ? (e.ok / n) * 100 : 0, sub: `${num(e.ok)} από ${num(e.n)} ολοκληρώθηκαν`, tone: e.n >= 3 && e.ok / e.n < 0.6 ? "warn" : undefined })),
      empty: all.length ? undefined : "Καμία παραγγελία στην περίοδο.",
    },
    "sx-customers": {
      mix: [{ label: "Νέοι πελάτες", value: cust.fresh.n }, { label: "Ξαναγοράζουν", value: cust.back.n }, { label: "Χωρίς λογαριασμό", value: cust.guest.n }].filter((m) => m.value).map((m) => ({ ...m, display: `${num(m.value)} παραγγ.` })),
      stats: n ? [{ label: "Τζίρος από όσους ξαναγοράζουν", value: eur(cust.back.v) }] : undefined,
      empty: n ? undefined : "Καμία παραγγελία στην περίοδο.",
    },
    "sx-regions": { rank: ranked(regCur, regPrev, (v) => eur(v), 6, (k) => `Άλλες ${k} περιοχές`), empty: regCur.size ? undefined : "Καμία αποστολή στην περίοδο." },
    "sx-stores": { rank: ranked(stCur, stPrev, (v) => `${num(v)} παραγγ.`, 7, (k) => `Άλλα ${k} καταστήματα`), empty: stCur.size ? undefined : "Καμία παραλαβή από κατάστημα στην περίοδο." },
    "sx-promos": {
      stats: [
        { label: "Παραγγελίες με έκπτωση", value: `${num(withPromo)} από ${num(n)}` },
        { label: "Με κουπόνι", value: num(withCoupon.length) },
      ],
      rank: [...promo.entries()].sort((a, b) => b[1].orders.size - a[1].orders.size).slice(0, 5).map(([label, e]) => ({ label, value: e.orders.size, display: `${num(e.orders.size)} παραγγ.`, sub: `έκπτωση ${eur(e.amount)}` })),
      href: "/admin/prosfores", hrefLabel: "Προσφορές",
      empty: promo.size || withCoupon.length ? undefined : "Καμία προσφορά δεν χρησιμοποιήθηκε στην περίοδο.",
    },
    "sx-carts": store ? { empty: "Δεν αφορά το κατάστημα." } : {
      kpis: [
        { label: "Έμειναν", value: num(carts.length), vs: `αξία ${eur(cartValue)}` },
        { label: "Με email για υπενθύμιση", value: num(known.length), verdict: notReminded.length ? `${num(notReminded.length)} χωρίς υπενθύμιση` : undefined, tone: notReminded.length ? "warn" : undefined },
        { label: "Γύρισαν μετά την υπενθύμιση", value: num(back), vs: reminded.length ? `από ${num(reminded.length)} υπενθυμίσεις (${pct((back / reminded.length) * 100)})` : "καμία υπενθύμιση" },
      ],
    },
  };
}
const salesCache = swrMap<Record<string, WidgetData>>(30_000, { maxStaleMs: 5 * 60_000, max: 60 });
export const salesPack = (p: Period, store: string | null) => salesCache(`${p.id}:${store ?? ""}`, () => computeSales(p, store));

/* ======================= Λειτουργία ======================= */
async function computeOps(p: Period, store: string | null): Promise<Record<string, WidgetData>> {
  const { rows } = await base(p, store);
  const cur = rows.filter(inCur(p)), prev = rows.filter(inPrev(p));
  const execCur = cur.map((o) => o.execH).filter((h): h is number => h != null), execPrev = prev.map((o) => o.execH).filter((h): h is number => h != null);
  const mCur = median(execCur), mPrev = median(execPrev);
  const in24 = execCur.length ? (execCur.filter((h) => h <= 24).length / execCur.length) * 100 : null, in24Prev = execPrev.length ? (execPrev.filter((h) => h <= 24).length / execPrev.length) * 100 : null;
  const liveCur = cur.filter((o) => o.live), livePrev = prev.filter((o) => o.live);
  const erpOk = liveCur.filter((o) => o.erpSync?.status === "sent").length, erpFail = liveCur.filter((o) => o.erpSync?.status === "failed").length;
  const openW = { status: { in: ["paid", "processing"] }, ...(store ? { pickupStoreId: store } : {}) };
  const [open, late, svc, svcPrev, ret, retPrev, queue, stores] = await Promise.all([
    db.order.count({ where: openW }),
    db.order.count({ where: { ...openW, createdAt: { lt: new Date(Date.now() - 48 * 3_600_000) } } }),
    db.serviceTicket.count({ where: { createdAt: { gte: p.from, lte: p.to }, ...(store ? { storeId: store } : {}) } }),
    db.serviceTicket.count({ where: { createdAt: { gte: p.prevFrom, lt: p.prevTo }, ...(store ? { storeId: store } : {}) } }),
    db.return.count({ where: { createdAt: { gte: p.from, lte: p.to }, ...(store ? { order: { pickupStoreId: store } } : {}) } }),
    db.return.count({ where: { createdAt: { gte: p.prevFrom, lt: p.prevTo }, ...(store ? { order: { pickupStoreId: store } } : {}) } }),
    db.order.groupBy({ by: ["pickupStoreId", "status"], where: { fulfilment: "click-collect", status: { in: ["paid", "processing", "ready-for-pickup"] }, ...(store ? { pickupStoreId: store } : {}) }, _count: { _all: true } }),
    db.store.findMany({ select: { id: true, name: true } }),
  ]);
  const erpPct = liveCur.length ? (erpOk / liveCur.length) * 100 : null;

  const tExec = trendOf(p, rows.filter((o) => o.execAt), [], () => 1, (o) => o.execAt);
  const incoming = trendOf(p, rows.filter((o) => o.status !== "cancelled" || o.paidAt), [], () => 1);

  const byFul = new Map<string, number[]>();
  for (const o of cur) if (o.execH != null) (byFul.get(o.fulfilment) ?? byFul.set(o.fulfilment, []).get(o.fulfilment)!).push(o.execH);
  const overall = mCur ?? 0;

  const storeName = new Map(stores.map((s) => [s.id, s.name]));
  const st = new Map<string, { prep: number; ready: number; times: number[] }>();
  const get = (id: string) => st.get(id) ?? st.set(id, { prep: 0, ready: 0, times: [] }).get(id)!;
  for (const q of queue) if (q.pickupStoreId) { const e = get(q.pickupStoreId); if (q.status === "ready-for-pickup") e.ready += q._count._all; else e.prep += q._count._all; }
  for (const o of cur) if (o.fulfilment === "click-collect" && o.pickupStore && o.execH != null) get(o.pickupStore.id).times.push(o.execH);

  return {
    "ops-kpis": {
      kpis: [
        { label: "Ανοιχτές παραγγελίες τώρα", value: num(open), verdict: late ? `${num(late)} περιμένουν πάνω από 48 ώρες` : open ? "Καμία δεν έχει καθυστερήσει" : "Η ουρά είναι άδεια", tone: late ? "bad" : undefined, href: "/admin/orders?v=process" },
        { label: "Χρόνος εκτέλεσης", value: mCur != null ? dur(mCur) : "—", delta: mCur != null && mPrev != null ? delta(mCur, mPrev, false) : undefined, vs: mPrev != null ? `έναντι ${dur(mPrev)}` : undefined, verdict: mCur == null ? "Καμία εκτέλεση στην περίοδο" : mCur <= 24 ? "Μέσα στο 24ωρο" : mCur <= 48 ? "Αργότερα από 24 ώρες" : "Πολύ αργά — πάνω από 2 ημέρες", tone: mCur != null && mCur > 48 ? "bad" : mCur != null && mCur > 24 ? "warn" : undefined },
        { label: "Εκτελέστηκαν σε 24 ώρες", value: in24 != null ? pct(in24) : "—", delta: in24 != null && in24Prev != null ? delta(in24, in24Prev, true, true) : undefined, vs: in24Prev != null ? `έναντι ${pct(in24Prev)}` : undefined },
        { label: "Πέρασαν στο SoftOne", value: erpPct != null ? pct(erpPct) : "—", verdict: erpFail ? `${num(erpFail)} απέτυχαν — θέλουν έλεγχο` : liveCur.length ? "Χωρίς αποτυχίες" : undefined, tone: erpFail ? "bad" : undefined, href: erpFail ? "/admin/orders?v=problems" : undefined },
        { label: "Νέα αιτήματα service", value: num(svc), delta: delta(svc, svcPrev, null), vs: `έναντι ${num(svcPrev)}`, href: "/admin/service" },
        { label: "Αιτήματα επιστροφής", value: num(ret), delta: delta(ret, retPrev, false), vs: `έναντι ${num(retPrev)}`, verdict: liveCur.length && ret ? `${pct((ret / liveCur.length) * 100, 1)} των παραγγελιών` : undefined },
      ],
    },
    "ops-load": {
      trend: { labels: incoming.b.labels, full: incoming.b.full, partial: true, metrics: [{ key: "load", label: "Παραγγελίες", lines: [{ label: "Ήρθαν", values: incoming.cur, style: "main" }, { label: "Εκτελέστηκαν", values: tExec.cur, style: "alt" }] }] },
      verdict: (() => { const a = sum(incoming.cur, (v) => v ?? 0), b = sum(tExec.cur, (v) => v ?? 0); return a ? { tone: (b >= a * 0.9 ? "ok" : b >= a * 0.7 ? "warn" : "bad") as Tone, text: b >= a * 0.9 ? `Εκτελέστηκαν ${num(b)} από ${num(a)} — η ουρά δεν μεγαλώνει.` : `Ήρθαν ${num(a)}, εκτελέστηκαν ${num(b)} — η ουρά μεγαλώνει.` } : undefined; })(),
      empty: liveCur.length || livePrev.length || open ? undefined : "Καμία παραγγελία στην περίοδο.",
    },
    "ops-time": {
      rank: [...byFul.entries()].map(([k, hs]) => { const m = median(hs)!; return { label: FUL[k] ?? k, value: m, display: dur(m), sub: `${num(hs.length)} παραγγ. · ${pct((hs.filter((h) => h <= 24).length / hs.length) * 100)} σε 24 ώρες`, tone: (m > 48 ? "bad" : m > overall * 1.5 && m > 24 ? "warn" : undefined) as Tone | undefined }; }).sort((a, b) => b.value - a.value),
      empty: byFul.size ? undefined : "Καμία παραγγελία δεν εκτελέστηκε στην περίοδο.",
      note: "Μετράει από την πληρωμή (ή την παραγγελία, αν πληρώνεται στην παράδοση) ως το voucher ή το «έτοιμη για παραλαβή».",
    },
    "ops-stores": {
      table: { head: ["Κατάστημα", "Ετοιμάζονται", "Περιμένουν πελάτη", "Χρόνος ετοιμασίας"], rows: [...st.entries()].map(([id, e]) => ({ id, e, m: median(e.times) })).sort((a, b) => b.e.prep + b.e.ready - (a.e.prep + a.e.ready) || b.e.times.length - a.e.times.length).slice(0, 12).map(({ id, e, m }) => ({ title: storeName.get(id) ?? "—", cells: [num(e.prep), num(e.ready), m != null ? dur(m) : "—"], tone: (m != null && m > 48 ? "bad" : e.prep >= 3 ? "warn" : undefined) as Tone | undefined })) },
      empty: st.size ? undefined : "Καμία παραλαβή από κατάστημα σε εξέλιξη ή στην περίοδο.",
    },
  };
}
const opsCache = swrMap<Record<string, WidgetData>>(30_000, { maxStaleMs: 5 * 60_000, max: 60 });
export const opsPack = (p: Period, store: string | null) => opsCache(`${p.id}:${store ?? ""}`, () => computeOps(p, store));

/* ======================= Αποστολές ======================= */
const PROBLEM = new Set(["attempted", "on-hold", "returning", "returned"]);
async function computeShip(p: Period, store: string | null): Promise<Record<string, WidgetData>> {
  const [list, waiting] = await Promise.all([
    db.shipment.findMany({ where: { env: "live", status: { not: "cancelled" }, createdAt: { gte: p.prevFrom, lte: p.to }, ...(store ? { order: { pickupStoreId: store } } : {}) }, select: { carrier: true, status: true, createdAt: true, deliveredAt: true, error: true, order: { select: { shipping: true } } } }),
    db.order.count({ where: { fulfilment: "courier", status: { in: ["paid", "processing"] }, shipments: { none: { status: { not: "cancelled" } } }, ...(store ? { pickupStoreId: store } : {}) } }),
  ]);
  const cur = list.filter(inCur(p)), prev = list.filter(inPrev(p));
  const days = (s: (typeof list)[number]) => (s.deliveredAt ? hoursBetween(s.createdAt, s.deliveredAt) / 24 : null);
  const bad = (s: (typeof list)[number]) => PROBLEM.has(s.status) || !!s.error;
  const dl = cur.map(days).filter((d): d is number => d != null), dlPrev = prev.map(days).filter((d): d is number => d != null);
  const mD = median(dl), mDPrev = median(dlPrev);
  const probPct = cur.length ? (cur.filter(bad).length / cur.length) * 100 : 0, probPrev = prev.length ? (prev.filter(bad).length / prev.length) * 100 : 0;
  const delivered = cur.filter((s) => s.status === "delivered").length;

  const b = buckets(p);
  const carriers = [...new Set(cur.map((s) => s.carrier))].sort((a, z) => Object.keys(CARRIER).indexOf(a) - Object.keys(CARRIER).indexOf(z));
  const series = carriers.map((c) => { const v = Array<number>(b.n).fill(0); for (const s of cur) if (s.carrier === c) { const i = b.index(s.createdAt); if (i >= 0 && i < b.n) v[i]++; } return { label: CARRIER[c]?.name ?? c, color: CARRIER[c]?.color ?? "#7A8AA8", values: v }; });

  const reg = new Map<string, number[]>();
  for (const s of cur) { const d = days(s); const r = ((s.order.shipping ?? {}) as { region?: string; city?: string }); const k = (r.region || r.city || "").trim(); if (d != null && k) (reg.get(k) ?? reg.set(k, []).get(k)!).push(d); }
  const regRank = [...reg.entries()].filter(([, ds]) => ds.length >= 2).map(([k, ds]) => ({ k, ds, m: median(ds)! })).sort((a, z) => z.ds.length - a.ds.length).slice(0, 8);

  return {
    "ship-kpis": {
      kpis: [
        { label: "Αποστολές", value: num(cur.length), delta: delta(cur.length, prev.length, null), vs: `έναντι ${num(prev.length)}`, href: "/admin/apostoles/vouchers" },
        { label: "Παραδόθηκαν", value: num(delivered), vs: cur.length ? `${pct((delivered / cur.length) * 100)} των αποστολών` : undefined },
        { label: "Χρόνος παράδοσης", value: mD != null ? `${dec(mD)} ημ.` : "—", delta: mD != null && mDPrev != null ? delta(mD, mDPrev, false) : undefined, vs: mDPrev != null ? `έναντι ${dec(mDPrev)} ημ.` : undefined, verdict: mD == null ? "Καμία παράδοση ακόμη" : mD <= 2 ? "Γρήγορα" : mD <= 4 ? "Κανονικά" : "Αργά — δες ποιος courier", tone: mD != null && mD > 4 ? "warn" : undefined },
        { label: "Με πρόβλημα", value: pct(probPct, 1), delta: delta(probPct, probPrev, false, true), vs: `έναντι ${pct(probPrev, 1)}`, tone: probPct >= 5 ? "bad" : probPct >= 2 ? "warn" : undefined, verdict: probPct >= 5 ? "Πολλά — ανεπιτυχείς επιδόσεις ή επιστροφές" : undefined },
        { label: "Περιμένουν voucher τώρα", value: num(waiting), tone: waiting ? "warn" : undefined, verdict: waiting ? "Βγάλε voucher για να φύγουν" : "Όλες έχουν voucher", href: "/admin/orders?v=ship" },
      ],
      note: "Μετρούν μόνο οι πραγματικές αποστολές (όχι οι δοκιμαστικές).",
    },
    "ship-trend": { stack: { labels: b.labels, full: b.full, series }, empty: cur.length ? undefined : "Καμία αποστολή στην περίοδο." },
    "ship-carriers": {
      table: {
        head: ["Courier", "Αποστολές", "Παραδόθηκαν", "Χρόνος", "Πρόβλημα"],
        rows: carriers.map((c) => { const xs = cur.filter((s) => s.carrier === c); const m = median(xs.map(days).filter((d): d is number => d != null)); const pb = xs.filter(bad).length; return { title: CARRIER[c]?.name ?? c, cells: [num(xs.length), num(xs.filter((s) => s.status === "delivered").length), m != null ? `${dec(m)} ημ.` : "—", xs.length ? pct((pb / xs.length) * 100, 1) : "—"], tone: (xs.length && pb / xs.length >= 0.05 ? "bad" : undefined) as Tone | undefined }; }),
      },
      empty: carriers.length ? undefined : "Καμία αποστολή στην περίοδο.",
    },
    "ship-regions": {
      rank: regRank.map(({ k, ds, m }) => ({ label: k, value: m, display: `${dec(m)} ημ.`, sub: `${num(ds.length)} παραδόσεις`, tone: (mD != null && m > Math.max(mD * 1.5, 3) ? "warn" : undefined) as Tone | undefined })),
      empty: regRank.length ? undefined : "Δεν υπάρχουν ακόμη αρκετές παραδόσεις.",
    },
  };
}
const shipCache = swrMap<Record<string, WidgetData>>(30_000, { maxStaleMs: 5 * 60_000, max: 60 });
export const shipPack = (p: Period, store: string | null) => shipCache(`${p.id}:${store ?? ""}`, () => computeShip(p, store));

/* ======================= Επισκόπηση ======================= */
/** «Σήμερα στο eshop»: σήμερα έναντι χθες την ίδια ώρα + ακυρώσεις 7 ημερών. */
export async function todayKpis(store: string | null): Promise<WidgetData> {
  const t = parsePeriod({ p: "today" }), w = parsePeriod({ p: "7" });
  const { rows } = await base(w, store); // ≥ 28 ημέρες: καλύπτει και το χθες
  const cur = rows.filter(inCur(t)), prev = rows.filter(inPrev(t));
  const live = cur.filter((o) => o.live), liveP = prev.filter((o) => o.live);
  const rev = sum(live, (o) => o.total), revP = sum(liveP, (o) => o.total);
  const pending = cur.filter((o) => o.status === "pending").length;
  const week = rows.filter(inCur(w)).filter((o) => o.status !== "pending"), weekP = rows.filter(inPrev(w)).filter((o) => o.status !== "pending");
  const cr = week.length ? (week.filter((o) => o.status === "cancelled").length / week.length) * 100 : 0, crP = weekP.length ? (weekP.filter((o) => o.status === "cancelled").length / weekP.length) * 100 : 0;
  const d = delta(rev, revP);
  return {
    kpis: [
      { label: "Τζίρος σήμερα", value: eur(rev), delta: d, vs: `χθες ίδια ώρα ${eur(revP)}`, verdict: !live.length ? "Καμία πώληση ακόμη σήμερα" : d?.dir === "down" ? "Πιο αργή μέρα από χθες" : d?.dir === "up" ? "Καλύτερη μέρα από χθες" : undefined },
      { label: "Παραγγελίες", value: num(live.length), delta: delta(live.length, liveP.length), vs: `χθες ${num(liveP.length)}`, verdict: pending ? `και ${num(pending)} περιμένουν πληρωμή` : undefined, href: "/admin/orders" },
      { label: "Μέση παραγγελία", value: live.length ? eur(rev / live.length) : "—", delta: live.length && liveP.length ? delta(rev / live.length, revP / liveP.length, null) : undefined, vs: liveP.length ? `χθες ${eur(revP / liveP.length)}` : undefined },
      { label: "Ακυρώσεις 7 ημερών", value: pct(cr), delta: delta(cr, crP, false, true), vs: `πριν ${pct(crP)}`, tone: cr >= 25 ? "bad" : cr >= 15 ? "warn" : undefined, verdict: cr >= 25 ? "Πολύ υψηλό — δες γιατί" : undefined, href: ordersLink(w, "closed") },
    ],
    href: "/admin#sales", hrefLabel: "Ανάλυση πωλήσεων",
  };
}

/** «Τζίρος 14 ημερών»: κάθε ημέρα πάνω στις 14 προηγούμενες. */
export async function recentTrend(store: string | null): Promise<WidgetData> {
  const p = parsePeriod({ from: dayKey(dayStart(13)), to: dayKey(new Date()) });
  const { rows } = await base(parsePeriod({ p: "7" }), store); // από dayStart(27): καλύπτει και τις 14 προηγούμενες
  const live = rows.filter((o) => o.live);
  const cur = live.filter(inCur(p)), prev = live.filter(inPrev(p));
  const r = trendOf(p, cur, prev, (o) => o.total), n = trendOf(p, cur, prev, () => 1);
  const L = (x: ReturnType<typeof trendOf>): TrendLine[] => [{ label: "Τελευταίες 14 ημέρες", values: x.cur, style: "main" }, { label: "Προηγούμενες 14", values: x.prev, style: "prev" }];
  const rev = sum(cur, (o) => o.total), revP = sum(prev, (o) => o.total);
  const d = delta(rev, revP);
  return {
    trend: { labels: r.b.labels, full: r.b.full, partial: true, metrics: [{ key: "rev", label: "Τζίρος", money: true, lines: L(r) }, { key: "n", label: "Παραγγελίες", lines: L(n) }] },
    verdict: d ? { tone: d.dir === "down" ? "warn" : d.dir === "up" ? "ok" : "info", text: !revP ? `${eur(rev)} σε 14 ημέρες — χωρίς πωλήσεις τις προηγούμενες 14.` : `${eur(rev)} σε 14 ημέρες, ${d.dir === "flat" ? "όσο" : d.text} έναντι των προηγούμενων 14 (${eur(revP)}).` } : undefined,
    empty: cur.length || prev.length ? undefined : "Καμία παραγγελία τις τελευταίες 28 ημέρες.",
    href: "/admin#sales", hrefLabel: "Ανάλυση πωλήσεων",
  };
}
