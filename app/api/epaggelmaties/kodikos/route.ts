import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { resetPassword } from "@/lib/account/password-reset";
import { activateB2b } from "@/lib/epaggelmaties/activate";

/**
 * POST { token, password } — ο σύνδεσμος του email «b2b-approved»: ορίζει κωδικό με τον υπάρχοντα
 * μηχανισμό επαναφοράς και μετά ενεργοποιεί τον επαγγελματικό λογαριασμό (καρτέλα SoftOne).
 */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { token?: string; password?: string };
  const r = await resetPassword(b.token ?? "", b.password ?? "");
  if (!r.ok) return NextResponse.json(r, { status: 400 });
  // η ενεργοποίηση δεν ακυρώνει τον κωδικό: ο λογαριασμός λειτουργεί και αν δεν απαντήσει το SoftOne
  const c = await db.customer.findUnique({ where: { email: r.email }, select: { id: true } });
  const act = c ? await activateB2b(c.id) : null;
  return NextResponse.json({ ...r, erp: act?.ok ? act.erp : null });
}
