import "server-only";
import { getSetting } from "@/lib/settings/store";
import type { CompartmentSize } from "@/lib/shipping/boxnow";

/**
 * Client του Partner API του BOX NOW (BoxNow API Manual v7.2). Στοιχεία από Ρυθμίσεις → Αποστολές & courier →
 * BOX NOW: Client ID, Client secret, περιβάλλον και η αποθήκη παραλαβής (locationId από το /origins).
 *
 * OAuth 2.0 client credentials: το access token ζει `expires_in` δευτερόλεπτα (1 ώρα) και μπαίνει ως
 * «Authorization: Bearer». Κάθε στοιχείο του `items` είναι ξεχωριστό δέμα σε δική του θυρίδα.
 */
export type BoxNowEnv = "stage" | "production";
export interface BoxNowConfig {
  clientId: string; secret: string; env: BoxNowEnv;
  /** locationId της αποθήκης παραλαβής (/origins). «2» = Any APM (ο πελάτης αφήνει το δέμα σε θυρίδα). */
  originId: string;
  origin: { name: string; phone: string; email: string };
}

export class BoxNowError extends Error { constructor(message: string, public status: number | null = null) { super(message); } }

const apiHost = (env: BoxNowEnv) => `https://api-${env}.boxnow.gr`;
/** Τα σημεία (θυρίδες/αποθήκες) σερβίρονται από χωριστό host — το λέει ρητά το manual (§3.2, §3.3). */
const locationHost = (env: BoxNowEnv) => `https://locationapi-${env}.boxnow.gr`;

export async function boxnowConfig(): Promise<BoxNowConfig | null> {
  const { data, secrets } = await getSetting("shipping").catch(() => ({ data: {} as Record<string, unknown>, secrets: {} as Record<string, string> }));
  const site = await getSetting("site").then((s) => s.data).catch(() => ({} as Record<string, unknown>));
  const str = (v: unknown) => String(v ?? "").trim();
  const c: BoxNowConfig = {
    clientId: str(data.boxnowClientId),
    // το αποθηκευμένο secret έχει κατά λάθος κενό/αλλαγή γραμμής στο τέλος → trim, αλλιώς 401
    secret: str(secrets.boxnowApiKey),
    env: str(data.boxnowEnv) === "production" ? "production" : "stage",
    originId: str(data.boxnowOriginId) || "2",
    origin: {
      name: str(data.boxnowOriginName) || str(site.legalName) || str(site.siteName) || "Euronics",
      phone: str(data.boxnowOriginPhone) || str(site.phone),
      email: str(data.boxnowOriginEmail) || str(site.email),
    },
  };
  return c.clientId && c.secret ? c : null;
}

let auth: { id: string; token: string; until: number } | null = null;
const idOf = (c: BoxNowConfig) => `${c.env}:${c.clientId}`;

async function authorize(c: BoxNowConfig): Promise<string> {
  const r = await fetch(`${apiHost(c.env)}/api/v1/auth-sessions`, {
    method: "POST", cache: "no-store", signal: AbortSignal.timeout(30000),
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({ grant_type: "client_credentials", client_id: c.clientId, client_secret: c.secret }),
  });
  const j = (await r.json().catch(() => null)) as { access_token?: string; expires_in?: number; code?: string } | null;
  if (!r.ok || !j?.access_token) {
    // το manual: 401 = λάθος/ληγμένα στοιχεία, 403 = «Account disabled … contact support»
    const why = r.status === 403 ? "ο λογαριασμός API δεν είναι ενεργός — χρειάζεται ενεργοποίηση από το BOX NOW (care@boxnow.gr)"
      : r.status === 401 ? "λάθος Client ID / Client secret"
      : `HTTP ${r.status}${j?.code ? ` (${j.code})` : ""}`;
    throw new BoxNowError(`BOX NOW (σύνδεση): ${why}.`, r.status);
  }
  const ttl = Number(j.expires_in) > 0 ? Number(j.expires_in) : 3600;
  auth = { id: idOf(c), token: j.access_token, until: Date.now() + (ttl - 60) * 1000 }; // 1' περιθώριο
  return j.access_token;
}
const tokenFor = async (c: BoxNowConfig) => (auth && auth.id === idOf(c) && auth.until > Date.now() ? auth.token : authorize(c));

/** Αίτημα με το token· σε 401 νέα σύνδεση και μία επανάληψη. `raw` = PDF ετικέτας. */
async function call<T>(c: BoxNowConfig, method: "GET" | "POST" | "PUT", path: string, opts: { body?: unknown; raw?: boolean; host?: string; timeoutMs?: number } = {}): Promise<T> {
  for (let i = 0; i < 2; i++) {
    const r = await fetch(`${opts.host ?? apiHost(c.env)}${path}`, {
      method, cache: "no-store", signal: AbortSignal.timeout(opts.timeoutMs ?? 45000),
      headers: { accept: opts.raw ? "application/pdf" : "application/json", authorization: `Bearer ${await tokenFor(c)}`, ...(opts.body === undefined ? {} : { "content-type": "application/json" }) },
      ...(opts.body === undefined ? {} : { body: JSON.stringify(opts.body) }),
    });
    if (r.status === 401 && i === 0) { auth = null; continue; }
    if (!r.ok) {
      const j = (await r.json().catch(() => null)) as { message?: string; errors?: { message?: string }[]; code?: string } | null;
      const why = j?.errors?.[0]?.message ?? j?.message ?? (r.status === 403 ? "ο λογαριασμός API δεν είναι ενεργός (care@boxnow.gr)" : `HTTP ${r.status}`);
      throw new BoxNowError(`BOX NOW (${path}): ${why}`, r.status);
    }
    return (opts.raw ? Buffer.from(await r.arrayBuffer()) : await r.json()) as T;
  }
  throw new BoxNowError("BOX NOW: το token σύνδεσης δεν έγινε δεκτό.", 401);
}

