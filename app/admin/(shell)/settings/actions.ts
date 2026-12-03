"use server";

import { revalidatePath } from "next/cache";
import { createHash, randomBytes } from "node:crypto";
import { requirePermission, requireSuperAdmin } from "@/lib/rbac/guard";
import { audit } from "@/lib/rbac/audit";
import { db } from "@/lib/db";
import { sectionByKey, isSecret } from "@/lib/settings/schema";
import { saveSetting, getSetting } from "@/lib/settings/store";
import { testSoftone, s1Login, type S1Config } from "@/lib/softone";
import { probe, providerConfigs, missing, PROVIDERS, type OAuthProvider } from "@/lib/account/oauth";
import { publicOrigin } from "@/lib/account/oauth-flow";
import { accountsForSave } from "@/lib/payments/bank-accounts";

export type ActionResult = { ok: boolean; message: string; details?: Record<string, string | number | null> };

export async function saveSection(section: string, fd: FormData): Promise<ActionResult> {
  const user = await requirePermission("settings.write");
  const def = sectionByKey(section);
  if (!def) return { ok: false, message: "Άγνωστη ενότητα." };
  const values: Record<string, string | number | boolean> = {};
  const secrets: Record<string, string> = {};
  const errors: string[] = [];
  for (const f of def.fields) {
    const raw = fd.get(f.key);
    if (isSecret(f)) {
      const v = String(raw ?? "");
      if (fd.get(`${f.key}__clear`) === "on") secrets[f.key] = "__clear__";
      else if (v) secrets[f.key] = v;
      continue;
    }
    if (f.type === "softone-objs") {
      for (const k of ["company", "branch", "module", "refid"]) values[k] = String(fd.get(k) ?? "").trim();
      continue;
    }
    if (f.type === "bank-accounts") {
      const r = accountsForSave(String(raw ?? ""));
      if (r.message) errors.push(r.message);
      values[f.key] = r.value;
      continue;
    }
    if (f.type === "toggle") values[f.key] = raw === "on";
    else if (f.type === "number") values[f.key] = raw === null || raw === "" ? "" : Number(raw);
    else values[f.key] = String(raw ?? "").trim();
    if (f.required && (values[f.key] === "" || values[f.key] === undefined)) errors.push(f.label);
    if (f.type === "url" && values[f.key] && !/^https?:\/\//.test(String(values[f.key]))) errors.push(`${f.label}: πρέπει να ξεκινά με http(s)://`);
  }
  if (errors.length) return { ok: false, message: `Έλεγξε: ${errors.join(", ")}` };
  const r = await saveSetting(section, values, secrets, user.id);
  await audit(user.id, "settings.update", "Setting", section, r.before, { ...r.after, _secretsSet: r.secretKeys });
  revalidatePath("/admin/settings");
  revalidatePath("/", "layout");
  return { ok: true, message: "Αποθηκεύτηκε." };
}

/** «Δοκιμή σύνδεσης» — uses the values in the form (unsaved) merged over stored secrets. */
export async function testSection(section: string, fd: FormData): Promise<ActionResult> {
  const user = await requirePermission("settings.write");
  const def = sectionByKey(section);
  if (!def?.test) return { ok: false, message: "Δεν υπάρχει δοκιμή για την ενότητα." };
  const stored = await getSetting(section);
  const val = (k: string) => String(fd.get(k) ?? stored.data[k] ?? "");
  const sec = (k: string) => String(fd.get(k) || stored.secrets[k] || "");
  try {
    if (def.test === "softone") {
      const c: S1Config = { url: val("url") || val("serial"), appId: val("appId"), username: val("username"), password: sec("password"), company: val("company"), branch: val("branch"), module: val("module") || "0", refid: val("refid") };
      if (!c.url || !c.username || !c.password || !c.appId) return { ok: false, message: "Συμπλήρωσε URL, App ID, username και password." };
      const r = await testSoftone(c);
      await audit(user.id, "settings.test", "Setting", section, null, { ok: true, ms: r.ms });
      return { ok: true, message: `Συνδέθηκε στο SoftOne σε ${r.ms} ms.`, details: { Εταιρεία: r.company, Υποκατάστημα: r.branch, Χρήστης: r.user, Έκδοση: r.version, Serial: r.serial } };
    }
    if (def.test === "keyvoto") {
      const { testKeyvoto } = await import("@/lib/keyvoto/client");
      const r = await testKeyvoto({
        businessAccountId: val("businessAccountId"), grantType: val("grantType"), clientId: val("clientId"), clientSecret: sec("clientSecret"),
        scope: val("scope"), tokenUrl: val("tokenUrl"), apiBase: val("apiBase"), galleryBase: val("galleryBase"), categoriesBase: val("categoriesBase"),
      });
      await audit(user.id, "settings.test", "Setting", section, null, { ok: r.ok, provider: "keyvoto" });
      if (!r.ok) return { ok: false, message: r.message };
      return { ok: true, message: `${r.message} (${r.ms} ms)`, details: { Εκδότες: (r.publishers ?? []).slice(0, 8).join(", ") || "—", "Το token λήγει": r.expiresAt ? new Date(r.expiresAt).toLocaleString("el-GR") : "—" } };
    }
    if (def.test === "openrouter") {
      const key = sec("openrouterApiKey");
      if (!key) return { ok: false, message: "Δώσε OpenRouter API key." };
      const t0 = Date.now();
      const me = await fetch("https://openrouter.ai/api/v1/auth/key", { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(10000) });
      if (me.status === 401) return { ok: false, message: "OpenRouter: μη έγκυρο κλειδί." };
      if (!me.ok) return { ok: false, message: `OpenRouter: ${me.status} ${me.statusText}` };
      const k = (await me.json()) as { data?: { label?: string; usage?: number; limit?: number | null; is_free_tier?: boolean } };
      const details: Record<string, string | number | null> = { Κλειδί: k.data?.label ?? "—", "Χρήση ($)": k.data?.usage != null ? Number(k.data.usage.toFixed(4)) : null, "Όριο ($)": k.data?.limit ?? "χωρίς όριο", Χρόνος: `${Date.now() - t0} ms` };
      const model = val("model");
      if (model) {
        const { chat } = await import("@/lib/ai/openrouter");
        const r = await chat({ feature: "test", messages: [{ role: "user", content: "Απάντησε μόνο: OK" }], maxTokens: 5, override: { apiKey: key, model } }).catch((e: Error) => ({ error: e.message }));
        details[`Μοντέλο ${model}`] = "error" in r ? `σφάλμα: ${r.error.slice(0, 120)}` : `${r.text.trim().slice(0, 20)} · ${r.ms} ms · $${r.costUsd.toFixed(5)}`;
      }
      // Claude API: κλειδί (λίστα μοντέλων) και μια μικρή κλήση στο κύριο μοντέλο Claude
      if (val("provider") === "anthropic") {
        const ak = sec("anthropicApiKey");
        if (!ak) details["Claude API"] = "λείπει το κλειδί";
        else {
          const { claudeKeyCheck, claudeChat, claudeError } = await import("@/lib/ai/anthropic");
          const { CLAUDE_DEFAULT } = await import("@/lib/ai/anthropic-models");
          const cm = val("claudeModel") || CLAUDE_DEFAULT;
          const t1 = Date.now();
          const ids = await claudeKeyCheck(ak).catch((e: unknown) => ({ error: claudeError(e) }));
          if ("error" in ids) details["Claude API"] = ids.error;
          else {
            details["Claude API"] = `OK · ${ids.length} μοντέλα · ${Date.now() - t1} ms`;
            const r = await claudeChat({ apiKey: ak, model: cm, messages: [{ role: "user", content: "Απάντησε μόνο: OK" }], maxTokens: 50, reasoning: "low", timeoutMs: 30000 }).catch((e: unknown) => ({ error: claudeError(e) }));
            details[`Claude ${cm}`] = "error" in r ? `σφάλμα: ${r.error.slice(0, 120)}` : `${r.text.trim().slice(0, 20)} · $${r.costUsd.toFixed(5)}`;
          }
        }
      }
      // ElevenLabs (κλειδί από το περιβάλλον): έλεγχος και οι φωνές του λογαριασμού, για να διαλέξει ο διαχειριστής Voice ID
      const xi = process.env.ELEVENLABS_API_KEY;
      if (xi) {
        const v = await fetch("https://api.elevenlabs.io/v1/voices", { headers: { "xi-api-key": xi }, signal: AbortSignal.timeout(10000) }).catch(() => null);
        if (!v?.ok) details.ElevenLabs = `σφάλμα ${v?.status ?? "δικτύου"}`;
        else { const j = (await v.json()) as { voices?: { voice_id: string; name: string; labels?: { gender?: string } }[] }; details.ElevenLabs = `OK · ${j.voices?.length ?? 0} φωνές`; for (const x of (j.voices ?? []).slice(0, 12)) details[`Φωνή · ${x.name}${x.labels?.gender ? ` (${x.labels.gender})` : ""}`] = x.voice_id; }
      } else if (val("voiceProvider") === "elevenlabs") details.ElevenLabs = "λείπει το ELEVENLABS_API_KEY από το περιβάλλον — χρησιμοποιείται το OpenRouter";
      return { ok: true, message: "Η σύνδεση με το OpenRouter λειτουργεί.", details };
    }
    if (def.test === "klarna") {
      if (val("klarnaVia") !== "direct") return { ok: false, message: "Η Klarna είναι «μέσω Viva»: δεν χρειάζεται δοκιμή εδώ — ενεργοποιείται στον λογαριασμό της Viva." };
      const { testKlarna } = await import("@/lib/payments/klarna");
      const r = await testKlarna({ mode: val("klarnaMode") === "live" ? "live" : "test", username: val("klarnaUsername").trim(), password: sec("klarnaPassword").trim(), capture: "shipment" });
      await audit(user.id, "settings.test", "Setting", section, null, { ok: r.ok, provider: "klarna" });
      return { ok: r.ok, message: r.message };
    }
    if (def.test === "bunny") {
      const zone = val("storageZone");
      const pw = sec("storagePassword");
      if (!zone || !pw) return { ok: false, message: "Δώσε storage zone και password." };
      const region = val("storageRegion");
      const host = `https://${region ? `${region}.` : ""}storage.bunnycdn.com`;
      const t0 = Date.now();
      const res = await fetch(`${host}/${zone}/`, { headers: { AccessKey: pw, accept: "application/json" }, signal: AbortSignal.timeout(10000) });
      if (res.status === 401) return { ok: false, message: "Bunny Storage: λάθος password ή zone." };
      if (!res.ok) return { ok: false, message: `Bunny Storage: ${res.status} ${res.statusText}` };
      const list = (await res.json()) as { ObjectName: string; IsDirectory: boolean }[];
      const details: Record<string, string | number | null> = { Zone: zone, Endpoint: host, "Αντικείμενα (root)": list.length, Χρόνος: `${Date.now() - t0} ms` };
      const acct = sec("accountApiKey");
      const pz = val("pullZoneId");
      if (acct && pz) {
        const r2 = await fetch(`https://api.bunny.net/pullzone/${pz}`, { headers: { AccessKey: acct, accept: "application/json" }, signal: AbortSignal.timeout(10000) });
        details["Pull zone"] = r2.ok ? ((await r2.json()) as { Name?: string }).Name ?? pz : `σφάλμα ${r2.status}`;
      }
      return { ok: true, message: "Η σύνδεση με το Bunny λειτουργεί.", details };
    }
    if (def.test === "smtp") {
      const host = val("smtpHost");
      const port = Number(val("smtpPort") || 587);
      if (val("transport") !== "smtp") return { ok: false, message: "Η δοκιμή αφορά μόνο SMTP· οι πάροχοι API ελέγχονται στην πρώτη αποστολή." };
      if (!host) return { ok: false, message: "Δώσε SMTP host." };
      const net = await import("node:net");
      const ok = await new Promise<boolean>((resolve) => {
        const s = net.createConnection({ host, port, timeout: 6000 }, () => { s.end(); resolve(true); });
        s.on("error", () => resolve(false));
        s.on("timeout", () => { s.destroy(); resolve(false); });
      });
      return ok ? { ok: true, message: `Ο SMTP server ${host}:${port} απαντά.` } : { ok: false, message: `Δεν ανοίγει σύνδεση στο ${host}:${port}.` };
    }
    return { ok: false, message: "Άγνωστη δοκιμή." };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "Αποτυχία δοκιμής." };
  }
}

