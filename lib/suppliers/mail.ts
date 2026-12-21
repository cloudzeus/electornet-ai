import "server-only";
import { sendMail, type MailAttachment } from "@/lib/email/send";
import { renderTemplate } from "@/lib/email/templates";
import type { ActivityMail, MessageMail, OtpMail, ReminderMail, RequestMail, UpdatedMail } from "@/lib/email/supplier";
import { getSetting } from "@/lib/settings/store";

interface Mails { "supplier-request": RequestMail; "supplier-otp": OtpMail; "supplier-reminder": ReminderMail; "supplier-message": MessageMail; "supplier-updated": UpdatedMail; "supplier-activity": ActivityMail }

/** Κλειστό (προεπιλογή) = κανένας προμηθευτής δεν παίρνει email· όλα πάνε στο email δοκιμών. */
export async function mailMode(): Promise<{ live: boolean; testEmail: string | null; reminders: boolean }> {
  const { data } = await getSetting("suppliers");
  return { live: data.live === true, testEmail: String(data.testEmail ?? "").trim() || null, reminders: data.reminders === true };
}

/**
 * Το μόνο σημείο από όπου φεύγει email της Διαχείρισης Προμηθειών. Το `sendMail` δεν πετά σφάλμα — ο καλών ΠΡΕΠΕΙ να
 * κοιτά το `ok`, αλλιώς φαίνεται σταλμένο κάτι που δεν έφυγε.
 */
export async function sendSupplierMail<K extends keyof Mails>(to: string, template: K, data: Omit<Mails[K], "test">, requestId?: string, attachments?: MailAttachment[]): Promise<{ ok: true } | { ok: false; error: string }> {
  const mode = await mailMode();
  if (!mode.live && !mode.testEmail) return { ok: false, error: "Δεν έχει οριστεί email για δοκιμές. Συμπλήρωσέ το στις «Ρυθμίσεις αποστολής»." };
  const m = await renderTemplate(template, { ...data, test: mode.live ? null : to });
  const r = await sendMail({ to: mode.live ? to : mode.testEmail!, subject: m.subject, html: m.html, text: m.text, template, ...(attachments?.length ? { attachments } : {}), meta: { supplierRequestId: requestId, ...(mode.live ? {} : { testFor: to }) } });
  return r.ok ? { ok: true } : { ok: false, error: "Το email δεν έφυγε. Δες τις ρυθμίσεις αποστολής email και δοκίμασε ξανά." };
}
