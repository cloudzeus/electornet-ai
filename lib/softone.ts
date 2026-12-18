import "server-only";
import iconv from "iconv-lite";
import { db } from "@/lib/db";
import { getSetting } from "@/lib/settings/store";
import { recordS1 } from "@/lib/softone/log";
import { retriesOnce } from "@/lib/softone/log-core";

/**
 * SoftOne ERP client over the official s1services (softone.gr/ws).
 * - two-step auth: login → authenticate; clientID cached in the DB for the day
 * - every response is Windows-1253 → decoded with iconv-lite, never res.json()
 * - re-auth only on error -101 / -100
 * Credentials come from Settings → «SoftOne ERP» (encrypted), env vars as fallback.
 */
export interface S1Config {
  /** full s1services URL, or just the oncloud serial */
  url: string;
  appId: string;
  username: string;
  password: string;
  company: string;
  branch: string;
  module: string;
  refid: string;
}

export async function getS1Config(): Promise<S1Config | null> {
  const { data, secrets } = await getSetting("softone");
  const cfg: S1Config = {
    url: String(data.url ?? data.serial ?? process.env.S1_URL ?? process.env.S1_SERIAL ?? ""),
    appId: String(data.appId ?? process.env.S1_APP_ID ?? ""),
    username: String(data.username ?? process.env.S1_USERNAME ?? ""),
    password: secrets.password ?? process.env.S1_PASSWORD ?? "",
    company: String(data.company ?? process.env.S1_COMPANY ?? ""),
    branch: String(data.branch ?? process.env.S1_BRANCH ?? ""),
    module: String(data.module ?? process.env.S1_MODULE ?? "0"),
    refid: String(data.refid ?? process.env.S1_REFID ?? ""),
  };
  return cfg.url && cfg.appId && cfg.username && cfg.password ? cfg : null;
}

