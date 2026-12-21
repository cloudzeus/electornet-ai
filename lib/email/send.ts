import "server-only";
import { db } from "@/lib/db";
import { getSetting } from "@/lib/settings/store";
import { classifySendError, type SendErrorKind } from "@/lib/newsletter/core";

/**
 * Transactional email through Settings → «Email & SMS»: SMTP (nodemailer) or
 * Resend / SendGrid / Mailgun HTTP APIs. Every attempt is logged in EmailLog
 * (proof of dispatch for double opt-in and GDPR deliveries). Without a
 * configured transport the message is logged as «skipped» and the console
 * prints the link so development flows keep working.
 */
type EmailData = Record<string, string | number | boolean>;

const fromOf = (data: EmailData) => `${String(data.fromName || "Euronics")} <${String(data.fromEmail || "noreply@euronics.gr")}>`;

/**
 * Στοιχεία Mailgun HTTP API από τις ρυθμίσεις email (κοινά για `sendMail` και τις μαζικές αποστολές newsletter).
 * null όταν ο πάροχος δεν είναι Mailgun με API key. Χωρίς sending domain → σφάλμα (το πιάνει ο καλών).
 */
export function mailgunTarget(data: EmailData, secrets: Record<string, string>): { base: string; domain: string; auth: string; from: string; fromEmail: string } | null {
  if (String(data.transport || "smtp") !== "mailgun" || !secrets.apiKey) return null;
  // Το domain είναι το επιβεβαιωμένο sending domain — αν δεν έχει οριστεί, το παίρνουμε από το email του αποστολέα.
  const domain = String(data.mailgunDomain || String(data.fromEmail || "").split("@")[1] || "");
  if (!domain) throw new Error("Mailgun: λείπει το sending domain (Ρυθμίσεις → Email & SMS).");
  const region = String(data.mailgunRegion || (String(data.smtpHost ?? "").includes(".eu.") ? "eu" : "us"));
  const base = region === "us" ? "https://api.mailgun.net" : "https://api.eu.mailgun.net";
  return { base, domain, auth: `Basic ${Buffer.from(`api:${secrets.apiKey}`).toString("base64")}`, from: fromOf(data), fromEmail: String(data.fromEmail || "noreply@euronics.gr") };
}

/** Υπάρχει τρόπος αποστολής; (ίδιοι όροι με το `sendMail` — αλλιώς εκείνο γράφει «skipped»). */
export function transportReady(data: EmailData, secrets: Record<string, string>): boolean {
  const t = String(data.transport || "smtp");
  return ((t === "resend" || t === "sendgrid" || t === "mailgun") && !!secrets.apiKey) || ((t === "smtp" || t === "mailgun") && !!data.smtpHost);
}

/** Ο πάροχος απάντησε με σφάλμα HTTP: το `status` κρατιέται για την κατάταξη (σίγουρα δεν στάλθηκε). */
const httpError = (provider: string, status: number, body: string) => Object.assign(new Error(`${provider} ${status}: ${body.slice(0, 200)}`), { status });

/**
 * `headers`: επιπλέον κεφαλίδες (π.χ. List-Unsubscribe) — περνούν σε όλους τους παρόχους.
 * Σε αποτυχία `kind` (βλ. `classifySendError`): «uncertain» = timeout / κοπή σύνδεσης αφού στάλθηκε το αίτημα — ίσως παραδόθηκε.
 */
export interface MailAttachment { filename: string; content: Uint8Array; type: string }

