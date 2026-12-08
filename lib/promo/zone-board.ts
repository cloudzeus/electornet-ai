import { adTier, sharedTop } from "./ad-order";

/**
 * Η οθόνη «Ζώνες»: για κάθε banner μιας ζώνης, αν φαίνεται τώρα στο site και πότε. Καθαρό αρχείο· η σειρά προβολής
 * έρχεται από το ad-order, το ίδιο που χρησιμοποιεί το site.
 * shortcut: banner με κοινό κατηγοριών μετρά σαν να φαίνεται παντού· αν χρειαστεί ακρίβεια ανά κατηγορία, πέρνα την κατηγορία εδώ όπως στο pickAd.
 */
export interface BoardAd { id: string; slot: string; title: string; status: "draft" | "active" | "paused" | "archived"; startsAt: string | null; endsAt: string | null; priority: number; campaignId: string | null; promotionId: string | null; /** η προσφορά του τρέχει τώρα (αληθές και όταν δεν έχει προσφορά) */ promotionLive: boolean; /** σχεδιασμένο banner (όχι σκέτη εικόνα) */ designed: boolean; campaign: { title: string } | null }
export type BoardState = "now" | "rotating" | "waiting" | "scheduled" | "ended" | "paused" | "draft" | "offer-off";
export interface BoardRow { ad: BoardAd; kind: "Δυναμικό" | "Στατικό"; state: BoardState; stateLabel: string; when: string }

const DAY = new Intl.DateTimeFormat("el-GR", { timeZone: "Europe/Athens", day: "numeric", month: "short" });
const dm = (iso: string) => { const p = DAY.formatToParts(new Date(iso)); const get = (t: string) => p.find((x) => x.type === t)?.value ?? ""; return { d: get("day"), m: get("month").replace(".", "") }; };
/** «8–31 Δεκ», «28 Νοε – 2 Δεκ», «από 8 Δεκ», «έως 31 Δεκ»· κενό χωρίς ημερομηνίες. Ημέρες σε ώρα Ελλάδας. */
export function dateRange(from: string | null, to: string | null): string {
  if (!from && !to) return "";
  if (!from) { const b = dm(to!); return `έως ${b.d} ${b.m}`; }
  const a = dm(from);
  if (!to) return `από ${a.d} ${a.m}`;
  const b = dm(to);
  return a.m === b.m ? `${a.d}–${b.d} ${b.m}` : `${a.d} ${a.m} – ${b.d} ${b.m}`;
}

const ORDER: BoardState[] = ["now", "rotating", "scheduled", "waiting", "offer-off", "paused", "draft", "ended"];
const LABEL: Record<Exclude<BoardState, "scheduled">, string> = { now: "Φαίνεται τώρα", rotating: "Εναλλάσσεται", waiting: "Σε αναμονή", ended: "Έληξε", paused: "Σε παύση", draft: "Πρόχειρο", "offer-off": "Η προσφορά του δεν τρέχει" };

export function zoneBoard(ads: BoardAd[], slot: string, now: Date): BoardRow[] {
  const mine = ads.filter((a) => a.slot === slot && a.status !== "archived");
  const t = +now;
  const base = (a: BoardAd): BoardState | null =>
    // η λήξη πρώτη: πρόχειρο ή σε παύση που πέρασε η ημερομηνία του είναι κι αυτό «έληξε»
    a.endsAt && +new Date(a.endsAt) <= t ? "ended"
    : a.status === "draft" ? "draft" : a.status === "paused" ? "paused"
    : a.startsAt && +new Date(a.startsAt) > t ? "scheduled"
    : a.promotionId && !a.promotionLive ? "offer-off" : null;
  const showing = sharedTop(mine.filter((a) => base(a) === null));
  const top = new Set(showing.map((a) => a.id));
  const when = (a: BoardAd) => {
    const range = dateRange(a.startsAt, a.endsAt);
    if (a.campaign) return range ? `${a.campaign.title} · ${range}` : a.campaign.title;
    if (adTier(a) === "permanent") return "Όταν δεν τρέχει καμπάνια";
    return range || "Όσο τρέχει η προσφορά του";
  };
  return mine.map((ad) => {
    const state: BoardState = base(ad) ?? (top.has(ad.id) ? (showing.length > 1 ? "rotating" : "now") : "waiting");
    return { ad, kind: ad.designed ? "Δυναμικό" as const : "Στατικό" as const, state, stateLabel: state === "scheduled" ? `Ξεκινά ${dateRange(ad.startsAt, null).replace("από ", "")}` : LABEL[state], when: when(ad) };
  }).sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state) || a.ad.priority - b.ad.priority);
}