/** API keys: generated once, only the hash is stored. */
export async function createApiKey(fd: FormData): Promise<ActionResult & { key?: string }> {
  const user = await requirePermission("settings.write");
  const name = String(fd.get("name") ?? "").trim();
  const scopes = String(fd.get("scopes") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if (!name) return { ok: false, message: "Δώσε όνομα κλειδιού." };
  const key = `eu_${randomBytes(24).toString("base64url")}`;
  const hash = createHash("sha256").update(key).digest("hex");
  const row = await db.apiKey.create({ data: { name, prefix: key.slice(0, 11), hash, scopes, createdBy: user.id } });
  await audit(user.id, "apikey.create", "ApiKey", row.id, null, { name, scopes, prefix: row.prefix });
  revalidatePath("/admin/settings/api-keys");
  return { ok: true, message: "Το κλειδί δημιουργήθηκε. Αντίγραψέ το τώρα, δεν θα εμφανιστεί ξανά.", key };
}

export async function toggleApiKey(id: string, active: boolean): Promise<ActionResult> {
  const user = await requirePermission("settings.write");
  const row = await db.apiKey.update({ where: { id }, data: { active } });
  await audit(user.id, active ? "apikey.enable" : "apikey.revoke", "ApiKey", id, null, { name: row.name, active });
  revalidatePath("/admin/settings/api-keys");
  return { ok: true, message: active ? "Ενεργοποιήθηκε." : "Ανακλήθηκε." };
}

/** Per-model markup (super-admin). `model` "*" is the default for unlisted models. */
export async function saveMarkup(rows: { model: string; markupPct: number | null; note?: string }[]): Promise<ActionResult> {
  const user = await requireSuperAdmin();
  const before = await db.aiModelPricing.findMany();
  await db.$transaction(
    rows.map((r) =>
      r.markupPct === null || Number.isNaN(r.markupPct)
        ? db.aiModelPricing.deleteMany({ where: { model: r.model } })
        : db.aiModelPricing.upsert({ where: { model: r.model }, update: { markupPct: r.markupPct, note: r.note || null, updatedBy: user.id }, create: { model: r.model, markupPct: r.markupPct, note: r.note || null, updatedBy: user.id } }),
    ),
  );
  await audit(user.id, "ai.markup.update", "AiModelPricing", "*", Object.fromEntries(before.map((b) => [b.model, b.markupPct])), Object.fromEntries(rows.filter((r) => r.markupPct !== null).map((r) => [r.model, r.markupPct])));
  revalidatePath("/admin/settings/ai-markup");
  return { ok: true, message: "Το markup αποθηκεύτηκε. Ισχύει για τις επόμενες κλήσεις." };
}

/** SoftOne step 1 (login) with the values in the form: returns the company / branch / module / refid combinations the user may pick. */
export async function softoneObjects(fd: FormData): Promise<{ ok: true; objs: { company: string; companyName: string; branch: string; branchName: string; module: string; moduleName: string; refid: string; refidName: string }[]; version: string | null } | { ok: false; error: string }> {
  await requirePermission("settings.write");
  const stored = await getSetting("softone");
  const val = (k: string) => String(fd.get(k) ?? stored.data[k] ?? "");
  const password = String(fd.get("password") || stored.secrets.password || "");
  const url = val("url") || val("serial");
  if (!url || !val("appId") || !val("username") || !password) return { ok: false, error: "Συμπλήρωσε URL, App ID, username και password." };
  try {
    const r = await s1Login({ url, appId: val("appId"), username: val("username"), password, company: "", branch: "", module: "", refid: "" });
    return {
      ok: true,
      version: r.ver ?? null,
      objs: (r.objs ?? []).map((o) => ({ company: String(o.COMPANY), companyName: o.COMPANYNAME ?? "", branch: String(o.BRANCH), branchName: o.BRANCHNAME ?? "", module: String(o.MODULE), moduleName: o.MODULENAME ?? "", refid: String(o.REFID), refidName: o.REFIDNAME ?? "" })),
    };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Αποτυχία login." };
  }
}

/**
 * Social login · «Έλεγχος στοιχείων»: ρωτά τον πάροχο αν αναγνωρίζει την εφαρμογή, με τις τιμές της φόρμας
 * (και μη αποθηκευμένες) πάνω από τα αποθηκευμένα secrets. Δεν συνδέει κανέναν και δεν αποθηκεύει τίποτα.
 */
export async function probeSocial(provider: string, fd: FormData): Promise<ActionResult> {
  const user = await requirePermission("settings.write");
  if (!PROVIDERS.includes(provider as OAuthProvider)) return { ok: false, message: "Άγνωστος πάροχος." };
  const p = provider as OAuthProvider;
  const c = { ...(await providerConfigs())[p] };
  const txt = (k: string) => { const v = fd.get(k); return v === null ? null : String(v).trim(); };
  const sec = (k: string) => String(fd.get(k) ?? "").trim() || null;
  const pick = (cur: string, v: string | null) => (v === null ? cur : v);
  if (p === "google") { c.clientId = pick(c.clientId, txt("googleClientId")); c.secret = sec("googleClientSecret") ?? c.secret; }
  if (p === "microsoft") { c.clientId = pick(c.clientId, txt("microsoftClientId")); c.secret = sec("microsoftClientSecret") ?? c.secret; c.tenant = pick(c.tenant, txt("microsoftTenant")) || "consumers"; }
  if (p === "facebook") { c.clientId = pick(c.clientId, txt("facebookAppId")); c.secret = sec("facebookAppSecret") ?? c.secret; }
  if (p === "apple") { c.clientId = pick(c.clientId, txt("appleClientId")); c.teamId = pick(c.teamId, txt("appleTeamId")); c.keyId = pick(c.keyId, txt("appleKeyId")); c.privateKey = sec("applePrivateKey") ?? c.privateKey; }
  for (const k of ["googleClientSecret", "microsoftClientSecret", "facebookAppSecret", "applePrivateKey"]) if (fd.get(`${k}__clear`) === "on" && k.startsWith(p)) { if (p === "apple") c.privateKey = ""; else c.secret = ""; }
  const m = missing(c);
  if (m.length) return { ok: false, message: `Λείπουν: ${m.join(", ")}.` };
  const r = await probe(c, await publicOrigin());
  await audit(user.id, "settings.test", "Setting", "social-login", null, { provider: p, ok: r.ok });
  return r;
}