export async function sendMail(input: { to: string; subject: string; html: string; text?: string; template: string; meta?: unknown; headers?: Record<string, string>; attachments?: MailAttachment[] }) {
  const { data, secrets } = await getSetting("email");
  const from = fromOf(data);
  const transport = String(data.transport || "smtp");
  const headers = input.headers && Object.keys(input.headers).length ? input.headers : undefined;
  const files = input.attachments?.length ? input.attachments : undefined;
  const b64 = (a: MailAttachment) => Buffer.from(a.content).toString("base64");
  const log = await db.emailLog.create({ data: { to: input.to, subject: input.subject, template: input.template, provider: transport, meta: (input.meta ?? undefined) as object | undefined } });
  try {
    let messageId: string | null = null;
    if (transport === "resend" && secrets.apiKey) {
      const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${secrets.apiKey}`, "Content-Type": "application/json" }, body: JSON.stringify({ from, to: [input.to], subject: input.subject, html: input.html, text: input.text, ...(headers ? { headers } : {}), ...(files ? { attachments: files.map((a) => ({ filename: a.filename, content: b64(a) })) } : {}) }) });
      if (!r.ok) throw httpError("Resend", r.status, await r.text().catch(() => ""));
      messageId = ((await r.json()) as { id?: string }).id ?? null;
    } else if (transport === "sendgrid" && secrets.apiKey) {
      const r = await fetch("https://api.sendgrid.com/v3/mail/send", { method: "POST", headers: { Authorization: `Bearer ${secrets.apiKey}`, "Content-Type": "application/json" }, body: JSON.stringify({ personalizations: [{ to: [{ email: input.to }] }], from: { email: String(data.fromEmail || "noreply@euronics.gr"), name: String(data.fromName || "Euronics") }, subject: input.subject, content: [{ type: "text/plain", value: input.text ?? "" }, { type: "text/html", value: input.html }], ...(headers ? { headers } : {}), ...(files ? { attachments: files.map((a) => ({ filename: a.filename, content: b64(a), type: a.type, disposition: "attachment" })) } : {}) }) });
      if (!r.ok) throw httpError("SendGrid", r.status, await r.text().catch(() => ""));
      messageId = r.headers.get("x-message-id");
    } else if (transport === "mailgun" && secrets.apiKey) {
      // Mailgun HTTP API
      const mg = mailgunTarget(data, secrets)!;
      const fields: [string, string][] = [["from", from], ["to", input.to], ["subject", input.subject], ["html", input.html], ...(input.text ? [["text", input.text] as [string, string]] : []), ...Object.entries(headers ?? {}).map(([k, v]): [string, string] => [`h:${k}`, v])];
      // με συνημμένα το Mailgun θέλει multipart· χωρίς, μένουμε στο urlencoded που δούλευε
      let body: BodyInit, ctype: Record<string, string>;
      if (files) {
        const fd = new FormData();
        for (const [k, v] of fields) fd.append(k, v);
        for (const a of files) fd.append("attachment", new Blob([new Uint8Array(a.content)], { type: a.type }), a.filename);
        body = fd; ctype = {};
      } else { body = new URLSearchParams(fields); ctype = { "Content-Type": "application/x-www-form-urlencoded" }; }
      const r = await fetch(`${mg.base}/v3/${encodeURIComponent(mg.domain)}/messages`, { method: "POST", headers: { Authorization: mg.auth, ...ctype }, body });
      if (!r.ok) throw httpError("Mailgun", r.status, await r.text().catch(() => ""));
      messageId = ((await r.json()) as { id?: string }).id ?? null;
    } else if ((transport === "smtp" || transport === "mailgun") && data.smtpHost) {
      const nodemailer = await import("nodemailer");
      const tr = nodemailer.createTransport({ host: String(data.smtpHost), port: Number(data.smtpPort) || 587, secure: Number(data.smtpPort) === 465, auth: data.smtpUser ? { user: String(data.smtpUser), pass: secrets.smtpPass ?? "" } : undefined });
      const info = await tr.sendMail({ from, to: input.to, subject: input.subject, html: input.html, text: input.text, ...(headers ? { headers } : {}), ...(files ? { attachments: files.map((a) => ({ filename: a.filename, content: Buffer.from(a.content), contentType: a.type })) } : {}) });
      messageId = info.messageId;
    } else {
      console.info(`[email skipped — no transport] to=${input.to} subject=${input.subject}\n${input.text ?? ""}`);
      await db.emailLog.update({ where: { id: log.id }, data: { status: "skipped", error: "Δεν έχει ρυθμιστεί αποστολή email (Ρυθμίσεις → Email & SMS)." } });
      return { ok: false as const, skipped: true as const, logId: log.id };
    }
    await db.emailLog.update({ where: { id: log.id }, data: { status: "sent", messageId } });
    return { ok: true as const, logId: log.id, messageId };
  } catch (e) {
    const error = e instanceof Error ? e.message : "send failed";
    const kind: SendErrorKind = classifySendError(e);
    await db.emailLog.update({ where: { id: log.id }, data: { status: "failed", error } });
    return { ok: false as const, skipped: false as const, error, kind, logId: log.id };
  }
}
