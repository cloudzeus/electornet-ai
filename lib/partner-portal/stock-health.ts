import "server-only";
import { db } from "@/lib/db";
import { engineConfigured } from "@/lib/b2b-engine/client";
import { partnerReadiness } from "./stock-readiness";

/**
 * Εργασία ειδοποιήσεων (κάθε 15′, στο site): για τους συνεργάτες που είναι «σε διάθεση» (liveStock), αν τα δεδομένα
 * μπαγιάτεψαν ή άνοιξε καραντίνα, στέλνει email στο προσωπικό — εκεί το απόθεμα φαίνεται στους πελάτες, άρα παλιά
 * εικόνα είναι επικίνδυνη. shortcut: throttle στη μνήμη (μηδενίζεται στο deploy)· αν χρειαστεί σταθερό, κράτα το σε πίνακα.
 */
const THROTTLE_MS = 60 * 60_000;
const lastAlert = new Map<string, number>();

const recipients = () => (process.env.S1_ERROR_EMAIL ?? "").split(",").map((s) => s.trim()).filter(Boolean);

export async function runStockHealth(): Promise<{ ok: boolean; message: string; idle?: boolean }> {
  if (!engineConfigured()) return { ok: true, message: "Η μηχανή αποθέματος δεν είναι ρυθμισμένη", idle: true };
  const partners = await db.partner.findMany({ where: { active: true, liveStock: true }, select: { id: true, name: true } });
  if (!partners.length) return { ok: true, message: "Κανένας συνεργάτης σε διάθεση", idle: true };

  const alerts: { name: string; reasons: string[] }[] = [];
  const now = Date.now();
  for (const p of partners) {
    const r = await partnerReadiness(p.id);
    const reasons = [r.stale ? "μπαγιάτικα δεδομένα αποθέματος" : "", r.openQuarantine ? "ανοιχτή καραντίνα" : ""].filter(Boolean);
    if (reasons.length && now - (lastAlert.get(p.id) ?? 0) > THROTTLE_MS) {
      lastAlert.set(p.id, now);
      alerts.push({ name: p.name, reasons });
    }
  }
  if (!alerts.length) return { ok: true, message: `${partners.length} σε διάθεση · όλα φρέσκα`, idle: true };

  const to = recipients();
  const lines = alerts.map((a) => `• ${a.name}: ${a.reasons.join(", ")}`);
  if (to.length) {
    const { sendMail } = await import("@/lib/email/send");
    const html = `<p>Συνεργάτες «σε διάθεση» με πρόβλημα στο απόθεμα — το βλέπει ο πελάτης:</p><ul>${alerts.map((a) => `<li><b>${a.name}</b>: ${a.reasons.join(", ")}</li>`).join("")}</ul>`;
    for (const addr of to) await sendMail({ to: addr, subject: `Απόθεμα συνεργατών: ${alerts.length} χρειάζονται έλεγχο`, html, text: lines.join("\n"), template: "b2b-stock-health" }).catch(() => null);
  }
  return { ok: false, message: `${alerts.length} συνεργάτες με πρόβλημα: ${lines.join(" · ")}${to.length ? "" : " (χωρίς παραλήπτη email)"}` };
}
