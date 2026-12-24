import "server-only";
import { db } from "@/lib/db";
import { pendingApplyWhere } from "@/lib/catalog/xml-import/queue";

/**
 * **Τα τρία κανάλια από τα οποία μπαίνουν προϊόντα:** σύνδεση PIM/API, XML feed, αρχείο (Excel/CSV). Η σελίδα τα
 * έδειχνε ως έξι ισότιμες κάρτες εργαλείων, οπότε κανείς δεν έβλεπε τι τρέχει πού. Εδώ κάθε κανάλι λέει τρία
 * πράγματα: πόσα έχει, τι εκκρεμεί, και πότε μπήκε τελευταία φορά κάτι — ώστε να φαίνεται με μια ματιά τι θέλει χέρι.
 */
export interface Channel {
  key: "api" | "xml" | "file";
  /** πόσες συνδέσεις ή πόσα αρχεία σε εξέλιξη */
  have: number;
  haveLabel: string;
  /** τι περιμένει άνθρωπο */
  pending: number;
  pendingLabel: string;
  /** πότε μπήκαν τελευταία φορά στοιχεία από αυτό το κανάλι, και πόσα */
  lastAt: Date | null;
  lastCount: number;
}

const feedChannel = async (key: "api" | "xml", format: string): Promise<Channel> => {
  const [feeds, pending] = await Promise.all([
    db.supplierFeed.findMany({ where: { format }, select: { id: true, lastRunAt: true, lastCount: true, active: true } }),
    db.supplierFeedItem.count({ where: { feed: { format }, pendingApply: true, problem: null, status: { notIn: ["skipped", "queued", "importing"] }, s1Status: { in: ["update", "waiting"] } } }),
  ]);
  const last = feeds.filter((f) => f.lastRunAt).sort((a, b) => +b.lastRunAt! - +a.lastRunAt!)[0] ?? null;
  return {
    key,
    have: feeds.filter((f) => f.active).length,
    haveLabel: feeds.filter((f) => f.active).length === 1 ? "ενεργή σύνδεση" : "ενεργές συνδέσεις",
    pending,
    pendingLabel: pending === 1 ? "είδος περιμένει εφαρμογή" : "είδη περιμένουν εφαρμογή",
    lastAt: last?.lastRunAt ?? null,
    lastCount: last?.lastCount ?? 0,
  };
};

/** Το αρχείο δεν έχει «σύνδεση»: μετράει πόσα αρχεία πέρασαν τον τελευταίο μήνα, τι άφησε ο χειριστής στη μέση, και πότε έγραψε τελευταία φορά το Κέντρο. */
async function fileChannel(): Promise<Channel> {
  const since = new Date(Date.now() - 30 * 86400_000);
  const [drafts, files, last] = await Promise.all([
    db.importDraft.count(),
    db.importWrite.findMany({ where: { createdAt: { gte: since }, fileName: { not: null } }, distinct: ["fileName"], select: { fileName: true } }),
    db.importWrite.findFirst({ orderBy: { createdAt: "desc" }, select: { jobId: true, createdAt: true } }),
  ]);
  const items = last ? await db.importWrite.findMany({ where: { jobId: last.jobId }, distinct: ["mtrl"], select: { mtrl: true } }) : [];
  return {
    key: "file",
    have: files.length,
    haveLabel: files.length === 1 ? "αρχείο τον τελευταίο μήνα" : "αρχεία τον τελευταίο μήνα",
    pending: drafts,
    pendingLabel: drafts === 1 ? "εισαγωγή στη μέση" : "εισαγωγές στη μέση",
    lastAt: last?.createdAt ?? null,
    lastCount: items.length,
  };
}

export const loadChannels = (): Promise<Channel[]> => Promise.all([feedChannel("api", "keyvoto"), feedChannel("xml", "xml"), fileChannel()]);