const baseUrl = (c: S1Config) => (/^https?:\/\//.test(c.url) ? c.url.replace(/\/$/, "") : `https://${c.url}.oncloud.gr/s1services`);

// Κάθε κλήση προς το SoftOne περνά από εδώ και καταγράφεται (lib/softone/log.ts): αίτημα, απάντηση, διάρκεια, σφάλμα.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function s1Fetch(c: S1Config, body: object, path = "", timeoutMs = 20000, quiet = false): Promise<any> {
  const t0 = Date.now(), b = body as Record<string, unknown>;
  let http: number | null = null, text = "";
  try {
    // Η διεύθυνση μπορεί να έχει query (π.χ. «?refresh»): η διαδρομή του JS μπαίνει πριν από αυτό.
    const u = new URL(baseUrl(c));
    const res = await fetch(`${u.origin}${u.pathname.replace(/\/$/, "")}${path}${u.search}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), cache: "no-store", signal: AbortSignal.timeout(timeoutMs) });
    http = res.status;
    const buffer = await res.arrayBuffer();
    // Όταν η υπηρεσία web services του SoftOne δεν τρέχει, ο server απαντά 404/5xx με άδειο σώμα:
    // το λέμε καθαρά, αντί να σκάσει το JSON.parse με «Unexpected end of JSON input».
    if (!buffer.byteLength) throw new Error(`Οι web services του SoftOne απάντησαν HTTP ${res.status} χωρίς περιεχόμενο — η υπηρεσία δεν τρέχει στον server. Χρειάζεται έλεγχος ή επανεκκίνηση από τον πάροχο του SoftOne cloud.`);
    text = iconv.decode(Buffer.from(buffer), "win1253");
    let data: unknown;
    try { data = JSON.parse(text); } catch { throw new Error(`Το SoftOne απάντησε HTTP ${res.status} με μη έγκυρο JSON: ${text.slice(0, 120)}`); }
    recordS1({ body: b, path, http, ms: Date.now() - t0, text, data });
    return data;
  } catch (e) {
    // ό,τι πετάχτηκε πριν διαβαστεί έγκυρη απάντηση (δίκτυο, timeout, άδειο σώμα, μη έγκυρο JSON)· το recordS1 δεν πετάει ποτέ
    recordS1({ body: b, path, http, ms: Date.now() - t0, text, thrown: e instanceof Error ? e.message : String(e), quiet });
    throw e;
  }
}

const SESSION_KEY = "softone.session";
const today = () => new Date().toISOString().slice(0, 10);

async function loadSession(serial: string): Promise<string | null> {
  const row = await db.setting.findUnique({ where: { section: SESSION_KEY } });
  const s = row?.data as { clientID?: string; date?: string; serial?: string } | null;
  return s?.date === today() && s.serial === serial && s.clientID ? s.clientID : null;
}
async function saveSession(serial: string, clientID: string | null) {
  const data = clientID ? { clientID, date: today(), serial } : {};
  await db.setting.upsert({ where: { section: SESSION_KEY }, update: { data }, create: { section: SESSION_KEY, data } });
}

export interface S1LoginObj { COMPANY: string; COMPANYNAME?: string; BRANCH: string; BRANCHNAME?: string; MODULE: string; MODULENAME?: string; REFID: string; REFIDNAME?: string }

/** Step 1 only: login → temporary clientID + the company/branch/module/refid combinations available to this user. */
export async function s1Login(c: S1Config): Promise<{ clientID: string; objs?: S1LoginObj[]; ver?: string; sn?: string }> {
  const login = await s1Fetch(c, { SERVICE: "Login", USERNAME: c.username, PASSWORD: c.password, APPID: c.appId, VERSION: "2" });
  if (!login.success) throw new Error(`S1 Login: ${login.error ?? "failed"}`);
  return login;
}

/** Two-step auth. Returns the session clientID plus what the ERP told us about the login (for the test button).
 *  Company / branch / module / refid default to the first combination the login offers when not configured. */
export async function authenticate(c: S1Config) {
  const login = await s1Login(c);
  const first = login.objs?.[0];
  const pick = { COMPANY: c.company || first?.COMPANY, BRANCH: c.branch || first?.BRANCH, MODULE: c.module || first?.MODULE || "0", REFID: c.refid || first?.REFID };
  const auth = await s1Fetch(c, { service: "authenticate", clientID: login.clientID, ...pick, VERSION: "2" });
  if (!auth.success) throw new Error(`S1 Auth: ${auth.error ?? "failed"}`);
  await saveSession(c.url, auth.clientID);
  return { clientID: auth.clientID as string, login: { objs: login.objs, ver: login.ver, sn: login.sn } };
}

async function getClientId(c: S1Config) {
  return (await loadSession(c.url)) ?? (await authenticate(c)).clientID;
}

/** Call any official service with the cached session; re-auth once on -100/-101. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function s1(service: string, params: Record<string, unknown> = {}, opts: { timeoutMs?: number } = {}): Promise<any> {
  const c = await getS1Config();
  if (!c) throw new Error("SoftOne: δεν έχουν οριστεί στοιχεία σύνδεσης (Ρυθμίσεις → SoftOne ERP)");
  const clientID = await getClientId(c);
  const call = (quiet = false) => s1Fetch(c, { service, clientID, appId: c.appId, VERSION: "2", ...params }, "", opts.timeoutMs, quiet);
  // η πρώτη αποτυχία ανάγνωσης γράφεται στην καταγραφή χωρίς email· email μόνο αν αποτύχει και η δεύτερη προσπάθεια
  const data = retriesOnce(service, opts.timeoutMs) ? await call(true).catch(() => new Promise((r) => setTimeout(r, 2000)).then(() => call())) : await call();
  if (!data.success && (data.errorcode === -101 || data.errorcode === -100)) {
    await saveSession(c.url, null);
    const fresh = await authenticate(c);
    return s1Fetch(c, { service, clientID: fresh.clientID, appId: c.appId, VERSION: "2", ...params }, "", opts.timeoutMs);
  }
  return data;
}

/**
 * Custom JS web service iSite (`/s1services/JS/iSite/<fn>`). Εξαίρεση στον κανόνα «μόνο επίσημα services», με έγκριση
 * του χρήστη 11/11/2026, μόνο για χαρακτηριστικά ανά είδος και κατηγορίες web (docs/softone-isite-js-additions.js).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function s1isite(fn: string, params: Record<string, unknown> = {}): Promise<any> {
  if (!/^[A-Za-z]\w*$/.test(fn)) throw new Error(`iSite: μη έγκυρο όνομα συνάρτησης ${fn}`);
  const c = await getS1Config();
  if (!c) throw new Error("SoftOne: δεν έχουν οριστεί στοιχεία σύνδεσης (Ρυθμίσεις → SoftOne ERP)");
  const call = async (clientID: string) => s1Fetch(c, { clientID, appId: c.appId, ...params }, `/JS/iSite/${fn}`);
  const data = await call(await getClientId(c));
  if (data?.success === false && (data.errorcode === -101 || data.errorcode === -100)) {
    await saveSession(c.url, null);
    return call((await authenticate(c)).clientID);
  }
  return data;
}

/** Connection test used by the settings page: full login → authenticate → getSystemParams. */
export async function testSoftone(c: S1Config) {
  const t0 = Date.now();
  const { clientID, login } = await authenticate(c);
  const params = await s1Fetch(c, { service: "getSystemParams", clientID, appId: c.appId, VERSION: "2" }).catch(() => null);
  const obj = login.objs?.find((o) => String(o.COMPANY) === c.company && String(o.BRANCH) === c.branch) ?? login.objs?.[0];
  return {
    ms: Date.now() - t0,
    company: obj?.COMPANYNAME ?? c.company,
    branch: obj?.BRANCHNAME ?? c.branch,
    user: obj?.REFIDNAME ?? c.refid,
    version: login.ver ?? null,
    serial: login.sn ?? c.url,
    systemParams: params?.success ? Object.keys(params).length - 1 : null,
  };
}
