import { NextResponse } from "next/server";
import { vivaWebhookConfig, vivaWebhookKey } from "@/lib/payments/viva";
import { settleViva } from "@/lib/payments/order-payment";
import { settleBankDeposit } from "@/lib/payments/bank-deposit";
import { inRanges, VIVA_WEBHOOK_IPS, type VivaAccountTx } from "@/lib/payments/bank-deposit-core";
import { proxyPeerIp } from "@/lib/auth/trusted-ip";

/**
 * Webhook της Viva (Transaction Payment Created 1796 / Transaction Failed 1798 / Account Transaction Created 2054).
 * GET: η Viva ζητά το κλειδί επαλήθευσης όταν ορίζεται το URL. POST: το περιεχόμενο ΔΕΝ το εμπιστευόμαστε —
 * 1796/1798: παίρνουμε μόνο το TransactionId και επιβεβαιώνουμε από το API της Viva (κωδικός παραγγελίας + ποσό).
 * 2054 (κατάθεση στο IBAN): η Viva δεν έχει API για να την ξαναδιαβάσουμε, οπότε δεκτή μόνο από τις διευθύνσεις της Viva
 * (η τελευταία τιμή του x-forwarded-for, όπως στο lib/auth/trusted-ip) και πληρωμένη μόνο με αριθμό + ακριβές ποσό.
 */
export async function GET() {
  const c = await vivaWebhookConfig();
  if (!c) return NextResponse.json({ error: "not configured" }, { status: 404 });
  try { return NextResponse.json({ Key: await vivaWebhookKey(c) }); } catch { return NextResponse.json({ error: "key" }, { status: 502 }); }
}

export async function POST(req: Request) {
  const b = (await req.json().catch(() => null)) as { EventTypeId?: number; EventData?: { TransactionId?: string; ResponseEventId?: number } & VivaAccountTx } | null;
  const id = b?.EventData?.TransactionId;
  if (id && (b?.EventTypeId === 1796 || b?.EventTypeId === 1798)) await settleViva(id, { source: "webhook", eventId: b.EventData?.ResponseEventId }).catch(() => null);
  if (b?.EventTypeId === 2054 && b.EventData) {
    const c = await vivaWebhookConfig();
    const ip = proxyPeerIp(req.headers.get("x-forwarded-for"));
    if (c && inRanges(ip, VIVA_WEBHOOK_IPS[c.mode])) await settleBankDeposit(b.EventData).catch((e) => console.error("[viva-deposit]", e instanceof Error ? e.message : e));
    else console.warn(`[viva-deposit] αγνοήθηκε: διεύθυνση ${ip ?? "—"} εκτός Viva`);
  }
  return NextResponse.json({ ok: true });
}
