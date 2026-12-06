import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { isOpenRfp } from "./core";
import { parseSpaces, totalUnits, type RfpSpaceDoc } from "./types";

/**
 * Η ουρά των αιτημάτων προσφοράς: ίδιο μοτίβο με το lib/service/queue.ts (προβολές με πλήθη, αναζήτηση,
 * σελιδοποίηση). Η «εκτίμηση» είναι χονδρική, από τη μέση τιμή λιανικής της κατηγορίας κάθε είδους — δείχνει
 * μέγεθος έργου για να μπει σειρά προτεραιότητας, δεν είναι προσφορά.
 */

export const VIEWS = [
  { key: "open", label: "Ανοιχτά" },
  { key: "new", label: "Νέα" },
  { key: "needs-info", label: "Λείπουν στοιχεία" },
  { key: "pricing", label: "Σε τιμολόγηση" },
  { key: "waiting-suppliers", label: "Περιμένουν προμηθευτή" },
  { key: "quoted", label: "Στάλθηκαν" },
  { key: "won", label: "Κερδισμένα" },
  { key: "lost", label: "Χαμένα" },
  { key: "all", label: "Όλα" },
] as const;
export type View = (typeof VIEWS)[number]["key"];
export const isView = (v: unknown): v is View => VIEWS.some((x) => x.key === v);

const OPEN = ["submitted", "needs-info", "pricing", "waiting-suppliers", "quoted"];

function viewWhere(v: View): Prisma.RfpWhereInput {
  switch (v) {
    case "open": return { status: { in: OPEN } };
    case "new": return { status: "submitted" };
    case "all": return { status: { not: "draft" } };
    default: return { status: v };
  }
}

export interface QueueFilters { view: View; q?: string; owner?: string; page: number }

function filterWhere(f: Omit<QueueFilters, "view" | "page">): Prisma.RfpWhereInput {
  const and: Prisma.RfpWhereInput[] = [];
  if (f.owner === "none") and.push({ ownerId: null });
  else if (f.owner) and.push({ ownerId: f.owner });
  const q = f.q?.trim();
  if (q) {
    const words = q.split(/\s+/).filter(Boolean);
    and.push({ OR: [
      { number: { contains: q, mode: "insensitive" } },
      { title: { contains: q, mode: "insensitive" } },
      { place: { contains: q, mode: "insensitive" } },
      { customer: { is: { company: { contains: q, mode: "insensitive" } } } },
      { customer: { is: { vatNumber: { contains: q.replace(/\D/g, "") || "\u0000" } } } },
      { customer: { is: { email: { contains: q, mode: "insensitive" } } } },
      { customer: { is: { AND: words.map((w) => ({ OR: [{ firstName: { contains: w, mode: "insensitive" as const } }, { lastName: { contains: w, mode: "insensitive" as const } }] })) } } },
    ] });
  }
  return and.length ? { AND: and } : {};
}

export const PER_PAGE = 40;

/** Μέση τιμή λιανικής ανά κατηγορία, για τις κατηγορίες που εμφανίζονται στη σελίδα. */
async function avgByCategory(ids: string[]) {
  if (!ids.length) return new Map<string, number>();
  const rows = await db.product.groupBy({
    by: ["categoryId"], where: { categoryId: { in: ids }, active: true, price: { gt: 0 } }, _avg: { price: true },
  }).catch(() => []);
  return new Map(rows.map((r) => [r.categoryId, r._avg.price ?? 0]));
}

const estimate = (spaces: RfpSpaceDoc[], avg: Map<string, number>) =>
  Math.round(spaces.reduce((sum, s) => sum + s.qty * s.items.reduce((a, it) => a + (it.categoryId ? (avg.get(it.categoryId) ?? 0) * it.qty : 0), 0), 0));

export async function loadRfpQueue(f: QueueFilters) {
  const base = filterWhere(f);
  const where: Prisma.RfpWhereInput = { AND: [base, viewWhere(f.view)] };
  const select = {
    id: true, number: true, title: true, place: true, status: true, projectKind: true, createdAt: true, submittedAt: true,
    updatedAt: true, spaces: true, ownerId: true, seenAt: true,
    customer: { select: { id: true, firstName: true, lastName: true, company: true, vatNumber: true } },
    _count: { select: { lines: true, asks: true } },
  } as const;

  const [counts, total, rows, ownerIds] = await Promise.all([
    Promise.all(VIEWS.map(async (v) => [v.key, await db.rfp.count({ where: { AND: [base, viewWhere(v.key)] } })] as const)),
    db.rfp.count({ where }),
    db.rfp.findMany({ where, orderBy: [{ submittedAt: "desc" }, { createdAt: "desc" }], skip: (f.page - 1) * PER_PAGE, take: PER_PAGE, select }),
    db.rfp.findMany({ where: { ownerId: { not: null } }, distinct: ["ownerId"], select: { ownerId: true } }).then((r) => r.map((x) => x.ownerId!)),
  ]);
  const owners = ownerIds.length ? await db.staff.findMany({ where: { id: { in: ownerIds } }, select: { id: true, name: true } }) : [];

  const parsed = rows.map((r) => ({ ...r, doc: parseSpaces(r.spaces) }));
  const avg = await avgByCategory([...new Set(parsed.flatMap((r) => r.doc.flatMap((s) => s.items.map((i) => i.categoryId).filter((x): x is string => !!x))))]);
  const name = new Map(owners.map((o) => [o.id, o.name]));

  return {
    total,
    count: Object.fromEntries(counts) as Record<View, number>,
    owners,
    rows: parsed.map((r) => ({
      id: r.id, number: r.number, title: r.title, place: r.place, status: r.status, createdAt: r.createdAt,
      submittedAt: r.submittedAt, seen: !!r.seenAt, open: isOpenRfp(r.status),
      customer: r.customer, spaces: r.doc.length, units: totalUnits(r.doc), estimate: estimate(r.doc, avg),
      owner: r.ownerId ? name.get(r.ownerId) ?? "—" : null, quoteLines: r._count.lines, asks: r._count.asks,
    })),
  };
}

export type RfpRow = Awaited<ReturnType<typeof loadRfpQueue>>["rows"][number];
