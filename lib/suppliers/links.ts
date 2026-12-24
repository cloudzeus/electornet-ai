import "server-only";
import { publicUrl, type LinkBad, type LinkCheck } from "./links-core";

const TIMEOUT = 6000, PAR = 6;

/** Μία διεύθυνση: HEAD, και GET μόνο αν ο server δεν δέχεται HEAD. Δεν κατεβάζουμε την εικόνα. */
async function one(raw: string): Promise<LinkBad | null> {
  const u = publicUrl(raw);
  if (!u) return { url: raw.slice(0, 80), why: "δεν είναι σωστή διεύθυνση" };
  for (const method of ["HEAD", "GET"] as const) {
    try {
      const r = await fetch(u, { method, redirect: "follow", signal: AbortSignal.timeout(TIMEOUT), headers: { Accept: "image/*,*/*" } });
      if (r.ok) return null;
      if (method === "HEAD" && (r.status === 405 || r.status === 403 || r.status === 501)) continue;
      return { url: u.href, why: String(r.status) };
    } catch (e) {
      if (method === "HEAD") continue;
      return { url: u.href, why: e instanceof Error && e.name === "TimeoutError" ? "δεν απάντησε" : "δεν ανοίγει" };
    }
  }
  return null;
}

/** Το δείγμα, κατά έξι μαζί: είκοσι διευθύνσεις τελειώνουν σε λίγα δευτερόλεπτα χωρίς να πέσουμε πάνω στον server του. */
export async function checkLinks(urls: string[]): Promise<LinkCheck> {
  const bad: LinkBad[] = [];
  for (let i = 0; i < urls.length; i += PAR) bad.push(...(await Promise.all(urls.slice(i, i + PAR).map(one))).filter((x): x is LinkBad => !!x));
  return { tried: urls.length, bad };
}