/** Δοκιμή σύνδεσης: νέο token. */
export async function boxnowPing(c: BoxNowConfig) { auth = null; await authorize(c); return true; }

export interface BoxNowLocation { id: string; name: string; addressLine1?: string; postalCode?: string; locationType?: string }
/** Οι αποθήκες παραλαβής του λογαριασμού (για τη ρύθμιση «αποθήκη»). Any APM = id «2». */
export async function boxnowOrigins(c: BoxNowConfig): Promise<BoxNowLocation[]> {
  const j = await call<{ data?: BoxNowLocation[] }>(c, "GET", "/api/v1/origins?locationType=warehouse", { host: locationHost(c.env) });
  return j.data ?? [];
}

export interface BoxNowVoucherInput {
  /** ο αριθμός της παραγγελίας μας — μοναδικός για κάθε αίτημα */
  order: string;
  /** locationId της θυρίδας που διάλεξε ο πελάτης */
  lockerId: string;
  recipient: { name: string; phone: string; email: string };
  /** αξία παραστατικού (ευρώ) και αντικαταβολή (0 = προπληρωμένο) */
  invoiceValue: number; cod: number;
  /** ένα στοιχείο ανά δέμα: μέγεθος θυρίδας, όνομα, αξία, κιλά */
  parcels: { size: CompartmentSize; name: string; value: number; weightKg: number | null }[];
}

const eur = (n: number) => n.toFixed(2);

/**
 * Δημιουργία αιτήματος παράδοσης. Επιστρέφει το id του αιτήματος και ένα voucher ανά δέμα (parcels[].id),
 * με πρώτο το master που μπαίνει στην παραγγελία.
 */
export async function boxnowCreateVoucher(c: BoxNowConfig, v: BoxNowVoucherInput) {
  const j = await call<{ id?: string; parcels?: { id?: string }[] }>(c, "POST", "/api/v1/delivery-requests", { body: {
    orderNumber: v.order,
    invoiceValue: eur(v.invoiceValue),
    paymentMode: v.cod > 0 ? "cod" : "prepaid",
    amountToBeCollected: eur(v.cod),
    ...(v.recipient.email ? { notifyOnAccepted: v.recipient.email } : {}),
    origin: { contactNumber: c.origin.phone, contactEmail: c.origin.email, contactName: c.origin.name, locationId: c.originId },
    destination: { contactNumber: v.recipient.phone, contactEmail: v.recipient.email, contactName: v.recipient.name, locationId: v.lockerId },
    items: v.parcels.map((p, i) => ({ id: String(i + 1), name: p.name.slice(0, 60), value: eur(p.value), compartmentSize: p.size, weight: Math.round((p.weightKg ?? 0) * 1000) })),
  } });
  const vouchers = (j.parcels ?? []).map((p) => String(p.id ?? "")).filter(Boolean);
  if (!vouchers.length) throw new BoxNowError("BOX NOW: δεν επέστρεψε αριθμό δέματος.");
  return { requestId: j.id ? String(j.id) : null, voucher: vouchers[0], children: vouchers.slice(1) };
}

/** Ακύρωση ενός δέματος — μόνο όσο είναι «new» (το λέει ρητά το manual §3.7). */
export async function boxnowCancel(c: BoxNowConfig, parcelId: string) {
  await call(c, "POST", `/api/v1/parcels/${encodeURIComponent(parcelId)}:cancel`, { body: {} });
}

/** Οι ετικέτες όλων των δεμάτων μιας παραγγελίας σε ένα PDF (A6 ανά δέμα). */
export async function boxnowLabels(c: BoxNowConfig, parcelIds: string[]): Promise<Buffer> {
  return call<Buffer>(c, "POST", "/api/v1/labels:search", { raw: true, body: { parcelIds, paperSize: "A6", perPage: 1 } });
}

export interface BoxNowParcel {
  id?: string; state?: string;
  events?: { type?: string; locationDisplayName?: string; postalCode?: string; createTime?: string }[];
}
/** Δέματα με την κατάσταση και το ιστορικό τους: ενός δέματος (parcelId) ή όλης της παραγγελίας (orderNumber). */
export async function boxnowParcels(c: BoxNowConfig, q: { parcelId?: string; order?: string }): Promise<BoxNowParcel[]> {
  const p = new URLSearchParams(q.parcelId ? { parcelId: q.parcelId } : { orderNumber: q.order ?? "" });
  const j = await call<{ data?: BoxNowParcel[] }>(c, "GET", `/api/v1/parcels?${p}`);
  return j.data ?? [];
}
